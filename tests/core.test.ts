import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bytesToPcm, decodeOwnWav, encodeWav, gapFor, joinSegments } from "../lib/audio/wav";
import { encodeMp3 } from "../lib/audio/mp3";
import { chunkText } from "../lib/audio/text";
import { planBatches } from "../lib/audio/batch";
import { splitByPauses } from "../lib/audio/segment";
import { buildZip } from "../lib/audio/export";
import { unzipSync } from "fflate";
import { parseDialog, pickVoice } from "../lib/dialog/parse";
import { VOICES } from "../lib/gemini/config";
import { seal, unseal } from "../lib/security/crypto";
import { parseTtsInput } from "../lib/validation/tts";

const tone = (sec: number) => Int16Array.from({ length: sec * 24000 }, (_, i) => Math.round(8000 * Math.sin(i / 8)));
const probe = (data: Uint8Array, name: string) => {
  const file = join(mkdtempSync(join(tmpdir(), "ss-")), name);
  writeFileSync(file, data);
  return JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]).toString());
};

test("WAV valid menurut ffprobe", () => {
  const info = probe(new Uint8Array(encodeWav(tone(2))), "a.wav");
  assert.equal(info.streams[0].codec_name, "pcm_s16le");
  assert.equal(info.streams[0].sample_rate, "24000");
  assert.equal(info.streams[0].channels, 1);
  assert.ok(Math.abs(Number(info.format.duration) - 2) < 0.01);
});

test("WAV bolak-balik tidak mengubah sampel", () => {
  const pcm = tone(1);
  assert.deepEqual(decodeOwnWav(encodeWav(pcm)), pcm);
  assert.deepEqual(bytesToPcm(new Uint8Array([1, 0, 255, 255]).buffer), Int16Array.from([1, -1]));
});

test("MP3 valid menurut ffprobe", async () => {
  const data = Buffer.concat(await encodeMp3(tone(2)));
  const info = probe(data, "a.mp3");
  assert.equal(info.streams[0].codec_name, "mp3");
  assert.ok(Math.abs(Number(info.format.duration) - 2) < 0.2);
});

test("gabung segmen dengan jeda", () => {
  const { pcm, spans } = joinSegments([{ pcm: tone(1), gapBefore: 0 }, { pcm: tone(1), gapBefore: 0.5 }]);
  assert.equal(pcm.length, 2.5 * 24000);
  assert.deepEqual(spans[1], { start: 1.5, end: 2.5 });
  assert.ok(pcm.subarray(24000, 36000).every((s) => s === 0));
});

test("aturan jeda timestamp", () => {
  assert.equal(gapFor(null, 3, 0.6, false), 0.6);
  assert.equal(gapFor(10, 3, 0.6, false), 7);
  assert.equal(gapFor(2, 3, 0.6, false), 0.6);
  assert.equal(gapFor(0, 0, 0.6, true), 0);
  assert.equal(gapFor(9999, 0, 0.6, true), 60);
});

test("parser dialog: nama bebas, kurung, timestamp, lanjutan", () => {
  const { lines, speakers, errors } = parseDialog(
    "Narator: Pagi itu.\nJaka: Ibu, saya berangkat.\n[ IBU ] Hati-hati.\n[00:10] Pak RT - tidak\n\nKarakter A: Halo\nbaris sambungan\nIngat satu hal: jujur.\n\nTanpa nama di sini.\nJAKA:\nIya, Bu.",
  );
  assert.deepEqual(speakers.map((s) => s.id), ["narator", "jaka", "ibu", "tidak dikenal", "a"]);
  assert.equal(lines.length, 7);
  assert.equal(lines[4].text, "Halo baris sambungan Ingat satu hal: jujur.");
  assert.equal(lines[6].speakerId, "jaka");
  assert.equal(errors.length, 0);
  assert.equal(parseDialog("[00:05] Ibu: Hai").lines[0].manualStart, 5);
  assert.equal(parseDialog("Jaka:").errors.length, 1);
});

test("voice otomatis berbeda untuk banyak karakter", () => {
  const used = new Set<string>();
  for (let i = 0; i < 12; i++) used.add(pickVoice(`Orang ${i}`, i, used, VOICES).voice);
  assert.equal(used.size, 12);
  assert.equal(pickVoice("Ibu", 1, new Set(), VOICES).gender, "female");
});

test("pemecahan teks panjang", () => {
  const text = "Ini kalimat pertama. ".repeat(100) + "\n\nParagraf kedua.";
  const chunks = chunkText(text, 700);
  assert.ok(chunks.every((c) => c.text.length <= 700));
  assert.equal(chunks.map((c) => c.text).join(" ").replace(/\s+/g, " "), text.replace(/\s+/g, " ").trim());
  assert.equal(chunks.filter((c) => c.paragraphStart).length, 2);
  assert.ok(chunkText("x".repeat(2000), 700).every((c) => c.text.length <= 700));
  assert.equal(chunkText("Harga 3.5 juta.", 700)[0].text, "Harga 3.5 juta.");
});

test("enkripsi cookie", () => {
  const token = seal("kunci-rahasia", "s".repeat(32));
  assert.ok(!token.includes("kunci"));
  assert.equal(unseal(token, "s".repeat(32)), "kunci-rahasia");
  assert.equal(unseal(token, "t".repeat(32)), null);
  assert.equal(unseal(token.slice(0, -3) + "AAA", "s".repeat(32)), null);
});

test("validasi input", () => {
  const models = ["m1"];
  const ok = { text: "Halo", voice: "Kore" };
  assert.equal(parseTtsInput(ok, models).model, "m1");
  for (const bad of [null, { ...ok, text: " " }, { ...ok, text: "a".repeat(901) }, { ...ok, voice: "Fiktif" }, { ...ok, model: "lain" }, { ...ok, language: "xx" }]) {
    assert.throws(() => parseTtsInput(bad, models));
  }
});

const speech = (parts: [number, number][]) => {
  const out: number[] = [];
  for (const [sec, silence] of parts) {
    for (let i = 0; i < sec * 24000; i++) out.push(Math.round(8000 * Math.sin(i / 8)));
    for (let i = 0; i < silence * 24000; i++) out.push(0);
  }
  return Int16Array.from(out);
};

test("batch per karakter menjaga urutan", () => {
  const lines = [
    { speakerId: "n", text: "satu" }, { speakerId: "j", text: "dua" }, { speakerId: "n", text: "tiga" },
    { speakerId: "j", text: "x".repeat(800) }, { speakerId: "j", text: "lima" },
  ];
  const batches = planBatches(lines, 700);
  assert.deepEqual(batches.map((b) => b.lines), [[0, 2], [1], [4]]);
  assert.equal(batches[0].text, "satu <long pause> tiga");
  assert.deepEqual(planBatches(lines.slice(0, 3), 700)[0], batches[0]);
});

test("pemotongan berdasarkan jeda, meragukan bila jeda kurang", () => {
  const texts = ["Halo, ini kalimat pertama.", "Ini kalimat kedua, sedikit lebih panjang.", "Dan ini kalimat ketiga."];
  const good = splitByPauses(speech([[2, 1.1], [2.9, 0.9], [1.7, 0]]), texts);
  assert.ok(good.ok);
  assert.ok(Math.abs(good.cuts[1].start - 3.02) < 0.05 && Math.abs(good.cuts[1].end - 6.08) < 0.05);
  const bad = splitByPauses(speech([[5, 1], [1.7, 0]]), texts);
  assert.equal(bad.ok, false);
  assert.equal(bad.cuts.length, 3);
});

test("ZIP per karakter, per dialog, multitrack", () => {
  const line = (speakerId: string, start: number) => ({ speakerId, speakerName: speakerId, text: "t", manual: false, start, end: start + 1, pcm: tone(1), voice: "Kore", model: "m" });
  const lines = [line("A", 0), line("B", 2), line("A", 4)];
  assert.deepEqual(Object.keys(unzipSync(buildZip("p", lines, "character"))).sort(), ["A.wav", "B.wav", "metadata.json"]);
  assert.equal(Object.keys(unzipSync(buildZip("p", lines, "dialog"))).length, 4);
  assert.equal(unzipSync(buildZip("p", lines, "multitrack"))["B.wav"].length, 44 + 5 * 48000);
});

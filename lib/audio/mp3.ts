import { Mp3Encoder } from "@breezystack/lamejs";
import { SAMPLE_RATE } from "@/lib/audio/wav";

export async function encodeMp3(pcm: Int16Array, kbps = 128, sampleRate = SAMPLE_RATE): Promise<Uint8Array[]> {
  const encoder = new Mp3Encoder(1, sampleRate, kbps);
  const parts: Uint8Array[] = [];
  const block = 1152;
  for (let i = 0; i < pcm.length; i += block) {
    const out = encoder.encodeBuffer(pcm.subarray(i, i + block));
    if (out.length) parts.push(new Uint8Array(out));
    // Beri napas ke UI pada audio panjang.
    if (i % (block * 400) === 0) await new Promise((r) => setTimeout(r));
  }
  const tail = encoder.flush();
  if (tail.length) parts.push(new Uint8Array(tail));
  return parts;
}

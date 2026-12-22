# SuaraStudio AI

Text-to-Speech dan Multi-Dialog Studio dengan Google Gemini TTS (Next.js App Router, TypeScript, Tailwind).

## Menjalankan di komputer

Perlu Node.js 20.9 ke atas.

```bash
npm install
cp .env.example .env.local    # isi APP_SECRET
npm run dev                   # http://localhost:3000
```

Buka **Settings**, tempel API Key dari https://aistudio.google.com/apikey, lalu tekan **Tes koneksi**.

Perintah lain: `npm test` (perlu ffprobe), `npm run typecheck`, `npm run build`.

## Deploy ke Vercel

1. Unggah isi folder ini ke repository GitHub (jangan unggah `.env.local`).
2. Di https://vercel.com pilih **Add New > Project** dan impor repository tersebut.
3. Di **Environment Variables** isi sesuai tabel, lalu **Deploy**.

| Variabel | Kegunaan |
|---|---|
| `APP_SECRET` | Wajib untuk key per pengguna. Teks acak minimal 32 karakter. |
| `GEMINI_API_KEY` | Opsional. Satu key milik Anda untuk semua pengunjung. |
| `APP_PASSWORD` | Opsional, disarankan bila `GEMINI_API_KEY` diisi. |
| `GEMINI_TTS_MODELS` | Opsional. Ganti daftar model, dipisah koma. |

Jika `GEMINI_API_KEY` diisi tanpa `APP_PASSWORD`, siapa pun yang tahu alamatnya bisa memakai kuota Anda.
Kata sandi hanya bisa dipakai bila `APP_SECRET` juga diisi.

## Endpoint

| Endpoint | Fungsi |
|---|---|
| `POST /api/tts/generate` | Satu potongan narasi, hasil PCM 24 kHz 16-bit mono |
| `POST /api/tts/multi-dialog` | Satu giliran dialog |
| `GET /api/tts/voices` | Daftar voice, model, bahasa |
| `GET/POST/DELETE /api/settings/api-key` | Status, simpan, hapus key |
| `POST /api/settings/test-connection` | Cek key dan model |

Tidak ada `/api/audio/history`: audio disimpan di IndexedDB browser, bukan di server.

## Batasan

- Multi-speaker Gemini hanya 2 pembicara per permintaan, jadi dialog dibuat per giliran (satu permintaan per giliran).
- Gemini tidak punya angka kecepatan atau nada. Kecepatan dan gaya dikirim sebagai instruksi teks, hasilnya bisa bervariasi.
- Bahasa dideteksi dari teks. Pilihan bahasa dikirim sebagai petunjuk.
- Maksimal 50.000 karakter per proyek dan 200 giliran dialog. Jumlah karakter tidak dibatasi.
- Smart Resume menyimpan audio per segmen di browser ini saja. Tidak pindah ke perangkat lain, dan hilang bila data browser dihapus.
- Lanjut setelah kuota pulih dilakukan dengan menekan tombol Lanjutkan; tidak berjalan saat halaman ditutup.
- Audio Library hanya ada di browser dan perangkat yang membuatnya. Hapus data browser berarti hilang.
- Pembatas permintaan bersifat per instance server, bukan pembatas global.
- Mode browser offline hanya memutar, tidak bisa diunduh.

## Mengganti model

Ubah `DEFAULT_MODELS` di `lib/gemini/config.ts`, atau isi `GEMINI_TTS_MODELS`.

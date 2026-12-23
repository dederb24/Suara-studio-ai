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

## Multi-Dialog: hemat kuota dan konsistensi suara

- **Batch per karakter** (aktif secara bawaan): dialog milik karakter yang sama digabung dalam satu permintaan (maks. 8 dialog / 700 karakter), dipisah jeda panjang, lalu dipotong otomatis dan dirakit sesuai urutan cerita. Contoh naskah: 5 dialog menjadi 3 permintaan.
- **Cek potongan**: bila jeda kurang jelas atau durasi tidak sebanding dengan teks, editor potong terbuka. Potongan bisa digeser dan didengarkan tanpa memakai kuota. Tombol gunting di timeline membukanya kapan saja. Pemotongan otomatis berdasarkan hening tidak bisa mengenali kata, jadi tetap dengarkan hasilnya.
- **Buat ulang** satu dialog memakai satu permintaan tersendiri. Mengubah teks dalam sebuah batch membuat batch itu dibuat ulang.
- **Kunci suara** per karakter mengunci voice, gaya, kecepatan, bahasa, dan model.
- **Ekspor ZIP**: per karakter, per dialog, atau multitrack (tiap trek sepanjang timeline), semuanya disertai `metadata.json`.

## Cloud dengan kata sandi aplikasi (paling mudah)

Bila `APP_PASSWORD`, `APP_SECRET`, dan penyimpanan Vercel Blob (**Private**) terpasang, proyek dan audio bisa disimpan ke cloud tanpa login Google dan tanpa database. Masukkan kata sandi di Settings pada tiap perangkat. Gunakan kata sandi yang panjang, karena siapa pun yang mengetahuinya bisa membuka proyek Anda dan memakai kuota.

Tiap audio yang diunggah memakai 2 dari 2.000 penulisan Blob per bulan (paket Hobby), dan tiap simpan proyek juga 2.

## Login Google, database, dan penyimpanan cloud (opsional)

Tanpa variabel di bawah, aplikasi bekerja seperti biasa dan data hanya ada di browser.

### 1. Database dan penyimpanan audio (Vercel)

1. Buka proyek di Vercel, tab **Storage**, **Create Database**, pilih **Neon** (Postgres), paket gratis, lalu **Connect** ke proyek. `DATABASE_URL` terisi otomatis.
2. **Create Database** lagi, pilih **Blob**, akses **Private**, lalu **Connect**. Variabel Blob terisi otomatis.

Tabel dibuat sendiri saat pertama dipakai.

### 2. Login Google

1. Buka https://console.cloud.google.com, buat proyek, lalu **Google Auth Platform**. Isi nama aplikasi dan email, pilih audiens **External**, lalu tambahkan email Anda sebagai **Test user**.
2. **Clients**, **Create client**, jenis **Web application**. Pada **Authorized redirect URIs** isi `https://NAMA-APLIKASI.vercel.app/api/auth/callback`.
3. Di Vercel, **Settings**, **Environment Variables**, tambahkan:

| Variabel | Isi |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Client ID dari langkah 2 |
| `GOOGLE_CLIENT_SECRET` | Client secret dari langkah 2 |
| `ALLOWED_EMAILS` | Email Google yang boleh masuk, dipisah koma |
| `APP_SECRET` | Teks acak minimal 32 karakter (sama seperti sebelumnya bila sudah ada) |
| `APP_URL` | `https://NAMA-APLIKASI.vercel.app` |

4. **Redeploy**, lalu buka **Settings** di aplikasi dan tekan **Masuk dengan Google**.

### Perilaku

- Setelah login dipasang, `GEMINI_API_KEY` di server hanya bisa dipakai pengguna yang sudah masuk; `APP_PASSWORD` tidak dipakai lagi.
- **Semua email di `ALLOWED_EMAILS` berbagi proyek yang sama.** Isi hanya akun milik Anda sendiri.
- Berganti akun tidak mengubah kuota Gemini. Kuota mengikuti API key server.
- Yang disimpan di cloud: proyek (naskah, karakter, potongan) dan audio per segmen. File akhir dirakit ulang dari segmen tanpa kuota. Isi Audio Library tetap lokal.
- Proyek disimpan saat tombol **Simpan** ditekan. Bila dua perangkat menyimpan proyek yang sama, yang terakhir menang.
- Batas paket Hobby Vercel Blob (dicek Desember 2026): 1 GB, 2.000 unggahan per bulan, 10.000 pembacaan. Bila terlewati, Blob terkunci 30 hari. Sumber: https://vercel.com/docs/vercel-blob/usage-and-pricing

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

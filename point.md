# Catatan Diskusi: SuaraStudio AI

Pembaruan terakhir: 22 Des 2026

## Cara melanjutkan di akun lain
Unggah point.md dan suara-studio-ai.zip, lalu tulis: "Lanjutkan dari point.md".

## Preferensi kerja
- Balas dalam Bahasa Indonesia.
- "Jangan build dulu" berarti diskusi saja; "Go" berarti dikerjakan.
- Catat setiap poin diskusi di point.md.

## Status
- [x] HTML referensi dan dokumentasi Gemini TTS dianalisis.
- [x] Aplikasi dibuat: Dashboard, Single Narration, Multi-Dialog, Audio Library, Settings, API, WAV/MP3, README.
- [x] Diuji dengan server Gemini TIRUAN: 9 tes unit, build, alur browser, tampilan 360 px.
- [ ] Tes dengan API Key Gemini asli (dilakukan pengguna).
- [ ] Deploy ke Vercel (dilakukan pengguna, panduan di README).
- [ ] Mode browser offline belum diuji di perangkat asli.

## Keputusan
- API Key: tiap pengguna memasukkan key sendiri, terenkripsi di cookie httpOnly (perlu APP_SECRET). Opsi satu key server tetap ada (GEMINI_API_KEY + APP_PASSWORD).
- Model: gemini-3.8-flash-tts (default) dan gemini-3.8-flash-lite-tts.
- Teks panjang dipecah per 700 karakter; dialog satu permintaan per giliran; digabung di browser.
- Perbedaan dari HTML lama: slider nada dan kecepatan angka hanya di mode offline; Gemini memakai pilihan kecepatan berupa teks.

## Perlu dicek saat tes asli
1. Tes koneksi berhasil.
2. Narasi Bahasa Indonesia terdengar benar.
3. Gaya dan kecepatan terasa berbeda.
4. Dialog A, B, C: suara konsisten.
5. Kuota: perhatikan pesan "kuota tercapai" pada dialog panjang.
Jika ada error, kirim isi pesannya.

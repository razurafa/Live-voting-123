# ESM Live King & Queen Voting — Mula di sini

Ini ialah web app untuk tetamu mengundi melalui telefon menggunakan QR code. AJK menguruskan calon melalui dashboard admin. Keputusan akan refresh secara automatik setiap 2.5 saat dan pelumba dengan undian paling tinggi akan bergerak paling hampir ke garisan penamat.

## Apa yang ada dalam app

- Tetamu pilih **seorang King dan seorang Queen** dalam satu penghantaran undian.
- Tetamu tidak perlu install aplikasi; buka pautan melalui QR code.
- Dashboard AJK untuk tambah/padam calon, ubah nama dan emoji, tukar tajuk majlis, buka/tutup undian dan mulakan pusingan undian baharu.
- Paparan perlumbaan live untuk kedua-dua kategori.
- Pautan tetamu dan QR code dijana dalam dashboard.
- Setiap browser/peranti mendapat token rawak. Database menyimpan hash token sahaja dan menolak token sama daripada mengundi dua kali dalam pusingan yang sama.

## Penting tentang “satu device, satu undi”

App ini menguatkuasakan **satu undian bagi satu browser profile pada peranti yang sama dalam setiap pusingan undian**. Ia bukan pengesahan identiti fizikal. Jika tetamu clear site data, guna incognito, atau tukar browser pada telefon yang sama, browser itu mungkin mendapat token baharu. Untuk kawalan lebih ketat (contohnya benar-benar satu undi bagi setiap tetamu), gunakan kod undian unik seorang satu; itu memerlukan senarai kod dan proses pengedaran sebelum majlis.

## Setup kali pertama

Anda perlukan akaun Supabase untuk simpan undian secara online dan hosting web untuk beri satu pautan yang boleh dibuka semua tetamu. Setup dibuat sekali sahaja.

### 1. Cipta database Supabase

1. Buka https://supabase.com/ dan cipta projek baharu.
2. Simpan Database Password dengan selamat.
3. Dalam dashboard projek, buka **SQL Editor**.
4. Buka fail `schema.sql` daripada folder app ini.
5. Sebelum run SQL, tukar PIN contoh `246810` kepada PIN rahsia anda (gunakan PIN yang panjang dan sukar diteka). Cari baris:

   `values (1, extensions.crypt('246810', extensions.gen_salt('bf')))`

6. Paste keseluruhan kandungan `schema.sql` ke SQL Editor dan tekan **Run**. Jalankan sekali sahaja.

### 2. Sambungkan app kepada Supabase

1. Dalam Supabase, buka **Project Settings → API** (atau bahagian API Keys dalam dashboard semasa).
2. Salin **Project URL** dan **anon/public key**. Jangan gunakan `service_role` key.
3. Buka `config.js` dan gantikan nilai contoh:

   - `PASTE_SUPABASE_PROJECT_URL_HERE`
   - `PASTE_SUPABASE_ANON_KEY_HERE`

4. Save fail tersebut.

### 3. Publish app supaya QR boleh digunakan

Upload/publish fail web dalam folder ini (`index.html`, `styles.css`, `app.js`, `config.js`) menggunakan static hosting seperti Netlify atau Cloudflare Pages. Selepas publish, anda akan dapat satu URL awam, contohnya `https://nama-app.netlify.app`.

**Jangan scan QR semasa app masih dibuka sebagai fail dalam komputer.** QR perlu dijana selepas app mempunyai URL hosting yang boleh dicapai oleh telefon tetamu.

### 4. Sediakan calon dan uji

1. Buka URL app di browser, tambah `?admin=1` pada hujung URL.
2. Masukkan Admin PIN yang anda set dalam SQL.
3. Tambah calon King dan Queen. Anda boleh tukar emoji kepada 🏎️, 🏁, 🎸, 👑 atau simbol lain.
4. Uji melalui beberapa telefon/browser yang berbeza.
5. Semasa ujian, tutup undian dan gunakan **RESET / NEW VOTING ROUND** untuk kosongkan kiraan. Reset menaikkan nombor pusingan undian, jadi peranti yang sama boleh digunakan semula untuk menguji pusingan baharu.
6. Dashboard akan paparkan QR tetamu. Cetak QR atau letakkan pada skrin projektor.

## Cara guna pada hari majlis

1. Sebelum majlis: pastikan nama calon betul, QR boleh dibuka dan status ialah **Not open yet**.
2. Bila pengacara umumkan undian: AJK tukar status kepada **OPEN VOTING**.
3. Tetamu scan QR dan pilih satu King + satu Queen, kemudian tekan **SUBMIT MY VOTE**.
4. Paparkan halaman guest pada projektor untuk tunjuk perlumbaan undi. Refresh automatik berlaku setiap 2.5 saat.
5. Apabila masa tamat: AJK tukar status kepada **CLOSE VOTING**. Kiraan akhir kekal dipaparkan.

## Nota privasi dan operasi

- App tidak meminta nama, nombor telefon atau email tetamu.
- Browser token rawak dijana pada peranti; database menyimpan SHA-256 hash token, bukan token asal.
- Admin PIN dihantar untuk pengesahan melalui fungsi database. Jangan kongsi PIN dengan tetamu.
- Gunakan PIN yang unik dan jangan letakkan `service_role` key dalam `config.js`.
- App menggunakan Supabase dan QRCode CDN, jadi internet diperlukan untuk akses dan undian live.
- Untuk elak masalah rangkaian, sediakan hotspot/Wi-Fi yang stabil dan satu QR backup dengan URL bertulis.

## Struktur fail

- `index.html` — halaman web utama
- `styles.css` — tema visual rock merah/hitam
- `app.js` — fungsi undian, race track dan admin
- `config.js` — Supabase URL dan anon/public key
- `schema.sql` — jadual, keselamatan dan fungsi database

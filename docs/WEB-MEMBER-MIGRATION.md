# Cireng Indi Member
Website publik dikembalikan ke layout awal (CSS asli). Perubahan yang dipertahankan hanya tautan Member di header, perbaikan referensi aset yang hilang dan pengaitan navigasi yang sebelumnya tidak cocok dengan HTML. Member berada pada domain yang sama di /member/, dengan HTML, CSS dan JS terpisah; tidak mengubah katalog publik.

Member: login, daftar, pemulihan password, Beranda, Order, Member, Profil, katalog produk, pickup/delivery, COD, alamat, riwayat, diskon poin Rp500/poin, reward. RPC atomik ci_web_checkout memastikan saldo dan stok, idempotensi, pembatalan dan refund penuh. Pengujian database dengan pengguna sintetis di-rollback. Akun dan data produksi tetap di Supabase. Permintaan penghapusan akun melalui admin. Tidak ada Story.

Publikasi GitHub Pages pada cirengindi.com; URL publik harus diperiksa sebelum dinyatakan siap. Tidak ada perubahan DNS.

Web Push: area Member memiliki manifest, service worker, izin perangkat, aktivasi dan deaktivasi langganan, serta kotak masuk dari notifications yang difilter akun dan bisnis. Edge function ci-web-push mengirim Web Push dengan VAPID; cron Supabase mengecek antrean setiap menit. Private key dan dispatch secret tidak disimpan di GitHub. iPhone/iPad memerlukan Add to Home Screen dan izin notifikasi; pengiriman nyata ke perangkat harus diuji setelah HTTPS member tersedia.

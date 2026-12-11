# Migrasi Web Member — tahap pengujian

Web mobile-first dengan empat menu Beranda / Order / Member / Profil di /member/ memakai API cirengindi-compat yang sama dengan APK. Tidak ada migrasi tabel, akun atau saldo. Publishable key saja; token disimpan di memori tab dan tidak dicache. Refresh halaman membutuhkan login ulang.

Fitur: login username, registrasi, permintaan reset password, halaman recovery untuk token URL fragment, saldo, katalog/stok, keranjang, pickup/delivery COD, alamat, reward, riwayat dan logout. Story Member dikeluarkan dari scope atas permintaan pemilik. Penggunaan poin untuk diskon checkout dan penghapusan akun tidak diaktifkan karena kontrak API yang tersedia belum mendukung. Foto produk menggunakan aset asli APK, dipetakan berdasarkan nama produk; harga, stok dan ID dari API.

Sebelum merge/deploy: uji staging dengan akun khusus Cireng Indi (bukan akun SPG); verifikasi isolasi tenant, CORS dan RLS; konfirmasi URL https://cirengindi.com/reset-password/ dan https://cirengindi.com/reset-password pada allowlist Auth dan alur email recovery; uji akun APK, saldo, order COD, alamat, reward, stok, error network, sesi kadaluarsa, logout, perangkat iOS/Android dan desktop. Checkout belum idempotent di backend; jangan retry tanpa memeriksa riwayat. Verifikasi cutoff 20.00 WITA di backend. Jangan hentikan APK sampai pengujian dan backup selesai. PWA install/offline tidak diperlukan untuk penggunaan browser.

Admin tetap di admin.cirengindi.com. Tidak ada perubahan backend atau admin dalam PR ini.

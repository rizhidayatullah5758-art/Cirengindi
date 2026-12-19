# Cireng Indi — Serah terima operasional

Owner: https://owner.cirengindi.com
Member: https://cirengindi.com

## Uji penerimaan Owner (belum ditandatangani)
- [ ] Login Owner dan Member; pastikan hak akses terpisah.
- [ ] Pesanan COD dan transfer, verifikasi bukti, penugasan kurir, penyelesaian.
- [ ] Kasir, cetak ulang struk, refund dan rekonsiliasi.
- [ ] Stok, HPP manual, harga jual, promo dan poin sinkron tanpa refresh.
- [ ] Jadwal toko dan buka/tutup manual.
- [ ] Push Owner dan Member pada perangkat nyata, termasuk saat aplikasi ditutup.
- [ ] HPP tambah bahan dan scroll di HP/iPad.
- [ ] Laporan dan backup; verifikasi pemulihan di lingkungan terpisah.

## Pertumbuhan bertahap
Tidak ada upgrade berbayar otomatis. Pantau pengguna aktif, latensi API, error transaksi, koneksi database, realtime dan umur antrean push. Tinjau kapasitas pada 1.000, 10.000, 50.000, 100.000 dan 500.000 akun; lakukan pengujian beban terisolasi sebelum menaikkan kapasitas. Jumlah akun bukan bukti kapasitas simultan.

Pemicu investigasi awal (target operasional, bukan SLA teruji): error API >1%, p95 >1 detik, antrean transaksi push >5 menit, atau penggunaan koneksi >70% berkelanjutan. Jangan melakukan load test destruktif di produksi. Jangan mencampur data Starpoint Garage.

Status: menunggu UAT Owner; kapasitas 500.000 belum tervalidasi.

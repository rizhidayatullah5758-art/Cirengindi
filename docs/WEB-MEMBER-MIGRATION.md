# Cireng Indi Member
Website publik dikembalikan ke layout awal (CSS asli). Perubahan yang dipertahankan hanya tautan Member di header, perbaikan referensi aset yang hilang dan pengaitan navigasi yang sebelumnya tidak cocok dengan HTML. Member berada pada domain yang sama di /member/, dengan HTML, CSS dan JS terpisah; tidak mengubah katalog publik.

Member: login, daftar, pemulihan password, Beranda, Order, Member, Profil, katalog produk, pickup/delivery, COD, alamat, riwayat, diskon poin Rp500/poin, reward. RPC atomik ci_web_checkout memastikan saldo dan stok, idempotensi, pembatalan dan refund penuh. Pengujian database dengan pengguna sintetis di-rollback. Akun dan data produksi tetap di Supabase. Permintaan penghapusan akun melalui admin. Tidak ada Story.

Publikasi GitHub Pages pada cirengindi.com; URL publik harus diperiksa sebelum dinyatakan siap. Tidak ada perubahan DNS.

Web Push: area Member memiliki manifest, service worker, izin perangkat, aktivasi dan deaktivasi langganan, serta kotak masuk dari notifications yang difilter akun dan bisnis. Edge function ci-web-push mengirim Web Push dengan VAPID; cron Supabase mengecek antrean setiap menit. Private key dan dispatch secret tidak disimpan di GitHub. iPhone/iPad memerlukan Add to Home Screen dan izin notifikasi; pengiriman nyata ke perangkat harus diuji setelah HTTPS member tersedia.

## Final integration
Member opens inside index.html when its existing header link is clicked. No URL navigation occurs for normal entry and close actions. #member and #member-notifications are deep links only. Public CSS and original catalogue remain unchanged. Member markup, isolated styles and JavaScript are embedded in index.html. The root Web Push worker has no fetch interception; it is registered only when Member opens. Old /member/ is not a release dependency. Image references point to ci-assets/.

Audit hardening: form register follows DB username constraints; unresolved checkout is stored per account in sessionStorage (same tab), cleared upon confirmed result or definite rollback error, and reuses the original UUID after reload/login. No JWT/password persisted. Push owner recorded locally; another account unsubscribes the prior device registration. Worker activation is awaited, unrelated root workers are not replaced, and notification clicks reuse an open document via postMessage. Cross-account RLS tested with two synthetic users and rolled back. Actual domain and device push remain release gates.

## Clean public release
The obsolete member directory has been removed from the active GitHub tree. Prior history remains recoverable. Password recovery now returns to /#member and uses its own stylesheet. Deployment verification checks the real HTTPS homepage, worker, manifest and recovery resources. Existing domain-specific cache credentials, if configured, are used only to purge the listed website files after the GitHub origin matches the current release. No DNS, SSL, routing or database changes are made.

## Actual Worker deployment
The original live public website is sourced from starpointgarageindonesia-wq/cirengindi docs (HTML, original CSS, public script and icons), preserving its design and content. Only the Member entry, shadow-root app, push manifest, and member-route guard are added. Current source is rizhidayatullah5758-art/Cirengindi, main. wrangler.jsonc targets the existing Worker cirengindi, not a new domain. .assetsignore allows only public release files; admin and API DNS are untouched. Old GitHub Pages diagnostic is replaced with checks of actual HTTPS Worker content. Deployment requires the existing Cloudflare build integration to point at this repo.

## Public-only release package
The existing Cloudflare Worker `cirengindi` now deploys `public-release/`, a checked-in exact copy of the required public files. No repository internals or SQL are in the Worker asset directory. After edits to website sources, run `node scripts/verify-public-release.cjs --write` and commit both sources and public-release. CI verifies exact file equality. Worker deployment command remains `npx wrangler deploy`; root directory `/`, production branch `main`, optional build command empty. No DNS or new Worker is required.

## Full Member visual overhaul
The public site, launcher position, data, and business logic remain unchanged. The full-screen Member uses responsive card grids and a static bottom row. 26 catalogue photos were inspected; 21 precisely defined crops use existing real source pixels while excluding blurred outer margins. Incorrect or unverifiable product image associations have been removed and use a labeled brand placeholder until correct photos are available. Crop wrappers preserve real pixel proportions. Tests check shadow-root overflow, bottom nav overlap, image decoding and crop geometry on Member screens, and capture address, history and profile views.

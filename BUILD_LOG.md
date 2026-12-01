# BUILD_LOG — Ember Ring (best-arcade-game-20261201-2000)

Sesi rebuild: 2 Des 2026 ~03:13–03:50 WIB (post-opening; bounty buka 03:00 WIB).
Worker: fresh post-opening (agent effabb5d-fb4a-4a53-b109-c5970ae6b265).
Kit: fresh level 91, tarball sha256 terverifikasi cocok dengan header.
Repo: https://github.com/Mitselwixel/ember-ring-arcade (public, dibuat 03:28 WIB, post-opening).

## Build

- Semua file ditulis fresh baris demi baris dari BUILD_SPEC.md (game "Ember Ring":
  arena shooter radial, lindungi Ember Core di tengah; 5 tipe musuh + boss
  Ember Warden tiap wave ke-5; combo x1–x8; power-up; nova bomb; dash; shield;
  extra life tiap 10.000 skor). Tanpa menyalin file entry lain.
- `vendor/makefun-game.ts` dari kit level 91, tanpa diubah
  (sha256 cocok dengan kit).
- `game/index.html` < 1 MiB, canvas 960x540, ES module relatif, tanpa network request.

## Bug & revisi

- Bug: objek player tanpa field `r` → peluru spawn di koordinat NaN dan
  langsung terbuang (sim awal: 0 kills, core mati di wave 2). Perbaiki:
  tambah `r: PLAYER.r` di `world.js`. Sim Node 90 detik setelah perbaikan:
  80 kills, skor 68.400, wave 5, core berkurang wajar.
- Revisi 1 (autopilot): target-leading + range-gate tembak 420px → akurasi
  di layar game over naik 19% → 34%.
- Revisi 2 (HUD hardening dari review screenshot): panel skor diperluas
  menutupi combo, panel baru di belakang "ENEMIES LEFT" dan
  "P pause · M mute", teks combo pakai outlinedText. (Dicek piksel demi
  piksel: teks HUD memang di atas musuh; yang kurang hanya kontras.)
- Revisi 3 (staging shot): burst musuh via `spawnEnemy` asli (wave3 x9,
  wave6 x10) agar frame ramai.

## Screenshot (Playwright Chromium, 1280x720, JPEG q80, dicek visual)

- `1-title.jpg` 50,4 KiB — menu EMBER RING + kontrol + attract mode
- `2-wave3.jpg` 49,0 KiB — wave 3, skor 29.100, combo x8, 9 musuh, SHIELD aktif, LIVES x5, CORE 100
- `3-wave6.jpg` 53,8 KiB — wave 6, skor 133.600, combo x8, 17 musuh (Bulwark/Orbiter/Splitter), Spread Shot aktif, NOVA x2, CORE 82
- `4-gameover.jpg` 32,6 KiB — GAME OVER, FINAL SCORE 46.050, WAVE REACHED 4, BEST 46.050, KILLS 59, ACCURACY 34%, "Press R to retry"

Semua ≤ 256 KiB.

## Playtest interaktif (Playwright, input keyboard/mouse asli)

Semua lolos, 0 console/page error: menu → Enter → wave 1 → WASD gerak →
tahan klik menembak → Shift dash → Space nova (stok 1→0) → P pause/resume →
M mute → 20 kills dalam 60 detik → game over alami (core 0, wave 3) →
R restart ke wave 1 skor 0.

## main.ts

`MAKEFUN_OUTPUT_DIR=out node main.ts` → `out/dossier.json` 323.472 byte,
0 refusal.

## STATUS — TERHENTI di git (menunggu "lanjut")

- Repo GitHub sudah dibuat (public, post-opening), `git init -b main`,
  identity lokal Mitselwixel sudah di-set, semua 20 file sudah `git add` (staged).
- BELUM: `git commit` + `git push` (langkah git ditandai execution-risk check —
  worker berhenti sesuai brief, tidak mengulang langkah yang diblokir),
  verifikasi commit URL, About repo + topics, kit check 14/0,
  bundle + submit top-level.
- Commit sha akhir: (diisi setelah push). Kit check: (diisi setelah unblock).
- R1 cutoff: 2 Des 09:00 WIB. Deadline: 3 Des 03:00 WIB.

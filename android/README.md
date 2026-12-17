# Jelajah Kampus — Android (MapLibre Native)

Aplikasi Android native berbasis Kotlin dan **MapLibre Native Android SDK** untuk menampilkan peta interaktif kampus dari server **Vector Map Tile (VMT)** GitHub Pages (`https://bagus0630.github.io/geojson/tiles/{z}/{x}/{y}.pbf`).

## Fitur

- Menampilkan layer gedung, jalur jalan, dan titik kampus dari Vector Map Tile `.pbf` (zoom `0–20`) di atas basemap OpenStreetMap.
- Ketuk gedung atau jalur untuk melihat nama, kategori, dan deskripsi fitur.
- Tombol cepat untuk memusatkan kamera kembali ke area kampus (`-6.873335, 107.57597`).
- Auto-tag semantik (`v1.0.0`, `v1.0.1`, dst.) dan auto-build + release APK otomatis lewat `.github/workflows/release.yml` setiap kali `push` ke branch `main`.

## Release & Landing Page

- **Releases APK:** `https://github.com/BAGUS0630/geojson/releases`
- **Download APK Terbaru:** `https://github.com/BAGUS0630/geojson/releases/latest/download/jelajah-kampus.apk`
- **Landing Page (`croot.js`):** `https://bagus0630.github.io/geojson/landing/`

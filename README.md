# Sistem-Informasi-Geografis: Navigasi Peta Kampus

Aplikasi peta interaktif untuk menjelajahi gedung dan jalur kampus dari `714240060_.geojson` / `Mapspedia.geojson`.

## Vector Map Tile (VMT)

Server VMT statis di GitHub Pages, piramida `tiles/{z}/{x}/{y}.pbf` (`z = 0-20`) dari `Mapspedia.geojson`.

- TileJSON : https://bagus0630.github.io/geojson/tiles.json
- Tile : https://bagus0630.github.io/geojson/tiles/{z}/{x}/{y}.pbf
- Viewer : https://bagus0630.github.io/geojson/vmt.html
- Generate : `pip install mapbox-vector-tile mercantile shapely && python3 generate_vector_tiles.py 0 20` *(atau pakai Node.js: `node generate_vector_tiles.js 0 20`)*
- Uji curl : `./test_curl.sh https://bagus0630.github.io/geojson` *(atau di PowerShell: `.\test_curl.ps1 https://bagus0630.github.io/geojson`)*

## Aplikasi Android (MapLibre Native) & Auto-Release APK

- Source Android : [android/](android)
- Workflow Auto-Tag & Release APK : [.github/workflows/release.yml](.github/workflows/release.yml)
- Landing Page (`croot.js`) : https://bagus0630.github.io/geojson/landing/
- Releases APK : https://github.com/BAGUS0630/geojson/releases
- Download APK Terbaru : https://github.com/BAGUS0630/geojson/releases/latest/download/jelajah-kampus.apk

## Fitur Peta Utama (`index.html`)

- Cari nama gedung kampus, pilih hasil, dan arahkan peta ke lokasinya.
- Tentukan titik berangkat dan tujuan dengan mengeklik peta, lalu cari rute berkendara (OSRM).
- Zoom, geser peta, dan tampilkan lokasi saat ini (dengan izin browser).
- Tampilkan atau sembunyikan layer jalan dan gedung kampus.

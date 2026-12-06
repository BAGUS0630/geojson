# Sistem-Informasi-Geografis: Navigasi Peta Kampus

Aplikasi peta interaktif untuk menjelajahi gedung dan jalur kampus dari `714240060_.geojson` / `Mapspedia.geojson`.

## Vector Map Tile (VMT)

Server VMT statis di GitHub Pages, piramida `tiles/{z}/{x}/{y}.pbf` (`z = 0-20`) dari `Mapspedia.geojson`.

- TileJSON : https://bagus0630.github.io/geojson/tiles.json
- Tile : https://bagus0630.github.io/geojson/tiles/{z}/{x}/{y}.pbf
- Viewer : https://bagus0630.github.io/geojson/vmt.html
- Generate : `pip install mapbox-vector-tile mercantile shapely && python3 generate_vector_tiles.py 0 20` *(atau pakai Node.js: `node generate_vector_tiles.js 0 20`)*
- Uji curl : `./test_curl.sh https://bagus0630.github.io/geojson` *(atau di PowerShell: `.\test_curl.ps1 https://bagus0630.github.io/geojson`)*

## Fitur Peta Utama (`index.html`)

- Cari nama gedung kampus, pilih hasil, dan arahkan peta ke lokasinya.
- Tentukan titik berangkat dan tujuan dengan mengeklik peta, lalu cari rute berkendara (OSRM).
- Zoom, geser peta, dan tampilkan lokasi saat ini (dengan izin browser).
- Tampilkan atau sembunyikan layer jalan dan gedung kampus.

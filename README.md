# Jelajah+ — Peta Kampus

Aplikasi peta interaktif untuk menjelajahi gedung dan jalur kampus dari `714240060_.geojson`. Peta menggunakan Leaflet dengan peta dasar OpenStreetMap.

## Menjalankan

Jalankan folder ini melalui server HTTP statis (jangan membuka `index.html` langsung), lalu buka alamat lokal yang ditampilkan server. Contoh:

```sh
python -m http.server 8000
```

Kemudian buka `http://localhost:8000`.
Koneksi internet diperlukan untuk memuat pustaka Leaflet, ubin peta OpenStreetMap, dan layanan rute OSRM. Data gedung dan jalur kampus dimuat dari `714240060_.geojson` di folder proyek.

## Fitur

- Cari nama gedung kampus, pilih hasil, dan arahkan peta ke lokasinya.
- Tentukan titik berangkat dan tujuan dengan mengeklik peta, lalu cari rute berkendara.
- Zoom, geser peta, dan tampilkan lokasi saat ini (dengan izin browser).
- Tampilkan atau sembunyikan layer raster tile piramid (VMT), jaringan jalan, dan gedung kampus.

Pencarian rute berkendara menggunakan layanan OSRM publik dan memerlukan koneksi internet. Koordinat titik yang dipilih dikirim ke layanan tersebut untuk menghitung rute.

## Server Map Tile Piramid (GitHub Pages)

Potongan raster tile disimpan dengan struktur piramida `tiles/{z}/{x}/{y}.png` untuk level zoom `15` sampai `19` di sekitar area kampus (`-6.874764, 107.574802` s.d. `-6.871893, 107.577227`):

- Zoom 15: `1` tile (`15/26175/17011.png`)
- Zoom 16: `1` tile (`16/52351/34022.png`)
- Zoom 17: `4` tile (`17/104702..104703/68044..68045.png`)
- Zoom 18: `9` tile (`18/209405..209407/136088..136090.png`)
- Zoom 19: `20` tile (`19/418811..418814/272176..272180.png`)

### Generate Ulang Tile Piramid
```sh
node generate_tiles.js
```

### Pengujian dengan `curl` (Setelah GitHub Pages Aktif)
```sh
curl -I https://bagus0630.github.io/geojson/tiles/15/26175/17011.png
curl -I https://bagus0630.github.io/geojson/tiles/16/52351/34022.png
curl -I https://bagus0630.github.io/geojson/tiles/17/104703/68044.png
curl -I https://bagus0630.github.io/geojson/tiles/18/209406/136089.png
curl -I https://bagus0630.github.io/geojson/tiles/19/418812/272178.png
```

#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-https://bagus0630.github.io/geojson}"
BASE_URL="${BASE_URL%/}"

URLS=(
  "$BASE_URL/tiles.json"
  "$BASE_URL/vmt.html"
  "$BASE_URL/tiles/0/0/0.pbf"
  "$BASE_URL/tiles/5/25/16.pbf"
  "$BASE_URL/tiles/10/817/531.pbf"
  "$BASE_URL/tiles/15/26175/17011.pbf"
  "$BASE_URL/tiles/16/52351/34022.pbf"
  "$BASE_URL/tiles/17/104703/68044.pbf"
  "$BASE_URL/tiles/18/209406/136089.pbf"
  "$BASE_URL/tiles/19/418812/272178.pbf"
  "$BASE_URL/tiles/20/837625/544356.pbf"
)

echo "Menguji server VMT: $BASE_URL"
echo "========================================"
for url in "${URLS[@]}"; do
  result=$(curl -sS -o /dev/null -w "HTTP %{http_code} | %{size_download} bytes | %{content_type}" "$url")
  printf "%-62s -> %s\n" "$url" "$result"
done

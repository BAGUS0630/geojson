param(
  [string]$BaseUrl = "https://bagus0630.github.io/geojson"
)

$BaseUrl = $BaseUrl.TrimEnd("/")

$Urls = @(
  "$BaseUrl/tiles.json",
  "$BaseUrl/vmt.html",
  "$BaseUrl/tiles/0/0/0.pbf",
  "$BaseUrl/tiles/5/25/16.pbf",
  "$BaseUrl/tiles/10/817/531.pbf",
  "$BaseUrl/tiles/15/26175/17011.pbf",
  "$BaseUrl/tiles/16/52351/34022.pbf",
  "$BaseUrl/tiles/17/104703/68044.pbf",
  "$BaseUrl/tiles/18/209406/136089.pbf",
  "$BaseUrl/tiles/19/418812/272178.pbf",
  "$BaseUrl/tiles/20/837625/544356.pbf"
)

Write-Host "Menguji server VMT: $BaseUrl"
Write-Host "========================================"
foreach ($u in $Urls) {
  $res = curl.exe -sS -o NUL -w "HTTP %{http_code} | %{size_download} bytes | %{content_type}" $u
  Write-Host ("{0,-62} -> {1}" -f $u, $res)
}

import { getJSON } from "https://cdn.jsdelivr.net/gh/crootjs/lib@0.0.40/api.min.js";
import { setInner, setInnerText } from "https://cdn.jsdelivr.net/gh/crootjs/lib@0.0.40/element.min.js";

const REPO = "BAGUS0630/geojson";

const sizeOf = (assets, ext) => assets?.find((a) => a.name.endsWith("." + ext))?.size;

const { status, data } = await getJSON(`https://api.github.com/repos/${REPO}/releases/latest`, null, {
  cache: {
    key: "jelajahKampusLatestRelease",
    ttl: 3600,
    staleIfError: true,
    select: (release) => ({
      tag: release.tag_name,
      publishedAt: release.published_at,
      apkSize: sizeOf(release.assets, "apk"),
    }),
  },
});

const megabytes = (bytes) => (bytes / 1048576).toFixed(1) + " MB";

if (status === 200 && data) {
  if (data.apkSize) {
    setInnerText("dl-apk-info", `Direct install · ${megabytes(data.apkSize)}`);
  }
  const date = new Date(data.publishedAt).toLocaleDateString("id-ID", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  setInnerText("dl-version", `Versi ${data.tag} · Dirilis ${date}`);
} else {
  setInner(
    "dl-version",
    `<a href="https://github.com/${REPO}/releases" target="_blank" rel="noopener">Lihat daftar rilis di GitHub</a>`
  );
}

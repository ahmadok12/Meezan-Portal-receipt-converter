const cachePrefix = "receipt-converter:" + self.registration.scope + ":";
const currentCache = cachePrefix + "a4b1ff285832ef3e614a";
const assets = [
  "./", "./index.html", "./style.css", "./app.mjs", "./receipt.mjs", "./pdf.mjs", "./meezan-bank-logo.png", "./bankislami-logo.png"
];
const assetUrls = new Set(assets.map((path) => new URL(path, self.registration.scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(currentCache);
    await cache.addAll(assets.map((asset) => new Request(asset, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(cachePrefix) && key !== currentCache).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.search = "";
  if (!assetUrls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(currentCache);
    return (await cache.match(url.href)) ?? fetch(event.request);
  })());
});

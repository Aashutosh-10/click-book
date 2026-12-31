/* Click Book service worker: offline page shell and bounded offline book cache. */
const SHELL_CACHE = "click-book-shell-v5";
const BOOKS_CACHE = "click-book-books-v2";
const MAX_CACHED_BOOKS = 15;
const ASSETS = ["/", "/index.html", "/styles.css", "/shells.css", "/script.js", "/app-dynamic.js", "/config.js", "/manifest.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith("click-book-") && key !== SHELL_CACHE && key !== BOOKS_CACHE
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimBooksCache() {
  const cache = await caches.open(BOOKS_CACHE);
  const keys = await cache.keys();
  if (keys.length <= MAX_CACHED_BOOKS) return;
  const excess = keys.length - MAX_CACHED_BOOKS;
  for (let i = 0; i < excess; i += 1) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener("message", (e) => {
  if (!e.data || e.data.type !== "CLEAR_OFFLINE_BOOKS") return;
  e.waitUntil(
    caches.delete(BOOKS_CACHE).then(() => {
      if (e.ports && e.ports[0]) {
        e.ports[0].postMessage({ ok: true });
      }
    })
  );
});

function isBookFileUrl(url) {
  const isSupabaseBook = url.includes("/storage/v1/object/public/book-files/");
  const isWorkerBook =
    /\/files\/[^/?#]+\.(?:pdf|epub)(?:[?#]|$)/i.test(url) ||
    url.includes("/b2-files/");
  return (isSupabaseBook || isWorkerBook) && !/\.webp(?:[?#]|$)/i.test(url);
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;

  const url = e.request.url;

  /* Book files: cache first with bounded LRU/FIFO cap so student phones don't fill up. */
  if (isBookFileUrl(url)) {
    e.respondWith(
      caches.open(BOOKS_CACHE).then(async (cache) => {
        const cached = await cache.match(e.request);
        if (cached) return cached;
        const res = await fetch(e.request);
        if (res.ok) {
          cache.put(e.request, res.clone()).then(() => trimBooksCache()).catch(() => {});
        }
        return res;
      })
    );
    return;
  }

  /* Page files: network first, so new deploys show at once. Use the cache when offline. */
  if (url.startsWith(self.location.origin)) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(e.request, clone));
          }
          return res;
        })
        .catch(() =>
          caches.open(SHELL_CACHE).then(async (cache) => {
            const cached = await cache.match(e.request);
            return cached || cache.match("/index.html");
          })
        )
    );
  }
});

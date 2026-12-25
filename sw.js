const CACHE_NAME = 'dse-pw-v5-0';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(
        PRECACHE_URLS.map(function (url) {
          return fetch(new Request(url, { cache: 'reload' })).then(function (res) {
            if (res && res.status === 200) {
              return cache.put(url, res);
            }
          });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) {
          return caches.delete(k);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function fetchWithTimeout(request, ms) {
  return new Promise(function (resolve, reject) {
    const timer = setTimeout(function () { reject(new Error('timeout')); }, ms);
    fetch(request).then(function (res) {
      clearTimeout(timer);
      resolve(res);
    }, function (err) {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function fallbackNavCache() {
  return caches.match('./index.html').then(function (r) {
    return r || caches.match('./');
  });
}

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  const isNav = event.request.mode === 'navigate';

  if (isNav) {
    event.respondWith(
      fetchWithTimeout(event.request, 3500).then(function (networkRes) {
        if (networkRes && networkRes.status >= 200 && networkRes.status < 500) {
          if (networkRes.status === 200 && networkRes.type === 'basic') {
            const copy = networkRes.clone();
            event.waitUntil(
              caches.open(CACHE_NAME).then(function (cache) {
                return cache.put('./index.html', copy);
              })
            );
          }
          return networkRes;
        }
        return fallbackNavCache().then(function (cached) { return cached || networkRes; });
      }).catch(function () {
        return fallbackNavCache().then(function (cached) { return cached || Response.error(); });
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request).then(function (networkRes) {
      if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
        const copy = networkRes.clone();
        event.waitUntil(
          caches.open(CACHE_NAME).then(function (cache) {
            return cache.put(event.request, copy);
          })
        );
      }
      return networkRes;
    }).catch(function () {
      return caches.match(event.request).then(function (cached) {
        return cached || Response.error();
      });
    })
  );
});

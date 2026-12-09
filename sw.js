/* ตัวช่วยเปิดแอปตอนไม่มีเน็ต: เก็บหน้าแอปไว้ในเครื่อง เปิดจากแคชก่อน แล้วอัปเดตเงียบ ๆ ตอนมีเน็ต */
var CACHE = 'sa-cache-v1';
var BASE = self.registration.scope;
var APP = BASE + 'index.html';
var FILES = [APP, BASE + 'manifest.webmanifest', BASE + 'icon-192.png', BASE + 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(FILES.map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function same(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  var x = new Uint8Array(a), y = new Uint8Array(b);
  for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

function tell() {
  self.clients.matchAll().then(function (cs) { cs.forEach(function (c) { c.postMessage({ type: 'sa-updated' }); }); });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   /* ตู้กลาง (Google) และเว็บอื่นไม่ยุ่ง */
  var isPage = req.mode === 'navigate' || url.pathname === new URL(APP).pathname || url.pathname === new URL(BASE).pathname;
  var key = isPage ? APP : req.url;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(key).then(function (cached) {
      var old = cached && cached.clone();   /* เก็บสำเนาไว้เทียบ เพราะตัวจริงถูกส่งให้หน้าเว็บอ่านไปแล้ว */
      var net = fetch(isPage ? APP : req, { cache: 'no-cache' }).then(function (r) {
        if (!r || !r.ok) return r;
        var copy = r.clone();
        if (isPage && cached) {
          Promise.all([old.arrayBuffer(), r.clone().arrayBuffer()]).then(function (p) {
            c.put(key, copy);
            if (!same(p[0], p[1])) tell();
          }).catch(function () {});
        } else c.put(key, copy);
        return r;
      }).catch(function () { return null; });
      if (cached) { e.waitUntil(net); return cached; }
      return net.then(function (r) { return r || new Response('ออฟไลน์ และยังไม่เคยเปิดแอปนี้ตอนมีเน็ต', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); });
    });
  }));
});

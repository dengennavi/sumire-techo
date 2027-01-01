// オフライン対応：アプリ本体をキャッシュ。更新時は VERSION を上げる
const VERSION = "v23-2027-01-01";
const FILES = ["./", "index.html", "style.css", "app.js", "calc.js", "rules.js", "config.js", "privacy.html", "takarat.html", "takarat-deadline.html", "calendar.html", "watch.html", "hazure.html", "cannot-go.html", "oya.html", "fukusou.html", "shiro.html", "start.html", "mochimono.html", "opera.html", "nimotsu.html", "planner.html", "ensei.html", "sasou.html", "scripts/ensei.mjs", "scripts/sasou.mjs", "support.html", "zenjitsu.html", "miru.html", "card.html", "scripts/support.mjs", "scripts/zenjitsu.mjs", "scripts/miru.mjs", "scripts/card.mjs", "data/miru.json", "gohan.html", "makuai.html", "scripts/gohan.mjs", "scripts/makuai.mjs", "data/gohan.json", "seki.html", "sekimemo.html", "gekijo.html", "scripts/seki.mjs", "scripts/sekimemo.mjs", "hajimete.html", "quiz.html", "tegami.html", "kaimono.html", "nokosu.html", "scripts/hajimete.mjs", "scripts/quiz.mjs", "scripts/tegami.mjs", "scripts/kaimono.mjs", "scripts/start.mjs", "scripts/planner.mjs", "scripts/opera.mjs", "scripts/nimotsu.mjs", "scripts/cannot-go.mjs", "scripts/fukusou.mjs", "scripts/shiro.mjs", "scripts/schedule-parse.mjs", "scripts/next-chance.mjs", "scripts/friends-pdf-parse.mjs", "sanpo.html", "print.html", "kashikiri.html", "overseas.html", "scripts/sanpo.mjs", "scripts/print.mjs", "scripts/overseas.mjs", "scripts/techo.mjs", "scripts/mochimono.mjs", "scripts/watch.mjs", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// 同一オリジンのみ：ネット優先→失敗時キャッシュ（ルール更新を早く届けるため）
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(VERSION).then((ca) => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

// Service worker: ให้แอปเปิดได้แม้ไม่มีเน็ต และอัปเดตเองเมื่อมีเวอร์ชันใหม่
// หน้าเว็บของเรา: ลองโหลดจากเน็ตก่อน (ได้เวอร์ชันล่าสุด) ถ้าไม่มีเน็ตค่อยใช้ของที่เก็บไว้
// ไลบรารีจาก CDN และฟอนต์: ใช้ของที่เก็บไว้ก่อน แล้วค่อยอัปเดตเบื้องหลัง
// ข้อมูลจาก Supabase: ไม่เก็บ ส่งตรงไปที่เน็ตเสมอ (แอปจัดการ offline เองแล้ว)
const VERSION = '20261216160143';
const CACHE = 'somtam-' + VERSION;
const SHELL = ['./', './index.html', './owner.html', './supabase-config.js', './core.js', './style.css',
  './manifest.webmanifest', './manifest-owner.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png'];
const CDN = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('somtam-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('.supabase.co')) return;

  if (CDN.includes(url.hostname)) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  if (url.origin === self.location.origin) {
    e.respondWith(fetch(req).then(r => {
      if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    }).catch(async () => (await caches.match(req)) || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)));
  }
});

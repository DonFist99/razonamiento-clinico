/* Service worker de Razonamiento clínico (sin contraseña).
   Copia primero: la app abre al instante con la copia guardada y, a la vez, pide la versión nueva y la guarda.
   Si la nueva es distinta, avisa a la página para que ofrezca recargar. Sin copia, espera a la red.
   (21-11-2026: desde algunas redes las direcciones de workers.dev tardan 20 s o más en conectar; con «red primero» la app
   tardaba eso en abrir cada vez.) Cambia el nombre de la caché si cambia la lista de archivos. */
const CACHE = "razonamiento-v3";
const ARCHIVOS = ["razonamiento.html", "manifest.webmanifest", "icono-192.png", "icono-512.png"];

// Cloudflare Pages redirige «razonamiento.html» a «/razonamiento»; una respuesta redirigida no puede servirse a una
// navegación, así que se guarda como respuesta nueva con el mismo contenido
const limpia = async (r) => r.redirected ? new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers }) : r;
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(ARCHIVOS.map(async (a) => {
    const r = await fetch(a, { cache: "no-cache" });
    if (r.ok) await c.put(a, await limpia(r));
  }))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const huella = (r) => r && (r.headers.get("etag") || r.headers.get("last-modified") || r.headers.get("content-length"));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  const nav = e.request.mode === "navigate", clave = nav ? "razonamiento.html" : e.request;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const guardada = await c.match(clave, { ignoreSearch: true });
    const red = fetch(nav ? "razonamiento.html" : e.request, { cache: "no-cache" }).then(limpia).then(async (r) => {
      if (r.ok) {
        await c.put(clave, r.clone());
        if (nav && guardada && huella(guardada) !== huella(r)) {
          for (const cl of await self.clients.matchAll({ type: "window" })) cl.postMessage({ tipo: "version-nueva" });
        }
      }
      return r;
    });
    if (guardada) { e.waitUntil(red.catch(() => {})); return guardada; }
    return red.catch(() => new Response("Sin conexión y sin copia guardada. Abre la app una vez con conexión.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }));
  }));
});

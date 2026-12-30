// Registers the service worker that keeps every app available offline.
{
  const worker = new URL('sw.js', document.currentScript.src);
  addEventListener('load', () => {
    try {
      navigator.serviceWorker.register(worker).catch(() => {});
    } catch {
      // No service workers here, such as in a sandboxed frame or on plain http.
    }
  });
}

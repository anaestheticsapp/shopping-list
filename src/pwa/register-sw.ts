export interface SwUpdateDetail {
  applyUpdate: () => void;
}

function notifyUpdate(worker: ServiceWorker): void {
  window.dispatchEvent(
    new CustomEvent<SwUpdateDetail>('sw-update-available', {
      detail: {
        applyUpdate: () => {
          worker.postMessage({ type: 'SKIP_WAITING' });
        },
      },
    }),
  );
}

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;

  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((registration) => {
        if (registration.waiting) {
          notifyUpdate(registration.waiting);
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdate(installing);
            }
          });
        });
      })
      .catch(() => {
        // Service worker registration can fail on non-HTTPS origins other than localhost
      });
  });
}

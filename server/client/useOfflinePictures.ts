import { useEffect } from 'react';
import { useAppState } from '../../src/state/AppContext.tsx';
import { FIGURE_SETS } from '../../src/figures/figures.ts';
import { largeImg, smallImg } from '../../src/figures/imageSrc.ts';

const figures = new Map(FIGURE_SETS.flatMap((set) => set.figures).map((fig) => [fig.id, fig.img]));

// Keeps the pictures of the figures on this screen's collection, and no others, so nothing is left
// of an account that signed out. public/sw.js shows them.
async function keepPictures(ids: string[], isCurrent: () => boolean): Promise<void> {
  await navigator.serviceWorker.ready;
  const cache = await caches.open('pictures');
  const wanted = new Set(
    ids.flatMap((id) => {
      const src = figures.get(id);
      return src ? [smallImg(src), largeImg(src)] : [];
    }),
  );
  const kept = new Set<string>();
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (!isCurrent()) return;
    if (wanted.has(path)) kept.add(path);
    else await cache.delete(request);
  }
  // One at a time, so these never hold up what's on screen.
  for (const path of wanted) {
    if (kept.has(path)) continue;
    const response = await fetch(path, { priority: 'low' });
    if (!isCurrent()) return;
    if (response.headers.get('content-type')?.startsWith('image/')) await cache.put(path, response);
  }
}

export function useOfflinePictures(): void {
  const { collection } = useAppState().state;
  const ids = Object.keys(collection).toSorted().join();

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !('caches' in window)) return;
    let current = true;
    // Offline or out of space: the next opening tries again.
    keepPictures(ids.split(','), () => current).catch(() => undefined);
    return () => {
      current = false;
    };
  }, [ids]);
}

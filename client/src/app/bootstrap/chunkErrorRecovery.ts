import { logger } from '@infra/logger';

const RELOADED_AT_KEY = 'chunk-error-reloaded-at';
const RELOAD_AGAIN_AFTER_MS = 5 * 60 * 1000;

function hasJustReloaded(): boolean {
  const reloadedAt = Number(sessionStorage.getItem(RELOADED_AT_KEY));
  return Date.now() - reloadedAt < RELOAD_AGAIN_AFTER_MS;
}

function handleChunkError(event: Event): void {
  if (!navigator.onLine || hasJustReloaded()) {
    logger.error('Chunk load failed and a reload would not help');
    return;
  }

  event.preventDefault();
  logger.warn('Chunk load failed, reloading to get fresh assets');
  sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
  window.location.reload();
}

export function initChunkErrorRecovery(): void {
  window.addEventListener('vite:preloadError', handleChunkError);
}

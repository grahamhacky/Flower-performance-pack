import type { FlowerApi } from '../../shared/api';
import { createMockApi } from './mock';

const injected = typeof window !== 'undefined' ? window.flower : undefined;

function unavailableApi(): FlowerApi {
  const fail = (): never => {
    throw new Error(
      'Flower could not reach its secure backend. Restart the app. If the problem continues, reinstall Flower.'
    );
  };
  return new Proxy({} as FlowerApi, { get: () => fail });
}

/**
 * The browser build is a preview with a mock bridge. The packaged build must
 * always use the preload bridge: a missing preload is a broken install, not a
 * reason to show convincing fake results.
 */
export const api: FlowerApi =
  injected ?? (import.meta.env.DEV ? createMockApi() : unavailableApi());

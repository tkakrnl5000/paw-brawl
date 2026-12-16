import RAPIER from '@dimforge/rapier3d-compat';

export type RapierModule = typeof RAPIER;

let initPromise: Promise<RapierModule> | null = null;
let initializedModule: RapierModule | null = null;

/**
 * Isolated Rapier3D initializer.
 * Browser and Node.js runtimes use `@dimforge/rapier3d-compat` (base64-inlined WASM).
 * If migrating to Cloudflare Durable Objects later, swap this adapter to load
 * `@dimforge/rapier3d` with a statically imported `.wasm` ES module.
 */
export async function initRapier(): Promise<RapierModule> {
  if (initializedModule) return initializedModule;
  if (!initPromise) {
    initPromise = RAPIER.init().then(() => {
      initializedModule = RAPIER;
      return RAPIER;
    });
  }
  return initPromise;
}

export function getRapierSync(): RapierModule {
  if (!initializedModule) {
    throw new Error('Rapier3D has not been initialized. Await initRapier() first.');
  }
  return initializedModule;
}

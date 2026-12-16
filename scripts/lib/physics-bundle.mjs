/**
 * Loads the production physics engine (src/physics/index.ts) into a plain
 * Node test, so `node --test` can reproduce course numbers against the real
 * code without a build step or a TypeScript loader flag.
 *
 * How: rolldown (Vite 8's bundler, already installed with vite) bundles the
 * TypeScript barrel in memory to one ES module, which is imported from a
 * data: URL. src/physics/ has no imports outside itself and no DOM (ADR 0001),
 * so the bundle is self-contained. Nothing is written to disk.
 *
 * Used by course-number tests (contract R13.1). Production code never
 * imports this file.
 */
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const ENTRY = fileURLToPath(new URL('../../src/physics/index.ts', import.meta.url));

let cached;

/** Resolves to the module namespace of src/physics/index.ts. */
export function loadPhysics() {
  cached ??= loadPhysicsFrom(ENTRY);
  return cached;
}

/**
 * Bundles and imports the physics barrel at `entry` (an absolute path to an
 * index.ts). Used by scripts/verify-historical.mjs to load the engine from a
 * pinned commit's tree exported to a temporary directory (contract R20.6).
 */
export async function loadPhysicsFrom(entry) {
  const bundle = await rolldown({ input: entry, logLevel: 'silent' });
  try {
    const { output } = await bundle.generate({ format: 'esm' });
    const code = output[0].code;
    return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  } finally {
    await bundle.close();
  }
}

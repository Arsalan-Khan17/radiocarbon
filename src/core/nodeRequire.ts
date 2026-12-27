/**
 * Runs a data script shipped beside the built entry (dist/locales/<id>.js, dist/data/tz.js) on Node.
 * The scripts store their data on globalThis, so nothing is returned. False where there is no
 * node:module, or when the file is missing (e.g. an application bundled into a single file).
 */
export function requireBeside(path: string): boolean {
  const proc = (globalThis as { process?: { getBuiltinModule?: (m: string) => unknown } }).process;
  try {
    const mod = proc?.getBuiltinModule?.('node:module') as { createRequire(base: string): (id: string) => unknown } | undefined;
    if (!mod) return false;
    mod.createRequire(import.meta.url)(path);
    return true;
  } catch {
    return false;
  }
}

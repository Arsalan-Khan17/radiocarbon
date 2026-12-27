/**
 * Runs a data script shipped beside the built entry (dist/data/tz.js, dist/locales/load.cjs) on Node.
 * The scripts store their data on globalThis. One that exports a function is called with `arg`. False where there is no
 * node:module, or when the file is missing (e.g. an application bundled into a single file).
 */
export function requireBeside(path: string, arg?: string): boolean {
  const proc = (globalThis as { process?: { getBuiltinModule?: (m: string) => unknown } }).process;
  try {
    const mod = proc?.getBuiltinModule?.('node:module') as { createRequire(base: string): (id: string) => unknown } | undefined;
    if (!mod) return false;
    const loaded = mod.createRequire(import.meta.url)(path);
    if (typeof loaded === 'function') loaded(arg);
    return true;
  } catch {
    return false;
  }
}

/**
 * Date macros (Carbon Traits/Macro.php + Traits/Date.php callMacroMethod / __callStatic).
 * Registry: the factory settings (`macros`, `genericMacros`) and per-instance settings.
 */
import { CarbonBase } from '../CarbonBase.js';
import { registry } from '../registry.js';
import { Factory, FactoryImmutable } from '../../factory/Factory.js';
import { BadMethodCallError, UnknownMethodError } from '../../errors/index.js';
import { assertMacroName, bindMacroContext, installShim, macroHooks, type MacroFunction, type CarbonMacros } from '../../macros/core.js';

declare module '../CarbonBase.js' {
  interface CarbonBase extends CarbonMacros {
    /** Calls a macro (local, then factory, then generic macros); works for any name. */
    callMacro(name: string, ...args: unknown[]): unknown;
    hasLocalMacro(name: string): boolean;
    getLocalMacro(name: string): MacroFunction | null;
  }
}

const P = CarbonBase.prototype;

/** Generic macros of a factory, highest priority first. */
export function factoryGenericMacros(f: Factory): MacroFunction[] {
  const generic = (f.getSettings().genericMacros ?? {}) as Record<number, MacroFunction[]>;
  return Object.keys(generic)
    .map(Number)
    .sort((a, b) => b - a)
    .flatMap((k) => generic[k] ?? []);
}

/** Runs generic macros in order; a BadMethodCallError means "not mine, try the next one". */
function runGeneric(list: MacroFunction[], self: unknown, name: string, args: unknown[]): { found: boolean; value?: unknown } {
  for (const generic of list) {
    try {
      return { found: true, value: generic.call(self, name, ...args) };
    } catch (e) {
      if (e instanceof BadMethodCallError) continue;
      throw e;
    }
  }
  return { found: false };
}

P.getLocalMacro = function (name) {
  const local = this._local.macros?.[name];
  if (local) return local;
  return this._fac().getMacro(name);
};

P.hasLocalMacro = function (name) {
  return this._local.macros?.[name] != null || this._fac().hasMacro(name);
};

P.callMacro = function (name, ...args) {
  return bindMacroContext(this, () => {
    const macro = this.getLocalMacro(name);
    if (macro) return macro.apply(this, args);
    const local = this._local.genericMacros;
    const localList = (Array.isArray(local) ? local : Object.values(local ?? {}).flat()) as MacroFunction[];
    const r = runGeneric([...localList, ...factoryGenericMacros(this._fac())], this, name, args);
    if (r.found) return r.value;
    if (this._strict()) throw new UnknownMethodError(`Method ${name} does not exist.`);
    return null;
  });
};

/** Carbon __callStatic for macros: `this` inside the macro is the class. */
export function callStaticMacro(cls: object, name: string, args: unknown[]): unknown {
  const f = FactoryImmutable.getInstance();
  return bindMacroContext(null, () => {
    const macro = f.getMacro(name);
    if (macro) return macro.apply(cls, args);
    const r = runGeneric(factoryGenericMacros(f), cls, name, args);
    if (r.found) return r.value;
    if (f.isStrictModeEnabled()) throw new UnknownMethodError(`Method Carbon\\${(cls as { name: string }).name}::${name} does not exist.`);
    return null;
  });
}

/** Validates the name and installs the instance, static and factory shims for a date macro. */
function installDateMacro(name: string): void {
  const C = registry.Carbon as object & { prototype: object };
  const I = registry.CarbonImmutable as object & { prototype: object };
  assertMacroName(name, [CarbonBase.prototype, C.prototype, I.prototype, C, I], 'Carbon');
  installShim(CarbonBase.prototype, name, function (this: CarbonBase, ...args: unknown[]) {
    return this.callMacro(name, ...args);
  });
  for (const cls of [C, I]) {
    installShim(cls, name, function (this: object, ...args: unknown[]) {
      return callStaticMacro(this, name, args);
    });
  }
  // Carbon Factory::__call forwards to the class; a real Factory method of the same name wins
  if (!(name in Factory.prototype)) {
    installShim(Factory.prototype, name, function (this: Factory, ...args: unknown[]) {
      return (this as unknown as { _call(n: string, a: unknown[]): unknown })._call(name, args);
    });
  }
}

macroHooks.installDateMacro = installDateMacro;

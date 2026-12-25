/**
 * Macro machinery shared by dates, intervals, periods and factories (Carbon Traits/Macro.php,
 * Traits/Mixin.php; ARCHITECTURE §7).
 *
 * - PHP resolves macros in __call/__callStatic. JS has no catch-all method hook, so registering a
 *   macro installs a *shim* (a real method of the same name) that resolves the macro at call time.
 *   `callMacro(name, ...args)` works without a shim and also reaches generic macros.
 * - A name that belongs to a built-in member is rejected with InvalidArgumentError: in Carbon such a
 *   macro can never run (real methods and every magic resolver come before callMacroMethod).
 * - Inside a macro `this` is the instance; for a static call it is the class (PHP binds static
 *   closures to the class scope). `Class.context()` / `Class.this()` mirror Carbon's helpers.
 */
import { InvalidArgumentError } from '../errors/index.js';

import type { MacroFunction } from '../context/settings.js';

export type { MacroFunction };

/**
 * Declare your date macros here to type them (declaration merging):
 *   declare module 'radiocarbon' { interface CarbonMacros { isPayday(): boolean } }
 */
// eslint-disable-next-line @typescript-eslint/no-empty-interface, @typescript-eslint/no-empty-object-type
export interface CarbonMacros {}
/** Same for CarbonInterval macros. */
// eslint-disable-next-line @typescript-eslint/no-empty-interface, @typescript-eslint/no-empty-object-type
export interface CarbonIntervalMacros {}
/** Same for CarbonPeriod macros. */
// eslint-disable-next-line @typescript-eslint/no-empty-interface, @typescript-eslint/no-empty-object-type
export interface CarbonPeriodMacros {}

/** Marks functions installed as macro shims (so re-registration is not a collision). */
export const MACRO_SHIM = Symbol.for('radiocarbon.macroShim');

const contextStack: unknown[] = [];

/** Late-bound hooks (break import cycles: factories cannot import the date classes). */
export const macroHooks: { installDateMacro: ((name: string) => void) | null } = { installDateMacro: null };

/** Carbon Mixin::bindMacroContext(). */
export function bindMacroContext<R>(context: unknown, fn: () => R): R {
  contextStack.push(context);
  try {
    return fn();
  } finally {
    contextStack.pop();
  }
}

/** Carbon Mixin::context(): the instance the running macro was called on, or null (static call). */
export function macroContext(): unknown {
  return contextStack.length ? (contextStack[contextStack.length - 1] ?? null) : null;
}

const isShim = (v: unknown) => typeof v === 'function' && (v as unknown as Record<symbol, unknown>)[MACRO_SHIM] === true;

/** Whether `name` is a member that is not a macro shim on any of the targets (prototype chains included). */
export function isBuiltinMember(name: string, targets: object[]): boolean {
  for (const target of targets) {
    if (!(name in target)) continue;
    let o: object | null = target;
    while (o) {
      const d = Object.getOwnPropertyDescriptor(o, name);
      if (d) {
        if ('value' in d && isShim(d.value)) break;
        return true;
      }
      o = Object.getPrototypeOf(o);
    }
  }
  return false;
}

export function assertMacroName(name: string, targets: object[], owner: string): void {
  if (typeof name !== 'string' || !/^[A-Za-z_$][\w$]*$/.test(name)) {
    throw new InvalidArgumentError(`Invalid macro name ${JSON.stringify(name)}: expected a JS identifier.`);
  }
  if (isBuiltinMember(name, targets)) {
    throw new InvalidArgumentError(`Cannot register macro '${name}': ${owner} already has a built-in member with this name, so the macro could never be called (in Carbon too).`);
  }
}

/** Installs a shim method (non-enumerable) unless one is already there. */
export function installShim(target: object, name: string, fn: (...args: unknown[]) => unknown): void {
  if (Object.prototype.hasOwnProperty.call(target, name) && isShim((target as Record<string, unknown>)[name])) return;
  Object.defineProperty(fn, MACRO_SHIM, { value: true });
  Object.defineProperty(fn, 'name', { value: name });
  Object.defineProperty(target, name, { value: fn, writable: true, configurable: true, enumerable: false });
}

/**
 * Carbon Mixin::loadMixinClass(): every method of the mixin is called (static ones on the class,
 * others on the object) and each callable it returns is registered as a macro of the same name.
 * PHP traits have no JS equivalent; a class (constructor) contributes its static methods.
 */
export function mixinMacros(mixin: object): Array<[string, MacroFunction]> {
  if (mixin === null || (typeof mixin !== 'object' && typeof mixin !== 'function')) {
    throw new InvalidArgumentError('mixin() expects an object or a class.');
  }
  const out: Array<[string, MacroFunction]> = [];
  const seen = new Set<string>();
  const skipStatic = new Set(['length', 'name', 'prototype', 'caller', 'arguments']);
  let o: object | null = mixin;
  while (o && o !== Object.prototype && o !== Function.prototype) {
    for (const key of Object.getOwnPropertyNames(o)) {
      if (seen.has(key) || key === 'constructor' || (typeof mixin === 'function' && skipStatic.has(key))) continue;
      seen.add(key);
      const d = Object.getOwnPropertyDescriptor(o, key);
      if (!d || typeof d.value !== 'function') continue;
      const macro = (d.value as () => unknown).call(mixin);
      if (typeof macro === 'function') out.push([key, macro as MacroFunction]);
    }
    o = Object.getPrototypeOf(o);
  }
  return out;
}

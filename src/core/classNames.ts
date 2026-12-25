/**
 * Pins the public class names. serialize() writes the class name and error messages quote it, so it
 * must survive application bundlers that rename identifiers when minifying (esbuild, terser, Vite).
 * A user's own subclass keeps its own name (class definitions define their own `name`).
 */
export function pinClassName(cls: object, name: string): void {
  Object.defineProperty(cls, 'name', { value: name, configurable: true });
}

import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', native: 'src/native.ts' }, // radiocarbon/testing: thin wrappers over index (tools/locales/build-locale-modules.mjs)
  format: ['esm', 'cjs'],
  dts: false, // declarations come from tsc (TypeScript 7 has no JS API for rollup-plugin-dts)
  sourcemap: true,
  clean: true,
  treeshake: true,
  target: 'es2022',
  shims: true, // import.meta.url in the CJS build (locale data loader)
  // class names are part of behaviour (serialize() "class", error messages, inspect): keep them
  keepNames: true,
});

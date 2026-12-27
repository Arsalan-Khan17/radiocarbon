import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', native: 'src/native.ts' }, // radiocarbon/testing: thin wrappers over index (tools/locales/build-locale-modules.mjs)
  format: ['esm', 'cjs'],
  dts: false, // declarations come from tsc (TypeScript 7 has no JS API for rollup-plugin-dts)
  sourcemap: false, // 4.3 MB of the 15.5 MB package up to 1.0.1; dist keeps its identifiers instead
  splitting: true, // index and native share one core chunk, in CommonJS too
  clean: true,
  treeshake: true,
  target: 'es2022',
  shims: true, // import.meta.url in the CJS build (locale data loader)
  // Identifiers stay readable in stack traces. Public class names are pinned in the source
  // (src/core/classNames.ts), so esbuild's keepNames and its per-function cost are not needed.
  esbuildOptions(options) {
    options.minifyWhitespace = true;
    options.minifySyntax = true;
    options.charset = 'utf8';
  },
});

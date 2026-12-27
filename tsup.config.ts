import { defineConfig, type Options } from 'tsup';

const shared: Options = {
  entry: { index: 'src/index.ts', native: 'src/native.ts' }, // radiocarbon/testing: thin wrappers over index (tools/locales/build-locale-modules.mjs)
  dts: false, // declarations come from tsc (TypeScript 7 has no JS API for rollup-plugin-dts)
  sourcemap: false, // 4.3 MB of the 15.5 MB package up to 1.0.1; dist keeps its identifiers instead
  splitting: true, // index and native share one core chunk, in CommonJS too
  clean: false, // `npm run build` empties dist first: the two builds below run at the same time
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
};

export default defineConfig([
  // On its own, without the chunk that index and native share: that chunk is most of the full library
  { ...shared, entry: { 'lite/index': 'src/lite/index.ts' }, splitting: false, shims: false, format: ['esm', 'cjs'] },
  { ...shared, format: ['esm'] },
  // temporal-polyfill is published as ES modules only. require() of an ES module fails on Node before
  // 22.12 and in Jest, so the CommonJS build contains it.
  { ...shared, format: ['cjs'], noExternal: [/^temporal-/] },
]);

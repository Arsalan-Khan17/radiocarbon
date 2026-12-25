# Bundle size

Measured by `tools/release/bundle-size.mjs` for radiocarbon 1.0.0-rc.1 (esbuild 0.28.2, `minify`, `platform: browser`, ESM). Regenerate after `npm run build`.

| What is imported | Minified | gzip -9 | brotli |
|---|---|---|---|
| `import { CarbonImmutable }` (main entry, polyfill included) | 382.6 KiB | 120.2 KiB | 100.1 KiB |
| same, `temporal-polyfill` external (native Temporal or shared polyfill) | 327.7 KiB | 101.3 KiB | 83.4 KiB |
| `radiocarbon/native` (no polyfill at all) | 327.6 KiB | 101.3 KiB | 83.4 KiB |
| one extra locale (`radiocarbon/locales/fr`) | 3.5 KiB | 1.1 KiB | 1.0 KiB |
| timezone dataset (`radiocarbon/data/tz`) | 305.3 KiB | 47.7 KiB | 35.8 KiB |

Notes:
- The main bundle always contains English and the 142 ported locale functions (see docs/LIMITATIONS.md). Other locales and the timezone dataset are separate, opt-in imports.
- Tree-shaking cannot drop unused Carbon methods: they are installed on the class prototypes as a side effect, as Carbon exposes them all on every instance.

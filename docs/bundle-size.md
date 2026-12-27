# Bundle size

Measured by `tools/release/bundle-size.mjs` for radiocarbon 1.1.0 (esbuild 0.28.2, `minify`, `platform: browser`, ESM). Regenerate after `npm run build`.

| What is imported | Minified | gzip -9 | brotli |
|---|---|---|---|
| `radiocarbon/lite` | 20.7 KiB | 8.7 KiB | 7.9 KiB |
| `radiocarbon/lite` with French | 24.5 KiB | 10.0 KiB | 9.1 KiB |
| `import { CarbonImmutable }` (main entry, polyfill included) | 335.6 KiB | 106.0 KiB | 88.9 KiB |
| same, `temporal-polyfill` external (native Temporal or shared polyfill) | 280.6 KiB | 87.3 KiB | 72.5 KiB |
| `radiocarbon/native` (no polyfill at all) | 280.5 KiB | 87.2 KiB | 72.3 KiB |
| one extra locale (`radiocarbon/locales/fr`) | 3.7 KiB | 1.5 KiB | 1.4 KiB |
| timezone dataset (`radiocarbon/data/tz`) | 305.9 KiB | 48.0 KiB | 35.9 KiB |

Notes:
- `radiocarbon/lite` covers what web pages use: see [LITE.md](LITE.md).
- The main bundle always contains English. Other locales, each with its own ported functions, and the timezone dataset are separate, opt-in imports.
- Tree-shaking cannot drop unused Carbon methods: they are installed on the class prototypes as a side effect, as Carbon exposes them all on every instance.

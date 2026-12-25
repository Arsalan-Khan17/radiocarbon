# Examples

Runnable examples. They import the package by name (`radiocarbon`), which Node resolves to this repository's build (package self-reference), so run `npm run build` first:

```sh
npm run build
npm run examples          # runs every example below and fails if one fails
node examples/basics.mjs  # or one at a time
```

| File | Shows |
|---|---|
| `basics.mjs` | creating, formatting, arithmetic, comparison, differences |
| `localization.mjs` | locales, `isoFormat`, `diffForHumans`, `calendar`, parsing localized dates |
| `intervals-periods.mjs` | `CarbonInterval`, `CarbonPeriod`, filters, iteration |
| `testing.mjs` | freezing "now" with `withTestNow`, `radiocarbon/testing`, factories |
| `macros-serialization.mjs` | macros, mixins, `serialize()` / `fromSerialized()`, JSON |
| `commonjs.cjs` | the same library from CommonJS (`require`) |
| `typescript/index.ts` | typed usage, including declaring macro types (`npm run examples` type-checks it) |

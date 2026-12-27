# Handoff log

The running record of the project, one entry per milestone, newest first. Anyone picking up the work (human or agent) should be able to continue from this file alone. Each entry states what was done, what was verified and how, what was **not** done, open decisions, and exact next steps.

Project: TypeScript port of Carbon 3.x (the PHP date library Laravel uses). Specification: [`plan.md`](plan.md).
Reference: nesbot/carbon **3.16.1** (pinned in `tools/carbon-reference/composer.lock`).

---

## Milestone status

| Milestone | Status | Date | Entry |
|---|---|---|---|
| M1 Research and specification | **Complete — approved 2026-12-25** | 2026-12-25 | [below](#m1--research-and-specification-2026-12-25) |
| M2 Core date engine | **Complete — approved 2026-12-25** | 2026-12-25 | [below](#m2--core-date-engine-2026-12-25) |
| M3 Advanced date functionality | **Complete — approved 2026-12-25** | 2026-12-25 | [below](#m3--advanced-date-functionality-2026-12-25) |
| M4 Localization | **Complete — approved 2026-12-25** | 2026-12-25 | [below](#m4--localization-2026-12-25) |
| M5 Advanced Carbon features | **Complete — approved 2026-12-25, released as v0.5.0** | 2026-12-25 | [below](#m5--advanced-carbon-features-2026-12-25) |
| M6 Compatibility and release | **Complete — approved 2026-12-25, released as v0.6.0** | 2026-12-25 | [below](#m6--compatibility-and-release-2026-12-25) |
| v1.0.0 Stable release | **Released 2026-12-26: tagged v1.0.0, published to npm; docs site at radiocarbon.js.org** | 2026-12-26 | [below](#v100--stable-release-2026-12-26) |
| v1.1.0 Smaller package, bundler fixes | **Released 2026-12-27 (UTC): tagged v1.1.0, published to npm** | 2026-12-28 | [below](#110-size-reduction-and-bundler-fixes-2026-12-28) |
| v1.2.0 `radiocarbon/lite` | **Released 2026-12-27 (UTC): tagged v1.2.0, published to npm** | 2026-12-28 | below |
| M7 Hardening and 1.0.0-rc.1 | **Complete — approved 2026-12-25; v1.0.0-rc.1 tagged and published to npm (2026-12-26)** | 2026-12-25 | [below](#m7--hardening-and-100-rc1-2026-12-25) |

---

## 1.2.0: radiocarbon/lite (2026-12-28)

### Goal

The full library puts about 100 KiB gzipped into a web bundle. Its methods sit on prototypes, so bundlers cannot drop them, and removing every optional part still left about 39 KiB. Lite is a separate small core on `Date` and `Intl`.

### What was built

- `src/lite/`: `zone.ts` (offsets, wall clock, differences), `locale.ts` (messages and plural rules from the shared locale store), `index.ts` (the classes), `methods.ts` (types of the generated methods).
- Its own tsup build, so it shares no chunk with the full library. New `./lite` export and `sideEffects` entries.
- Tests: `tests/compatibility/lite.test.ts` (PHP results), `tests/unit/lite.test.ts` (random comparison with the full library), `tests/browser/lite.browser.test.ts`, two more package checks, lite types in the package consumers, a 9 KiB limit in `npm run size`.
- `tests/compatibility/known.ts`: the documented differences, moved out of the runner so that both suites use them.

### Decisions

- Unsupported input throws. An argument that only the full library understands throws too; it is not ignored.
- Milliseconds only. Languages are never loaded automatically.
- `format('I')` and the zones CET, EET, MET and WET are refused, because Intl cannot give PHP's answer.

### Verification (measured on this machine)

- Size: 8.7 KiB gzipped, 10.0 KiB with French. The estimate given before the build was 6 to 8 KiB.
- PHP Carbon results: 22,053 cases run, 21,950 identical, 103 documented differences shared with the full library (102 from the platform's timezone database, 1 `toString()`).
- Against the full library: 15 groups of methods, 4,000 random samples each, no difference.
- 216/216 tests on both Temporal engines, 135/135 browser tests, 15/15 package checks. Vite and webpack pages built from the packed tarball give the full library's text in Chromium, Firefox and WebKit.
- Speed on 5,000 different dates: `isoFormat` 21 µs (full 11), `diffForHumans` 21 µs (full 31), `addMonth` 15 µs (full 6), `diffInMonths` 34 µs (full 51).

### Release

- Merged (4cf1cee) and tagged `v1.2.0`. CI publishing failed with the known npm 404, so the owner published by hand. The npm package's `dist` is identical to the tested build.
- The documentation site uses 1.2.0 and has the page "Lite or full".

## 1.1.0: size reduction and bundler fixes (2026-12-28)

Branch `reduce-size`, from `main` at 1.0.1. Pull request https://github.com/Arsalan-Khan17/radiocarbon/pull/1. The owner chose to skip the release candidate after trials in throwaway projects.

**Trials:** the same application ran on 1.0.1 and on this version in Node 24, Node 22.3, Deno, Jest, TypeScript, Vite, webpack and Next.js, the web ones in Chromium, Firefox and WebKit. They found four bugs in 1.0.1 (webpack build, Next.js server locales, extra files in Vite output, `require()` in Jest and Node 22.3); see the changelog.

| Measured | 1.0.1 | Now |
|---|---|---|
| npm download (packed) | 2.10 MB | 0.55 MB |
| Unpacked / files | 15.54 MB / 2,762 | 2.85 MB / 702 |
| App bundle, gzip, without / with polyfill | 101.3 / 120.2 KiB | 87.3 / 106.0 KiB |

- **Shared locale files:** 824 locales have 413 distinct sets of messages. Each set ships once and registers all its ids; `exports` in package.json maps the other 411 ids to it. `tools/locales/build-locale-index.mjs` writes those entries, and the build fails if they are stale.
- **Packed messages:** `tools/locales/pack.mjs` groups `months.0`, `months.1`… into arrays, and the registry unpacks them. A run whose integer keys would be reordered (ja `alt_numbers_pow`) stays flat; a unit test checks keys, values and order for every locale.
- **Plain scripts:** `dist/locales/<id>.js` and `dist/data/tz.js` are plain scripts that fill globalThis stores. They serve `import`, `require()` and the Node loader (`src/core/nodeRequire.ts`).
- **Locale functions** ship in the locale files; only English is in the main bundle.
- **`src/data/locale-index.json`** is generated by `tools/locales/build-locale-index.mjs` from the locale list and week data. A unit test fails if it is stale.
- **Build:** no source maps, a shared CommonJS chunk, whitespace minified with identifiers kept, `keepNames` replaced by pinned class names.
- **Tests:** the sources have no built locale files, so `tests/setup/data.ts` fills the stores. The real loader is tested on all 824 locales, in ESM and CommonJS, by `check:package`.

Verified: 181/181 tests on both engines, 126/126 browser tests, `check:package` 13/13, `arethetypeswrong` clean, examples pass, a Vite 8 build runs. 38,382 outputs over all 824 locales are identical between the 1.0.1 and new builds.

**Release:** merged and tagged `v1.1.0` (d470498). CI publishing failed with the known npm 404, so the owner published by hand; npm accepted it at 20:05 UTC and listed it at 20:09 UTC. Measured on the registry: `gitHead` is the tagged commit, `latest` → 1.1.0, `next` → 1.0.1, 702 files, 2,854,858 bytes unpacked. Installed from npm, every trial project gives the expected output, and the published `dist/` equals the local build.

**Next:** update the documentation site (it shows v1.0.0). Optional: `npm dist-tag add radiocarbon@1.1.0 next`.

Not done: the language-name list (about 8.6 KiB gzipped) stays in the main bundle, because moving it would break browser users of `Language`. A bundle of a few KB is not possible with this API: methods live on the prototypes and cannot be tree-shaken.

---

## v1.0.0 — Stable release (2026-12-26)

Branch `release-1.0.0`, from `main` plus the TypeScript fix.

### The fix

- **The bug:** in 1.0.0-rc.1 to rc.3, TypeScript users could not compile calls to the generated methods (`addMonthNoOverflow()`, `isMonday()`, `daysUntil()`…). `dist/generated/magic.d.ts` was published, but no other declaration file referenced it.
  - Reproduced against the published rc.3 with TypeScript 5.9 and 7.
  - It was found while building the documentation site, and fixed in commit 5d33565 (owner, in the site work).
- **The fix:** a bare `import '../generated/magic.js'` in `src/carbon/index.ts`. tsc keeps bare imports in declarations, unlike value imports.
- **The check:** `check:package` now calls one method of each generated family. Verified both ways: it fails on the old code (all three type checks) and passes on the fix. A packed 1.0.0 tarball also compiles the reproduction with TypeScript 5.9 and 7.

### Release changes

- Version 1.0.0.
- README: the status section describes a stable API under semantic versioning; install with `npm install radiocarbon`; the npm badge shows `latest`; GitHub tag examples use `v1.0.0`.
- CHANGELOG 1.0.0 section; LIMITATIONS version.

### Verification (measured)

- `tsc`, oxlint and the codegen check pass.
- 178/178 tests on the default engine and on `@js-temporal/polyfill`; 126/126 browser tests (Chromium, Firefox, WebKit).
- `check:package` passes 6/6; `arethetypeswrong` finds no problems; 7/7 examples run.

### Release steps

1. Merge into `main` and tag `v1.0.0` (on the owner's confirmation).
2. The owner publishes by hand from the tag, because CI publishing is blocked by npm/cli#9969: `npm ci && npm run build && npm publish`. Versions without `-` go to `latest`. Then approve the staged version on npmjs.com.
3. Optional: `npm dist-tag add radiocarbon@1.0.0 next`, so `next` does not keep pointing to rc.3.
4. Documentation site (`Arsalan-Khan17/radio-carbon`): update it to 1.0.0 and deploy it (see the site's own commit).

---

## M7 — Hardening and 1.0.0-rc.1 (2026-12-25)

Branch `m7-hardening` (from `main` at `v0.6.0`). Covers the three open items from the v0.6.0 review (untested members, browser and Safari testing, linting) and the release-candidate preparation the owner asked for. Work items 1 and 2 were done by two parallel subagents; I re-ran and checked their results before accepting them.

### What was built

| Area | Files |
|---|---|
| Tests for the 80 untested members | `tests/unit/untested-members.test.ts` (33 tests), expected values measured with `tools/research/probe-untested.php` → `probe-untested.out.json` |
| Browser tests | `vitest.browser.config.ts` (Playwright: Chromium, Firefox, WebKit), `tests/browser/*` (native and polyfill suites, engine probe), CI job `browser` |
| Linting | `oxlint` 1.99.0, `.oxlintrc.json`, `npm run lint` (also in `npm run check` and CI); decision D-25 |
| Release | `version` 1.0.0-rc.1, description and keywords, `publishConfig.access`, `.github/workflows/release.yml` (tag-triggered, npm trusted publishing, prereleases to `next`) |
| README | Rewritten for npm, using `Carbon`: credits to Carbon (Brian Nesbitt, kylekatarnls), Laravel's use of it, absolute links; every output is checked by `tests/unit/readme-examples.test.ts` (20 tests) |

### Verification (measured on this machine)

- **Type check:** `tsc` passes.
- **Lint:** `oxlint` reports 0 warnings.
- **Generated code:** codegen check up to date.
- **Unit and fixture tests:** 14 files / 178 tests passing on the default engine and on `@js-temporal/polyfill`.
- **Browsers:** 9 files / 126 tests passing in Chromium 161, Firefox 162 and WebKit 27.2. All three have a native Temporal that passes the probe (`engineName()` = `native`).
- **Fixtures:** 50,636 cases; **50,494 identical**. The classifier accounts for all 142 differences.
- **Coverage:** 2,854 members. 2,713 (95.1%) are PHP-checked, 141 are checked by unit tests only, and **0 are untested** (`tools/release/coverage.mjs`).
- **Package check:** ESM, CJS, bundle, and TypeScript 5/7 consumers pass; `arethetypeswrong` finds no problems; the examples run.

### Bugs found and fixed

- **Translator** (found by the coverage work):
  - `setFallbackLocales()` loaded the fallback's messages into the translator; Symfony does not.
  - `getFromCatalogue()` rejected a `MessageCatalogue`.
  - 18 statics lacked type declarations.
- **Parser** (found by the linter):
  - timelib's `timetiny24` (`'t' hour24`) was defined but never registered, so `"t10"` and `"2026-06-15T10"` threw. They are now parsed as in PHP.
  - The shared `time24` action now reads minutes only after `:` or `.`, as timelib does.
  - `dateshortwithtime(short|long)` read seconds after `.` and ignored a trailing zone. timelib reads seconds only after `:` and parses the rest as a zone, so `"Sept 22 04.08.37"` fails in PHP. Zone errors inside a token are now reported at the token's start.
  - 16 new corpus cases cover these.
- **Types:** error classes were values only, so `catch (e) { e as InvalidFormatError }` did not type-check. Type aliases were added.
- **README examples** (found by `tsc` on the README test):
  - `nthOfMonth()` returns `false` when there is no such day; the examples now show both cases.
  - The `catch` example narrows with `instanceof` before reading `code`.

### Documented differences added

- §5 row 32 / D-24 #15: `CarbonImmutable::setLocalTranslator()` changes the receiver in PHP. It returns a copy here.
- §5 row 33 / D-24 #16: `FactoryImmutable::setClassName(Carbon::class)->now()` throws a `TypeError` in PHP. It returns a `Carbon` here.

Both were measured by me in PHP 8.5.13 and in the TS build.

### Not done

- Nothing is merged to `main`, tagged or published.
- The polyfills are still not run against test262.
- Browser versions other than the three measured above are untested.

### After release (2026-12-26)

- **npm:** the owner published `1.0.0-rc.1` by hand. npm's staged publishing first showed a placeholder version, `0.0.0-stage`; after approval, `1.0.0-rc.1` was live. Measured with `npm view`: dist-tags `latest` and `next` both point to `1.0.0-rc.1`, because npm sets `latest` on the first real version. 2,762 files, 15.5 MB unpacked. A clean `npm install radiocarbon@1.0.0-rc.1` works.
- **Trusted publisher:** configured (`npm trust list radiocarbon`: github, `arsalan-khan17/radiocarbon`, `release.yml`, permissions publish / stage publish / manageDistTags). Future versions are published by pushing a tag.
- **README:** badges added (npm@next, CI, port of PHP Carbon 3.16.1, Node, license). The Credits section now covers Carbon's authors, its documentation and its funding links, taken from Carbon's composer.json. The GitHub installation guide covers tags, commits and `package.json`; installs from `#v1.0.0-rc.1` and `#main` were tested (about 33 s each, built by `prepare`). npmjs.com shows the README of the published version, so these changes appear there with the next publish.
- **GitHub Release:** a pre-release page for `v1.0.0-rc.1`, with the changelog notes.
- **1.0.0-rc.2** (documentation only, so npm shows the new README):
  - Tagged `v1.0.0-rc.2`. CI publishing failed, so the owner published it by hand and approved it on npmjs.com, at 09:00 UTC.
  - Measured on the registry: `gitHead` is 345c27a, the tagged commit; 2,762 files; `next` → 1.0.0-rc.2; no provenance, because it was published by hand.
  - npmjs.com shows the README of the version tagged `latest`. The owner moved `latest` to rc.2 at 09:04 UTC; measured on the registry: `latest` and `next` both → 1.0.0-rc.2.
- **1.0.0-rc.3** (documentation only): the Brian Nesbitt credit links to github.com/briannesbitt instead of markido.com, which is now an unrelated product site. Published by hand at 09:15 UTC; CI publishing failed as before (run 51925935696). Measured: `gitHead` 7c518d4 = the `v1.0.0-rc.3` tag; `latest` and `next` → 1.0.0-rc.3; a plain `npm install radiocarbon` installs it.
- **1.0.0** published by hand on 2026-12-26 (built from `v1.0.0`, f0fd5a8); `latest` and `next` → 1.0.0.
- **Documentation site** (`Arsalan-Khan17/radio-carbon`): deployed to GitHub Pages by its own workflow (build, test, deploy); custom domain set in the Pages settings. The js.org pull request https://github.com/js-org/js.org/pull/13265 was merged on 2026-12-26; https://radiocarbon.js.org serves the site over HTTPS through js.org's Cloudflare (measured: HTTP 200, HTTP and github.io redirect to it). GitHub's "Enforce HTTPS" cannot be switched on ("The certificate does not exist yet"), which does not affect visitors. The README links the site; `homepage` in package.json points to it from the next published version.
- **CI publishing is blocked by an npm registry bug.** The token exchange is refused with `404 OIDC token exchange error - package not found`. This was measured with the diagnostic step in `release.yml` (manual run 51924155617). The claims GitHub sends are exactly right (repository `Arsalan-Khan17/radiocarbon`, workflow `release.yml`, no environment).
  - The repository was created on 2026-12-25 and uses GitHub's immutable OIDC subject format (`use_immutable_subject: true`, from the GitHub API). This matches the open npm issue https://github.com/npm/cli/issues/9969: repositories created after 2026-07-15 are refused, and the format cannot be switched off.
  - Two workflow fixes were made on the way, both needed regardless: `registry-url` is set as in npm's own example, and publish runs with verbose logging.
  - Until npm fixes the bug, publish by hand from a tag checkout (`npm ci && npm run build && npm publish --tag next`, then approve the staged version). Tag pushes will fail at the publish step. To check whether it is fixed: Actions → release → Run workflow; the diagnostic step prints `HTTP 201` when the exchange works.

### Next steps (owner)

1. ~~Review, then merge `m7-hardening` to `main` and tag `v1.0.0-rc.1`.~~ Done 2026-12-25. CI on `main` and on the tag passed. The release workflow (run 51819604466) passed every step up to `npm publish`, which failed with `ENEEDAUTH`. That is expected: no trusted publisher can be configured until the package exists (step 2). Do not re-run it: rc.1 is published by hand in step 2, and from the next version on, a tag push publishes through the workflow.
2. **First publish (by hand).** npm can only configure a trusted publisher for a package that already exists, so the first version cannot come from CI. From a clean checkout of the tag:
   `npm ci && npm run build && npm login && npm publish --tag next --access public`
   This version will have no provenance attestation.
3. **Connect the workflow.** On npmjs.com, open package settings → Trusted publisher → GitHub Actions, and enter owner `Arsalan-Khan17`, repository `radiocarbon`, workflow `release.yml`. From then on, pushing a `v*` tag publishes from CI with provenance, and no token is stored anywhere.
4. Collect feedback on rc.1, then release `1.0.0` (same workflow; versions without a `-` go to `latest`).

---

## M6 — Compatibility and release (2026-12-25)

Branch `m6-release` (from `main` at `v0.5.0`), pushed; CI run 51812368058 green (8 jobs).

### Requests handled first

- `m2-core-engine` merged into `main` (fast-forward).
- MIT `LICENSE` and `THIRD-PARTY-NOTICES.md` added. The notices cover the Carbon and Symfony MIT texts for redistributed data, and state that IANA tz data is public domain. The copyright holder is the git identity configured in this repository.
- Limitations consolidated in `docs/LIMITATIONS.md`.
- Release **v0.5.0** tagged on `main`. Installing from `github:Arsalan-Khan17/radiocarbon#v0.5.0` was tested in a clean project.

### What was built

| Area | Files |
|---|---|
| Parser differential corpus | `parse-corpus` (1,223), `parse-random` (3,000) in `tools/fixtures/build-cases.mjs`; `tools/research/probe-date-parse.php` |
| Every-member fixtures | `members` (generated from the inventory), `members-extra`; `tools/fixtures/prune-members.mjs` |
| Documented divergences by rule | `tools/fixtures/classify-divergences.mjs`; stable input-hash keys in `runner.test.ts` |
| Release checks | `tools/release/{check-package,bundle-size,bench,run-examples,coverage}.mjs`, `typedoc.json`, CI jobs `package` and `api-docs` |
| Docs and examples | `examples/`, `docs/{coverage,bundle-size,benchmarks}.md`, README development section, `CHANGELOG.md` |
| Packaging | `.d.cts` generation, nested export conditions, `typesVersions`, `keepNames`, pinned class names (`src/core/classNames.ts`), `engines` ≥ 22 |

### Verification (measured on this machine and in CI)

- **Fixtures:** 50,620 cases in 17 areas; **50,478 identical**. 142 documented differences are explained by explicit rules; the classifier fails on any unexplained mismatch.
- **Coverage:** 95.1% of 2,854 public API members are called by a PHP-checked case. 2.1% are covered by unit tests only. 80 members (2.8%) have no test, mostly ones taking callbacks or translator objects (listed in `docs/coverage.md`).
- **Unit tests:** 137, on both engines. CI matrix: Node 22/24/26 × 2 engines.
- **`arethetypeswrong`:** no problems in any resolution mode.
- **Package check:** ESM, CJS, a minified application bundle, and TypeScript 5 and 7 consumers, all passing; the examples run.
- **Bundle (main entry):** 100.9 KiB gzipped without the polyfill, 119.6 KiB with it, 1.1 KiB per extra locale, 47.7 KiB for the timezone data.
- **Benchmarks:** recorded in `docs/benchmarks.md` (i9-11900H, Node 24.21). The default engine is 10–50× faster than `@js-temporal/polyfill`.
- **Bugs found and fixed:**
  - **Parser:** 12 differences, found by the corpus and fixed against timelib's `parse_date.re` / `tm2unixtime.c`.
  - **Members:** 9 found by the every-member area:
    - `add('day')`;
    - the `dayOfWeek(value)` setter;
    - `getPaddedUnit` constants;
    - the `xOfY` getters;
    - `canBeCreatedFromFormat` with objects;
    - `Factory.make` timezone;
    - lazy `Factory.getTranslator`;
    - timezone defaults ignored the test clock;
    - the PHP-native interval error.
  - **Packaging:** 3, caught by the release checks:
    - CJS types missing the augmented methods;
    - `testing.cjs` with its own factory;
    - class names renamed by the bundler.
- **Harness fix:** documented divergences were keyed by sequential case IDs, which shift when cases are added, so a stale ID could hide a real mismatch. They're now keyed by a stable hash of each case's input and produced by rules.

### Deviations decided in M6 (D-24 #12–#14)

- `toDuration()` converts date units to `Temporal.Duration`; PHP throws.
- `Translator::getMessages()` returns flattened dot keys.
- `CarbonPeriodImmutable::resetDateInterval()` really resets the interval; Carbon's immutable class keeps the old one.

### Not done / limitations

- **npm:** the package is not published. Publishing (and whether to call it 1.0) is the owner's decision.
- **Tooling:** ESLint is not set up. Safari native Temporal and test262 runs are unverified.
- **Untested members:** the 80 listed in `docs/coverage.md`.
- The rest of `docs/LIMITATIONS.md` still applies.

### Next (after review)

Owner decisions: merge `m6-release` into `main`, tag a release (suggested `v0.6.0`, or `v1.0.0-rc.1`), and publish to npm. Then update the README's install section.

---

## M5 — Advanced Carbon features (2026-12-25)

Branch: `m2-core-engine`, pushed to `origin` (https://github.com/Arsalan-Khan17/radiocarbon). `main` still holds M1 only. Commits: `f20e2c5` (macros, serialization, README), `36b3389` (README note), `4dded22` (timezone datasets), and the final M5 commit.

### Requests handled in this session

- The local repository already existed (created in M1). The remote `origin` was added, and `main` and `m2-core-engine` were pushed after a secret scan of the tracked files (none found).
- `README.md` was rewritten as an installation and usage guide. Every example is executed and type-checked by `tests/unit/readme-examples.test.ts`, and the outputs were cross-checked against PHP when written. Installing from GitHub (`npm install github:Arsalan-Khan17/radiocarbon#m2-core-engine`) was tested in a clean project. The npm section is ready for when the package is published.

### What was built

| Area | Files | Notes |
|---|---|---|
| Macros (WP15) | `src/macros/core.ts`, `src/carbon/methods/macros.ts`, statics, interval/period sections | shims on registration, resolved at call time (local → factory → generic); measured on PHP (`tools/research/probe-macros.php`) |
| Serialization (WP16) | `src/serialization/index.ts` | JSON envelope with `epochNs`; reads PHP `serialize()` of Carbon objects |
| Test clocks (WP17) | `src/factory/Factory.ts`, `src/testing.ts`, `src/context/clock.ts` | AsyncLocalStorage scopes, `setTestNowAndTimezone`, `handleTestNowClosure`, `radiocarbon/testing` |
| Timezone datasets (WP18) | `tools/data/extract-tz.php`, `tools/data/build-tz.mjs`, `src/data/tz.json`, `src/timezone/tzdata.ts`, `CarbonTimeZone.ts`, `src/format/php.ts` | `T`/`I` from PHP data; list, location and region methods; `radiocarbon/data/tz` |
| Remaining members | `src/carbon/methods/helpers.ts`, `CarbonImmutable.ts`, `Translator.ts` | carbonize, cast, getPaddedUnit, time bounds, getClock, week statics, translator directories, debugInfo |
| Packaging | `package.json` (exports `./testing`, `./data/tz`; `prepare`; repository), `tsconfig.build.json` (`types: []`), `tools/locales/build-locale-modules.mjs` | `.d.ts` no longer needs `@types/node`; the testing wrappers load the main entry |

### Verification (measured on this machine)

- **Fixtures:** 43,760 cases, **43,646 identical**. 114 documented differences: 2 PHP `TypeError` artefacts and 112 timezone-database cases. The database cases break down as:
  - 98 pre-1970 history of linked zones;
  - 4 rule changes newer than Node's tzdata 2026c;
  - 10 for the `Factory` pseudo-zone.

  Every case has its own entry with a reason in `tests/compatibility/known-divergences.json`.
- **Unit tests:** 133 pass. New files: `macros`, `serialization`, `helpers-clock`, `clock-async`, `readme-examples`.
- Same results with `RADIOCARBON_ENGINE=js-temporal`. `npm run check` passes.
- **Clean-project install of the packed tarball:** ESM, CJS, `radiocarbon/testing` sharing the main entry's clock in both formats, `radiocarbon/data/tz`, and TypeScript consumer types (macro augmentation, `Carbon.FRIDAY`) without `@types/node`.
- **Inventory check:** 2,949 of 2,951 members present. The 2 remaining are `cleanupDumpProperties`, replaced by `debugInfo()` and the inspect hook.
- **Bugs found and fixed:**
  - `isStartOfTime()`/`isEndOfTime()` returned a hardcoded `false` (a spec rule 2 violation left from M2).
  - `timestamp()` with no argument crashed.
  - `age()` and `weekNumberInMonth()` were missing.
  - Carbon constants were untyped.
  - `.d.ts` files leaked Node types.
  - `getTransitions()` returned empty abbreviations.
  - `GMT+0` was treated as an identifier.
  - A CJS testing entry would have had its own factory.
- **Sizes:**
  - `src/data/tz.json` 314,373 B (48 KB gzipped);
  - packed tarball 2.0 MB (15.2 MB unpacked).

### Deviations decided in M5 (TECHNICAL-DECISIONS D-24 #8–#11)

- `fromSerialized()` restores the exact instant; PHP is one hour off for ambiguous wall times.
- `startOfTime()`/`endOfTime()` use Temporal's limits.
- `this` in a static macro call is the class.
- Macros named like built-ins are rejected (as planned in ARCHITECTURE §7).

### Not done / limitations

- **Generic macros:** they cannot run for arbitrary method names without a shim (`d.anything()`), because JS has no catch-all method hook. They run through `callMacro()` and for registered names.
- **AsyncLocalStorage:** browsers have none, so concurrent async `withTestNow()` scopes there still share one clock (D-15 documents per-test factories for that case).
- **Timezone offsets:** they come from the Temporal engine. When its tz database differs from PHP's, offsets differ; on Node 24 this affects 112 cases.
- **`main` branch:** it still holds M1. Merging `m2-core-engine` into `main` is an owner decision. Until then the README's GitHub install line names the branch.
- **License:** there is no `LICENSE` file, although `package.json` says MIT. Adding one is left to the owner.

### Next (after review)

M6: compatibility suite expansion (edge cases per inventory family, coverage report), benchmarks, API reference and guides, examples, `d.ts` validation (`attw`/`tsd`), CI, bundle-size report, npm release preparation.

---

## M4 — Localization (2026-12-25)

Branch: `m2-core-engine` (M2–M4; `main` holds M1).

### Goal

Spec §25 Milestone 4: translator, Carbon's locale files, `isoFormat`, `translatedFormat`, `calendar`, `diffForHumans`/`forHumans`, localized names and locale-aware parsing.

### What was built

| Area | Files | Notes |
|---|---|---|
| Locale conversion | `tools/locales/convert.php` → `src/locales/data/*.json` (824), `src/locales/index.json`, `tools/locales/closures.json` | flat ArrayLoader keys; closures as `$fn` references; `INF` tagged; fails on encoding errors |
| Closure ports | `src/locales/functions/*.ts` (73 modules, 142 closures), `tools/locales/build-fn-index.mjs` | ported by four parallel agents and one by hand; **all 142 re-verified by me** with the unfiltered parity test |
| Translator | `src/i18n/Translator.ts`, `registry.ts`, `pcre.ts`, `Language.ts`, `sharedStatics.ts` | Symfony selection + plural table, Carbon setLocale semantics, fallbacks, catalogues, global params; Node JSON loader, `globalThis` registry, `setLocaleLoader` |
| Date localization | `src/carbon/methods/localization.ts`, `src/carbon/localeStatics.ts`, `src/carbon/statics.ts` | isoFormat, translatedFormat, calendar, names, eras, diffForHumans family, translateTimeString, locale-aware creators |
| Interval / period | `src/interval/humans.ts`, `src/period/humans.ts` | forHumans, localized toString, locale members and statics |
| Enums, factory | `src/enums/helpers.ts`, `src/factory/Factory.ts`, `src/errors/index.ts` | locale-aware `fromName`/`locale`/`singular`/`plural`; Factory localization and pass-through statics; `ValueError` |
| Packaging | `tools/locales/build-locale-modules.mjs`, `package.json` (`./locales/*` export), `tsup.config.ts` (`shims`) | `dist/locales/<id>.{js,cjs}` + `data/<id>.json` |
| Matrix | `tools/locales/build-matrix.mjs` → `docs/locales.md` | measured data only |

### Verification (measured on this machine)

- **Fixtures:** 37,450 PHP-generated cases; **37,446 identical**. The 4 differences are the documented M3 divergences. New areas: `locale` 29,840/29,840 (every locale: L-macros, name/ordinal/meridiem/era tokens, translatedFormat, diffForHumans, calendar, forHumans, localeHas*, and translateTimeString/parseFromLocale/fromName where names are plain strings; 30 core locales in depth) and `locale-members` 122/122.
- **Closure parity:** 142/142 closures, 47,504 inputs identical (`tests/unit/locale-closures.test.ts`, run unfiltered).
- **Unit tests:** 82 pass (new `tests/unit/i18n.test.ts`: selection, plural table, strtr, normalisation, global params, catalogues, registry/loader, Language, locale() mutability, PCRE conversion).
- Same results with `RADIOCARBON_ENGINE=js-temporal` (slower: heavy tests now carry 300 s timeouts).
- `npm run check` passes: tsc clean, codegen fresh (`*DiffForHumans` installed). `npm run build` works. Dist smoke tests pass for ESM, CJS, a locale module loaded before the library, and a runtime without `node:fs`.
- Inventory check (non-omitted members present at runtime): Translator 16/16, Language 20/20, enums complete, CarbonInterval 241/242, CarbonPeriod 246/247, Factory 91/97, Carbon 947/958, CarbonImmutable 947/960.
- **Bugs found by the fixtures and fixed:**
  - empty `th.json` (INF in eras);
  - `preg_quote` port escaped `-` (invalid in JS `u` mode), hidden by a silent `catch`, which was removed;
  - PCRE literal braces in `br`/`el`;
  - `createFromFormat` skipped Carbon's first unmocked parse attempt (wrong behaviour with `z` before `Y` under test-now);
  - `Translator.get()` skipped `setLocale` normalisation, so `locale('FR-ca')` was untranslated;
  - the diff interval did not inherit the date's translator;
  - the `meridiem` getter returned uppercase.
- **Sizes (measured):**
  - main chunk 496,094 B (119,773 B gzip), with `temporal-polyfill` external;
  - `src/locales/data` 3.7 MB;
  - `dist/locales` 12 MB (each locale as JSON, ESM and CJS).

### Deviations decided during M4

- D-24 #7: `locale()` returns a copy on the immutable classes. PHP mutates the receiver (measured).
- PHP's native `ValueError` (enum `from`) becomes `ValueError extends InvalidArgumentError`.
- `dayName`, `monthName` and the other names are methods (D-04). The fixtures read them through `get()` on both sides.

### Not done / limitations

- Locale loading is synchronous only. There is no async `import()` loader, because Carbon's `locale()` is synchronous.
- In CommonJS, `index.cjs` and `native.cjs` are separate bundles. Locale data is shared through `globalThis`, but other module state is not.
- Fallback computation strips the last subtag instead of calling ICU `locale_parse`. This matches for underscore tags. `@`-variant tags were not exercised beyond the shipped files.
- Main-bundle size has not been optimised. All 142 closure functions and `en` are always included.
- Still missing from the inventory, outside M4: macros/`mixin` (WP15), `getClock`, `carbonize`, `cast`, `getPaddedUnit`, `getTimeFormatByPrecision`, `getWeekStartsAt`/`getWeekEndsAt`, `startOfTime`/`endOfTime`, `setTestNowAndTimezone`, `handleTestNowClosure`, and CarbonTimeZone abbreviation/location methods (WP18). These were not flagged in the M2 entry; the inventory check added in M4 found them.

### How to verify

```
npm run check                                   # tsc + codegen + all tests
RADIOCARBON_ENGINE=js-temporal npx vitest run   # second engine
npm run fixtures:cases && npm run fixtures      # regenerate inputs / PHP expectations (needs PHP + composer deps)
php tools/locales/convert.php && php tools/locales/eval-closures.php   # regenerate locale data / closure expectations
npx vitest run tests/compatibility/runner.test.ts && node tools/locales/build-matrix.mjs
npm run build
```

### Next (after review)

M5: macros and mixins (WP15), remaining statics listed above, `getClock`, serialization (D-14), and the timezone abbreviation dataset (WP18) if scheduled there.

---

## M3 — Advanced date functionality (2026-12-25)

Branch: `m2-core-engine` (M2 and M3 both on this branch; `main` holds M1).

### Goal

Spec §25 Milestone 3: differences, relative dates, calendar helpers, intervals, periods, week calculations, business days.

### What was built

| Area | Files | Notes |
|---|---|---|
| timelib `diff` port | `src/core/timelibDiff.ts` | y/m/d/h/i/s/µs/invert/days, same-zone and cross-zone paths, DST corrections; borrowing direction calibrated against PHP (measured-behaviours §1b) |
| CarbonInterval | `src/interval/CarbonInterval.ts` | mutable like Carbon; DateInterval fields (`inverted`, `daysTotal` naming, D-04 note); cascade/total with configurable factors; stepped intervals (`monthNoOverflow` …) |
| CarbonPeriod / CarbonPeriodImmutable | `src/period/CarbonPeriod.ts` | Carbon's argument-sorting constructor, filter pipeline with `END_ITERATION`/attempt limits, lazy iterator (snapshot per `for…of`), `maxIterations` guard (D-16) |
| Date integration | `src/carbon/methods/{intervals,periods}.ts` | `diff*`, `toPeriod`, `range`, `*Until` (now generated + typed), filtered diffs, `add(interval, n)` through `convertDate` |
| Enum helpers | `src/enums/helpers.ts` | locale-free forms |

### Verification (measured on this machine)

- **Fixtures:** 7,488 PHP-generated cases (`interval` 890 and `period` 626 added). **7,484 identical**, 4 documented (`tests/compatibility/known-divergences.json`). Previous areas stay at 100% except the known `T` abbreviation cases.
- Same results with `@js-temporal/polyfill` (`RADIOCARBON_ENGINE=js-temporal`).
- 65 unit tests: added iteration (spread, nested iteration, endless/lazy, `maxIterations`, `END_ITERATION`), mutability of periods, `from`/`to`, interval mutability, Temporal.Duration round-trip, mixed-sign refusal, `%a`, stepped intervals, enum helpers.
- `tsc` clean, codegen fresh (UNMAPPED = 0; `*Until` installed), build produces ESM/CJS/`.d.ts` and the dist smoke test passes.
- Bugs found through fixtures: wrong receiver class in early fixture inputs, `make()` regex divergences (`-P…`, `µs`), and the spring-forward transition lookup (Sydney).

### Not done / limitations

- `forHumans()`, `diffForHumans()` family, localized `CarbonPeriod::toString()`, locale-aware enum helpers: Milestone 4. Until then `CarbonInterval.toString()` returns the ISO spec and `CarbonPeriod.toString()` the ISO 8601 form. Both are documented, neither is a placeholder.
- Interval/period macros use a module-level registry, as in Carbon (static `$macros`), not the factory scope. To be revisited in WP15.
- `CarbonInterval.setCascadeFactors()` is module-global (Carbon: static). Scoping is planned for WP8b.
- Fixture coverage for periods uses the default `en` locale and UTC/New York only.

### Next (after review)

M4: translator (Symfony message selection), locale data conversion (824 files, 76 closures), `isoFormat`, `translatedFormat`, `calendar()`, `diffForHumans`/`forHumans`, localized names and parsing.

---

## M2 — Core date engine (2026-12-25)

Branch: `m2-core-engine` (not merged; `main` holds M1).

### Goal

Spec §25 Milestone 2: Carbon, CarbonImmutable, parsing, creation, arithmetic, comparisons, boundaries, formatting, timezone basics.

### What was built

| Area | Files | Notes |
|---|---|---|
| Engine adapter + capability probe (WP1) | `src/engine/` | native if conformant, else `temporal-polyfill/implementation`; `configureEngine()` injection; `radiocarbon/native` entry |
| Errors (WP2) | `src/errors/index.ts` | all 31 Carbon exceptions → `…Error` with stable `code` + `carbonExceptionName`, plus 3 TS-only |
| Enums (WP2) | `src/enums/index.ts` | WeekDay, Month, Unit, OverflowMode |
| Units, settings, factories, clock (WP3) | `src/core/units/`, `src/context/`, `src/factory/Factory.ts` | factory-scoped settings; static methods use the active factory; scoped `withTestNow` (sync + async) |
| CarbonTimeZone (WP4) | `src/timezone/CarbonTimeZone.ts`, `src/data/tz-abbr.json` | PHP types 1/2/3 reproduced (`UTC` vs `utc`, preserved casing); abbreviation table generated from PHP |
| Core ops (WP5) | `src/core/{calendar,wall,intervalFields}.ts`, `src/carbon/methods/{arithmetic,comparison,difference,calendar,rounding,units,options}.ts` | line-by-line ports of Carbon traits; timelib `add_wall`/`sub_wall` semantics |
| PHP formatting (WP6) | `src/format/php.ts`, `src/carbon/methods/format.ts` | all `date()` tokens; `T`/`I` for identifier zones approximated until WP18 |
| Parsing (WP7a/7b) | `src/parsing/timelib/{scanner,apply}.ts`, `src/parsing/{fromFormat,hasFormat,construct}.ts` | timelib grammar port (longest-match rules), `createFromFormat` + `getLastErrors`, Carbon test-now mock semantics |
| Class shell + codegen (WP8) | `src/carbon/{CarbonBase,statics,Carbon,CarbonImmutable}.ts`, `tools/codegen/generate.mjs`, `src/generated/magic.ts` | 595/595 `@method` entries accounted for (546 generated, 49 hand-written); `--check` mode for CI |
| Data extracted from Carbon | `src/data/locale-week.json` | `first_day_of_week` / `day_of_first_week_of_year` for 824 locales |
| Tooling (WP0) | `package.json`, `tsconfig*.json`, `vitest.config.ts`, `tsup.config.ts`, `.github/workflows/ci.yml` | Node 22/24/26 × engine matrix (not yet run on GitHub: no remote) |

### Verification (measured on this machine)

- **PHP compatibility fixtures:** 5,972 cases generated by PHP Carbon 3.16.1 (`tools/fixtures/build-cases.mjs` inputs → `tools/fixtures/generate.php`). **5,970 identical**, 2 documented known divergences (`T` = `PKT`, WP18). By area: arithmetic 2578/2578, boundaries 876/876, comparison 602/602, creation 133/133, difference 752/752, format 214/216, getters 600/600, parse 215/215.
- **Engines:** same results on `temporal-polyfill` 1.0.9 (default), `@js-temporal/polyfill` 0.5.1 (`RADIOCARBON_ENGINE=js-temporal`), and under `--harmony-temporal` (probe rejects Node 24's incomplete native and falls back).
- **Unit tests:** 40 (mutability, copies, D-04 methods, codegen coverage gate, factories, scoped and async clocks, timezones, typed errors, enums, JS interop, ns extension).
- `tsc --noEmit` clean (strict, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`); `npm run build` produces ESM + CJS + `.d.ts`; both outputs smoke-tested.
- Bugs found and fixed through fixtures: timelib action cursor not bounded to its token (`2026-13-45`), first-match vs longest-match alternation (`Asia/Karachi`), unregistered `front of` rule, microsecond hole-filling rule, Carbon's createFromFormat mock semantics, `p` token rule, LMT offset truncation, `valueOf` rounding, literal `addUTC` µs path.

### Not done / limitations (plainly)

- **Locale-dependent features** are not implemented: `isoFormat`, `translatedFormat`, `calendar()`, `diffForHumans` family, localized names, `createFromIsoFormat`, `createFromLocale*`, `parseFromLocale`, `toJsDateString`. Planned for M4. The week start already uses Carbon's per-locale data.
- **Intervals and periods** (`diff()`, CarbonInterval, CarbonPeriod, `*Until`, `toPeriod`, `range`, filtered diffs) are planned for M3.
- **Macros:** registration works on factories, but `d.myMacro()` prototype shims are M5.
- **Timezone abbreviations** for identifier zones (`T`, `I`), `getAbbr`, `listAbbreviations` and `getLocation` need the WP18 dataset. `toRegionName()` for offset zones throws `UnsupportedOperationError`.
- **Parser corpus:** 215 parse plus modify/change cases pass, but the corpus is not yet exhaustive for the php.net grammar, so the parser stays **Partial**.
- **Coverage gaps:** the fixtures exercise the default `en` locale and five zones only. tzdb versions differ (PHP 2026.6, Node ICU 2026c), yet no fixture has diverged so far.
- **Not run yet:** CI (no git remote), ESLint and fast-check (planned).
- **Bundle size:** unminified CJS bundle 234,368 B (55,448 B gzip-9), excluding `temporal-polyfill`. No minified measurement yet (M6).

### Deviations from Carbon decided during M2

TECHNICAL-DECISIONS D-24: `year()` without an argument reads; broken documented getters are implemented; immutable `settings()` returns a copy; `toString()` naming.

### Next (after review)

M3: CarbonInterval (`diff()` timelib port), CarbonPeriod, filtered diffs, `*Until`, `toPeriod`; extend parse corpus (WP7b).

### How to verify

```sh
npm install
npm run check            # typecheck + codegen freshness + all tests (fixtures included)
RADIOCARBON_ENGINE=js-temporal npx vitest run
npm run build
# regenerate fixtures from PHP (optional): cd tools/carbon-reference && composer install && cd ../.. && npm run fixtures:cases && npm run fixtures
```

---

## M1 review outcome (2026-12-25)

Owner decisions:
- Package name **`radiocarbon`**; imports use Carbon names (`import { Carbon } from 'radiocarbon'`).
- **Drop all deprecated Carbon members.** Implemented as D-23: 14 date members, 9 CarbonInterval statics, 9 CarbonPeriod statics, 7 CarbonPeriod public properties, Factory `setMidDayAt`, and the `diffInReal*`/`floatDiffIn*` aliases. The inventory marks them Omitted, with replacements.
- All other open questions were delegated to the implementer ("do whatever you feel like"). Outcomes are in the TECHNICAL-DECISIONS.md decision record and API-COMPATIBILITY §7.

---

## M1 — Research and specification (2026-12-25)

### Goal

Spec §25 Milestone 1: research Carbon 3.x and produce the architecture, a per-member API compatibility inventory, technical decisions (incl. Temporal evaluation) and an implementation roadmap. No library implementation.

### Deliverables

| File | Content |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Layers, dependency rules, repo layout (with deviations from spec §21 justified), state model, call flows, factories/scope, macros, localization pipeline, codegen, testing, Rust boundary |
| [API-COMPATIBILITY.md](API-COMPATIBILITY.md) | Method, reproducibility levels, summary counts, every non-Exact member, family matrix, unavoidable differences, locale matrix plan, spec names that are not Carbon API |
| [docs/api-inventory/](docs/api-inventory/INDEX.md) | **Per-member tables**: 2,087 primary entries (methods + properties) across Carbon/CarbonImmutable/CarbonInterface, CarbonInterval, CarbonPeriod(+Immutable), CarbonTimeZone, Factory(+Immutable), Translator, Language, WeekDay/Month/Unit, PHP native DateTime family. Each row: name, source, purpose, PHP params, PHP return, mutability, reproducibility, proposed TS, differences |
| [specification/api-inventory.json](specification/api-inventory.json) | Same inventory, machine-readable (coverage gate for codegen in M2; Rust reference) |
| [TECHNICAL-DECISIONS.md](TECHNICAL-DECISIONS.md) | D-01…D-22 with evidence labels (measured/source/external/assumption) and open questions |
| [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) | Module dependency graph, WP0–WP20 with dependencies and relative sizes, critical path, risks, pre-M2 decisions |
| [docs/research/measured-behaviours.md](docs/research/measured-behaviours.md) | Every measured value used in the decisions |
| [docs/research/temporal-evaluation.md](docs/research/temporal-evaluation.md) | Temporal status, polyfill comparison, sources |

### Tooling added (reproducible)

| Path | Purpose | Run |
|---|---|---|
| `tools/carbon-reference/composer.json`, `composer.lock` | Pins nesbot/carbon 3.16.1 for Reflection, probes and (from M2) fixture generation | `cd tools/carbon-reference && composer install` |
| `tools/carbon-reference/dump-api.php` | Reflection dump of all public API (real + `@method` magic + properties + constants) | `php tools/carbon-reference/dump-api.php > tools/carbon-reference/api-dump.json` |
| `tools/carbon-reference/probe-behaviours.php` | Measures behaviours behind decisions | `php -d date.timezone=Asia/Karachi tools/carbon-reference/probe-behaviours.php` |
| `tools/inventory/generate-inventory.mjs` + `overrides.mjs` | Builds `docs/api-inventory/*` and `specification/api-inventory.json` | `node tools/inventory/generate-inventory.mjs` |
| `tools/research/temporal-parity.mjs`, `measure-polyfills.cjs` | Temporal engine parity and polyfill bundle sizes | see headers of each script |

### Key findings

- Carbon 3.16.1 surface on CarbonImmutable: 1,003 methods, of which **595 exist only through `__call`**, plus 217 magic properties and 73 constants. Carbon and CarbonImmutable have identical member sets apart from `createFromImmutable`/`createFromMutable` and 12 PHP trait aliases.
- Carbon 3 already **deprecates global static setters** (`useStrictMode`, `setToStringFormat`, `setWeekendDays`, …) in favour of factory settings. This supports the factory-scoped design (D-09).
- Carbon defaults overflow month arithmetic (2024-01-31 `addMonth()` → 2024-03-02). Temporal defaults to constrain (→ 2024-02-29). Carbon's algorithm must be ported (D-07).
- PHP and Temporal `compatible` disambiguation agreed on the probed DST gap/overlap cases (NY). Fixtures must confirm generally (D-08).
- `diffIn*` is signed and fractional in Carbon 3 (−7; 1.4827586206897 = 1 + 14/29) (D-11).
- `temporal-polyfill` 1.0.9 is 2.43× smaller than `@js-temporal/polyfill` 0.5.1 (19,345 B versus 47,069 B gzip) and more recently maintained. Its default entry defers to any native Temporal, including Node 24's incomplete flagged build (no `getTimeZoneTransition`). Its `/implementation` entry does not (D-01).
- tzdb versions differ: PHP 2026.6 versus Node ICU 2026c (D-17).
- Locales: 824 files, 702 inherit, **76 contain PHP closures** (D-13).
- The spec names several methods that do not exist in Carbon (`createFromDateTime`, `makeFrom*`, `isSameOrBefore/After`, `addUnits`, `firstOfWeek`, `toTimestamp`, `resetSettings`, `daysSince`, CarbonPeriod `from/to`…). Each has a proposal in API-COMPATIBILITY §7.

### Verification performed

- Inventory counts cross-checked against Reflection (generator output equals dump totals).
- Every behavioural claim in the decisions is either measured (script in repo), read in source (file/line cited), or labelled external/assumption.
- Corrections made during review: (1) a docblock `@method static name()` parsing bug that mislabelled ~330 instance methods as static was fixed; (2) the claim that Carbon hangs on endless periods was wrong. Carbon throws `EndLessPeriodException` (`CarbonPeriod.php:1697`); docs corrected. (3) CarbonInterval default cascade (4 weeks/month) was confirmed from source instead of being assumed.

### Not done / limitations (stated plainly)

- No library code, `package.json` or tests yet (by design: M1 is specification only).
- **The project is not a git repository** (not initialised; awaiting instruction).
- Proposed TS signatures in rule-generated rows are mechanical. 362 of 4,174 rows (all classes, including duplicates) still contain `unknown` where PHP declares `mixed`/untyped.
- Safari native Temporal status is unverified (sources conflict).
- Polyfill spec-compliance claims are from READMEs; no test262 run yet (planned in WP20).
- The free-form parser scope (D-10) is the largest risk and is not yet sized beyond "XL".
- Carbon's official online API reference page was not fetched. The inventory is built from the installed source and its docblocks, which generate that reference.

### Decisions requested from reviewer (blocking M2)

1. D-01: `temporal-polyfill` as default polyfill (deviation from spec, which names `@js-temporal/polyfill`).
2. D-04: magic properties exposed as methods (option A).
3. D-10: free-form parsing scope.
4. D-18: npm package name (placeholder `radiocarbon`).
5. Deprecated alias generation (`diffInReal*`, `floatDiffIn*`, `addReal*`): generate as `@deprecated` or omit.
6. Spec names that are not Carbon API (API-COMPATIBILITY §7): add, alias or drop each.
7. `git init` now?

### Next steps (once approved)

1. WP0: `git init`, `package.json`, TS strict, Vitest, ESLint, CI skeleton, PHP fixture harness in `tools/fixtures/`.
2. WP1: engine adapter + capability probe (use `temporal-polyfill/implementation`).
3. WP2/WP3/WP4 in parallel, then WP5 core ops (start with overflow fixtures from measured cases).

### How to resume

```sh
cd tools/carbon-reference && composer install && cd ../..
php tools/carbon-reference/dump-api.php > tools/carbon-reference/api-dump.json
node tools/inventory/generate-inventory.mjs
```

Environment used: Windows 11, PHP 8.5.13 (intl), Composer 2.11.4, Node 24.21.0, npm 11.19.0.

# Handoff log

The running record of the project, one entry per milestone, newest first. Anyone picking up the work (human or agent) should be able to continue from this file alone. Each entry states what was done, what was verified and how, what was **not** done, open decisions, and exact next steps.

Project: TypeScript port of Laravel Carbon 3.x. Specification: [`plan.md`](plan.md).
Reference: nesbot/carbon **3.16.1** (pinned in `tools/carbon-reference/composer.lock`).

---

## Milestone status

| Milestone | Status | Date | Entry |
|---|---|---|---|
| M1 Research and specification | **Complete — approved 2026-12-25** | 2026-12-25 | [below](#m1--research-and-specification-2026-12-25) |
| M2 Core date engine | In progress | 2026-12-25 | (entry added at milestone end) |
| M3 Advanced date functionality | Not started | — | — |
| M4 Localization | Not started | — | — |
| M5 Advanced Carbon features | Not started | — | — |
| M6 Compatibility and release | Not started | — | — |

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

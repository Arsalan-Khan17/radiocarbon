# radiocarbon

A TypeScript/JavaScript port of [Laravel Carbon 3.x](https://carbonphp.github.io/carbon/), built on the ECMAScript Temporal API.

```ts
import { Carbon, CarbonImmutable } from 'radiocarbon';

const date = Carbon.parse('2024-01-31 12:00', 'Asia/Karachi');
date.addMonth();                       // mutates: 2024-03-02 (Carbon's default month overflow)
CarbonImmutable.parse('2024-01-31').addMonthNoOverflow().toDateString(); // '2024-02-29'
CarbonImmutable.parse('2024-01-01').diffInMonths('2024-02-15');           // 1.4827586206896552
CarbonImmutable.parse('last day of next month').format('Y-m-d');

// localization: 824 Carbon locales (en bundled; on Node others load on first use)
CarbonImmutable.parse('2026-06-15 14:05').locale('fr').isoFormat('LLLL');   // 'lundi 15 juin 2026 14:05'
CarbonImmutable.parse('2026-06-15').locale('ur').diffForHumans('2026-06-15 05:00'); // '5 گھنٹے پہلے'
```

In bundlers and browsers, register locales explicitly with `import 'radiocarbon/locales/fr';`.

**Status: see [handoff.md](handoff.md). The library is under construction and not yet usable.**

| Document | Purpose |
|---|---|
| [plan.md](plan.md) | Project specification |
| [handoff.md](handoff.md) | Milestone log: status, findings, open decisions, next steps |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Target architecture |
| [API-COMPATIBILITY.md](API-COMPATIBILITY.md) | Carbon API compatibility analysis, with links to the per-member inventory |
| [TECHNICAL-DECISIONS.md](TECHNICAL-DECISIONS.md) | Decisions and their evidence |
| [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) | Roadmap, module dependencies, milestones |
| [docs/api-inventory/](docs/api-inventory/INDEX.md) | Generated per-member inventory (Carbon 3.16.1) |
| [docs/locales.md](docs/locales.md) | Generated locale compatibility matrix |
| [docs/research/](docs/research/) | Measured behaviours and the Temporal evaluation |

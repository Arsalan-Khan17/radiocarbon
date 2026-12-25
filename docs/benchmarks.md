# Benchmarks

Measured with `tools/release/bench.mjs` (no benchmark library: 300 warm-up calls, then 7 runs of 150 ms per operation; the median is shown). Absolute numbers depend on the machine; compare rows, not machines. Regenerate with `npm run build && node tools/release/bench.mjs --write` (and `--engine js-temporal --write`).

Machine: 11th Gen Intel(R) Core(TM) i9-11900H @ 2.50GHz (16 logical CPUs), win32 x64, Node v24.21.0.

## Engine: temporal-polyfill (radiocarbon 0.5.0)

| Operation | ops/s |
|---|---|
| parse ISO 8601 | 45.5 k |
| parse relative ("next friday 9am") | 47.4 k |
| createFromFormat | 93.4 k |
| format("Y-m-d H:i:s") | 1.37 M |
| isoFormat("LLLL") in fr | 136.3 k |
| addMonths(3) (immutable) | 184.2 k |
| addDays(1) (mutable) | 105.5 k |
| startOfWeek() | 160.2 k |
| diffInDays | 42.1 k |
| diff() → CarbonInterval | 40.7 k |
| diffForHumans | 26.3 k |
| iterate a 31-day period | 3.9 k |
| native Date: new Date(ISO) (context) | 3.98 M |

## Engine: js-temporal (radiocarbon 0.5.0)

| Operation | ops/s |
|---|---|
| parse ISO 8601 | 15.1 k |
| parse relative ("next friday 9am") | 7.7 k |
| createFromFormat | 12.2 k |
| format("Y-m-d H:i:s") | 27.4 k |
| isoFormat("LLLL") in fr | 5.9 k |
| addMonths(3) (immutable) | 13.3 k |
| addDays(1) (mutable) | 12.5 k |
| startOfWeek() | 11.0 k |
| diffInDays | 3.2 k |
| diff() → CarbonInterval | 804 |
| diffForHumans | 802 |
| iterate a 31-day period | 348 |
| native Date: new Date(ISO) (context) | 3.94 M |

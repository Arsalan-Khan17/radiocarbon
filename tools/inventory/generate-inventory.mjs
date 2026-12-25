#!/usr/bin/env node
/**
 * Generates the per-member Carbon 3.x API compatibility inventory.
 *
 * Input : tools/carbon-reference/api-dump.json  (produced by `php tools/carbon-reference/dump-api.php`)
 *         tools/inventory/overrides.mjs          (hand-written notes for specific members)
 * Output: docs/api-inventory/*.md                (human-readable, one table row per member)
 *         specification/api-inventory.json       (machine-readable, used later for coverage tracking)
 *
 * Every row is derived from Reflection data of the real Carbon source; nothing is typed from memory.
 * Classification (mutability, reproducibility, TS proposal) is rule-based (see RULES below) and
 * refined by explicit per-member overrides. Purpose text is Carbon's own docblock text where present.
 *
 * Usage: node tools/inventory/generate-inventory.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OVERRIDES, CLASS_OVERRIDES } from './overrides.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dump = JSON.parse(readFileSync(join(ROOT, 'tools/carbon-reference/api-dump.json'), 'utf8'));

// ---------------------------------------------------------------------------------------------
// Reproducibility levels (documented in API-COMPATIBILITY.md §2)
// ---------------------------------------------------------------------------------------------
export const LEVEL = {
  EXACT: 'Exact',          // identical observable behaviour for equivalent inputs
  ADAPTED: 'Adapted',      // identical behaviour, JS-idiomatic signature/shape (documented)
  PARTIAL: 'Partial',      // reproducible for a documented subset; remainder raises a typed error
  REPLACED: 'Replaced',    // PHP-runtime concept; a different JS mechanism provides the capability
  OMITTED: 'Omitted',      // not provided; reason documented
};

// ---------------------------------------------------------------------------------------------
// Unit vocabulary (from Carbon's own unit lists)
// ---------------------------------------------------------------------------------------------
const UNIT_WORDS =
  'Millennium|Millennia|Century|Centurie|Centuries|Decade|Year|Quarter|Month|Week|Weekday|Day|Dayz|Hour|Minute|Second|Millisecond|Milli|Microsecond|Micro';
const CAL_UNITS = /^(Millennium|Millennia|Century|Centuries|Decade|Year|Quarter|Month)s?$/;

// ---------------------------------------------------------------------------------------------
// PHP → TypeScript type mapping
// ---------------------------------------------------------------------------------------------
const TYPE_MAP = [
  [/^\??(\\?Carbon\\)?CarbonInterface$/i, 'CarbonInterface'],
  [/^static$|^self$|^\$this$/i, 'this'],
  [/^\\?DateTimeInterface$/i, 'DateInput'],
  [/^\\?DateTimeZone$/i, 'TimeZoneInput'],
  [/^\\?(Carbon\\)?CarbonTimeZone$/i, 'CarbonTimeZone'],
  [/^\\?(Carbon\\)?CarbonInterval$/i, 'CarbonInterval'],
  [/^\\?(Carbon\\)?CarbonPeriod$/i, 'CarbonPeriod'],
  [/^\\?DateInterval$/i, 'IntervalInput'],
  [/^\\?DatePeriod$/i, 'CarbonPeriod'],
  [/^\\?(Carbon\\)?Unit$/i, 'Unit'],
  [/^\\?(Carbon\\)?WeekDay$/i, 'WeekDay'],
  [/^\\?(Carbon\\)?Month$/i, 'Month'],
  [/^\\?(Carbon\\)?Carbon$/i, 'Carbon'],
  [/^\\?(Carbon\\)?CarbonImmutable$/i, 'CarbonImmutable'],
  [/^\\?(Carbon\\)?OverflowMode$/i, 'OverflowMode'],
  [/^\\?Closure$|^callable$/i, 'Function'],
  [/^int$|^float$/i, 'number'],
  [/^string$/i, 'string'],
  [/^bool$|^true$|^false$/i, 'boolean'],
  [/^null$/i, 'null'],
  [/^void$/i, 'void'],
  [/^never$/i, 'never'],
  [/^mixed$/i, 'unknown'],
  [/^array$/i, 'Record<string, unknown> | unknown[]'],
  [/^iterable$/i, 'Iterable<unknown>'],
  [/^object$/i, 'object'],
  [/^\\?(Carbon\\)?(Factory|FactoryImmutable)$/i, '$2'],
  [/^\\?(Carbon\\)?(Translator|TranslatorInterface|TranslatorStrongTypeInterface)$/i, 'Translator'],
  [/^\\?Symfony\\.*TranslatorInterface$/i, 'Translator'],
  [/^\\?Generator$/i, 'Generator<CarbonInterface>'],
  [/^\\?Traversable$/i, 'Iterable<unknown>'],
  [/^\\?(Psr|Symfony)\\.*ClockInterface$/i, 'Clock'],
];

function phpTypeToTs(type) {
  if (!type) return 'unknown';
  let t = type.trim().replace(/^\?/, 'null|');
  const parts = [...new Set(t.split('|').map((p) => p.trim()).filter(Boolean))];
  const mapped = parts.map((p) => {
    const generic = p.match(/^array<.*>$|^.*\[\]$/);
    if (generic) return 'unknown[]';
    for (const [re, ts] of TYPE_MAP) {
      if (re.test(p)) return p.replace(re, ts);
    }
    return p.replace(/^\\/, '').replace(/\\/g, '.');
  });
  // Collapse the very common "DateTimeInterface|string|null" family into DateInput
  let out = [...new Set(mapped)];
  if (out.includes('DateInput') || (out.includes('CarbonInterface') && out.includes('string'))) {
    out = out.filter((x) => !['string', 'CarbonInterface', 'Carbon', 'CarbonImmutable', 'number'].includes(x) || x === 'DateInput');
    if (!out.includes('DateInput')) out.unshift('DateInput');
  }
  if (out.includes('TimeZoneInput')) out = out.filter((x) => !['string', 'number', 'CarbonTimeZone'].includes(x));
  if (out.includes('IntervalInput')) out = out.filter((x) => !['string', 'CarbonInterval'].includes(x));
  return out.join(' | ');
}

// ---------------------------------------------------------------------------------------------
// Parameter formatting
// ---------------------------------------------------------------------------------------------
function fmtPhpParams(m) {
  if (typeof m.params === 'string') return m.params || '—';
  if (!m.params.length) return '—';
  return m.params
    .map((p) => `${p.variadic ? '...' : ''}${p.type ? p.type + ' ' : ''}$${p.name}${p.default !== null ? ' = ' + p.default : ''}`)
    .join(', ');
}

function parseTagParams(str) {
  if (!str) return [];
  // split on commas not inside brackets/parentheses
  const parts = [];
  let depth = 0, cur = '';
  for (const ch of str) {
    if ('([{<'.includes(ch)) depth++;
    if (')]}>'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((raw) => {
    const s = raw.trim();
    const m = s.match(/^(?:(\S+)\s+)?(\.\.\.)?\$([A-Za-z_]\w*)(?:\s*=\s*(.+))?$/);
    if (!m) return { name: s, type: null, optional: false, default: null, variadic: false };
    return { name: m[3], type: m[1] || null, optional: m[4] !== undefined, default: m[4] ?? null, variadic: !!m[2] };
  });
}

const NAME_TYPES = [
  [/^(date|endDate|startDate|end|start|other|time|testNow|dates?|min|max|from|to|value2|date1|date2)$/i, 'DateInput'],
  [/^(tz|timezone|timeZone|zone)$/i, 'TimeZoneInput'],
  [/^(interval|step)$/i, 'IntervalInput'],
  [/^(callback|filter|macro)$/i, 'Function'],
  [/^(unit)$/i, 'UnitInput'],
  [/^(locale|format)$/i, 'string'],
];
function inferType(p) {
  if (p.type) return phpTypeToTs(p.type);
  for (const [re, t] of NAME_TYPES) if (re.test(p.name)) return t;
  const d = p.default == null ? null : String(p.default).trim();
  if (d !== null) {
    if (/^-?\d+(\.\d+)?$/.test(d) || /^(static|self)::[A-Z_]+$/.test(d) && /PER|DAY|MONTH/.test(d)) return 'number | null';
    if (/^(true|false)$/i.test(d)) return 'boolean';
    if (/^['"]/.test(d)) return 'string';
    if (/^(array \(|\[)/.test(d)) return 'Record<string, unknown> | unknown[]';
  }
  if (/^(year|month|day|hour|minute|second|microsecond|millisecond|value|factor|precision|parts|count|offset|recurrences|week|dayOfWeek|nth)$/i.test(p.name)) return 'number';
  if (/^(absolute|short|utc|strict|overflow)$/i.test(p.name)) return 'boolean';
  if (/^(syntax|options)$/i.test(p.name)) return 'number | HumanDiffOptions';
  if (/^(settings)$/i.test(p.name)) return 'Partial<Settings>';
  return 'unknown';
}

function tsParams(params) {
  return params
    .map((p) => {
      const t = inferType(p);
      if (p.variadic) return `...${p.name}: (${t})[]`;
      return `${p.name}${p.optional ? '?' : ''}: ${t}`;
    })
    .join(', ');
}

// ---------------------------------------------------------------------------------------------
// Rule engine. First matching rule wins; overrides are merged afterwards.
// Each rule returns partial fields: category, purpose, mut, level, ts, notes.
// ---------------------------------------------------------------------------------------------
const MUT = {
  modifier: 'Carbon: mutates the receiver and returns it. CarbonImmutable: returns a new instance; receiver unchanged.',
  read: 'Read-only; never mutates.',
  newInstance: 'Returns a new instance; receiver unchanged (both classes).',
  staticNew: 'Static factory; returns a new instance of the calling class.',
  staticConfig: 'Static; reads/writes default-factory configuration (process-global in PHP; scoped in TS, see D-09).',
  staticRead: 'Static; pure (no state change).',
  getset: 'No argument: read-only getter. With argument: setter (Carbon mutates and returns receiver; CarbonImmutable returns new instance).',
};

const isDateClass = (cls) => ['Carbon\\Carbon', 'Carbon\\CarbonImmutable', 'Carbon\\CarbonInterface'].includes(cls);

function classify(cls, m, isMagic) {
  const n = m.name;
  const ret = (m.return || m.doc_return || '').toLowerCase();
  const returnsSelf = /(^|\|)(static|self|\$this)(\||$)/.test(ret) || /carboninterface$/.test(ret) && !m.static;
  const r = (o) => o;

  // ---- PHP runtime / magic plumbing ------------------------------------------------------
  if (/^__(call|callStatic|get|set|isset)$/.test(n))
    return r({ category: 'PHP magic dispatch', mut: MUT.read, level: LEVEL.REPLACED,
      ts: 'No dynamic dispatch. Every member Carbon resolves through this hook is emitted as a real, typed prototype member by the code generator (see D-05).',
      notes: 'PHP resolves hundreds of methods/properties dynamically; JS Proxies would defeat typing, tree-shaking and performance, so the full set is generated statically.' });
  if (n === '__construct')
    return r({ category: 'Construction', mut: MUT.staticNew, level: LEVEL.ADAPTED });
  if (n === '__clone') return r({ category: 'Copy', mut: MUT.newInstance, level: LEVEL.REPLACED, ts: 'copy()/clone() methods; there is no language-level clone hook in JS.' });
  if (/^__(serialize|unserialize|wakeup|set_state)$/.test(n))
    return r({ category: 'PHP serialization hook', mut: MUT.read, level: LEVEL.REPLACED,
      ts: 'toJSON() / static fromJSON() / serialize() returning a versioned JSON envelope (see D-14).',
      notes: 'PHP native serialize()/var_export() formats have no JS meaning; the capability (round-trip without losing tz/precision) is preserved.' });
  if (n === '__debugInfo' || n === 'cleanupDumpProperties')
    return r({ category: 'Debug output', mut: MUT.read, level: LEVEL.REPLACED, ts: '[Symbol.for("nodejs.util.inspect.custom")]() plus a debugInfo() method returning a plain object.' });
  if (n === '__toString') return r({ category: 'String conversion', mut: MUT.read, level: LEVEL.ADAPTED, ts: 'toString() and [Symbol.toPrimitive](hint) ("string" → toString(), "number" → epoch ms).' });

  if (/^dateTrait[A-Z]/.test(n) || n === 'resolveCarbon' || n === 'baseDebugInfo' || n === 'baseMixin' || n === 'convertDate' || n === 'calculateEnd' || n === 'handleTestNowClosure')
    return r({ category: 'Internal (public in PHP for technical reasons)', mut: MUT.read, level: LEVEL.OMITTED,
      ts: 'Not part of the public TS API (module-private helper).',
      notes: /^dateTrait/.test(n) ? 'PHP trait-method alias created by `use Date { add as dateTraitAdd … }` in CarbonImmutable so the class can wrap the trait method; an implementation artefact, not documented API.' : 'Implementation helper reachable from PHP only because of visibility/trait mechanics; not documented as public API. Equivalent logic exists privately in TS.' });

  // ---- Date classes ----------------------------------------------------------------------
  if (isDateClass(cls)) {
    let mm;
    if ((mm = n.match(new RegExp(`^(add|sub)(UTC)?(${UNIT_WORDS})s?(NoOverflow|WithNoOverflow|WithoutOverflow|WithOverflow)?$`)))) {
      const [, op, utc, unit, ovf] = mm;
      const cal = CAL_UNITS.test(unit);
      let notes = '';
      if (utc) notes = 'Elapsed-time arithmetic on the UTC timeline (Temporal.Instant.add for fixed units; calendar units are applied in UTC then converted back).';
      else if (unit === 'Weekday') notes = 'Business-day arithmetic; weekend days come from the factory weekendDays setting (default Sat/Sun).';
      else if (cal) notes = `Calendar arithmetic in the wall-clock timezone. Overflow: ${ovf ? (ovf === 'WithOverflow' ? 'explicitly allowed (Jan 31 + 1 month = Mar 3/2)' : 'explicitly forbidden (clamps to last day of month)') : 'governed by monthOverflow/yearOverflow settings (default: overflow allowed, as in PHP)'}. Implemented by Carbon's own overflow algorithm, not Temporal's "constrain"/"reject" defaults (D-07).`;
      else if (/^(Day|Week|Dayz)$/.test(unit)) notes = 'Calendar-day arithmetic in wall-clock time (a day across a DST change may be 23/25 h), matching PHP DateTime::modify semantics for nonexistent/ambiguous results (D-08).';
      else notes = 'Fixed-length unit; applied to the exact instant (not wall clock), matching PHP for hour/minute/second.';
      if (/Micro|Milli/.test(unit)) notes += ' Sub-second values are integer microseconds in Carbon; TS keeps nanosecond storage but rounds inputs exactly as PHP for compatibility.';
      if (!utc && cal || unit === 'Day' || unit === 'Week' || unit === 'Hour' || unit === 'Minute' || unit === 'Second')
        notes += ' Float values: Carbon applies the integer part then the fraction to smaller units (addUnit with float); reproduced exactly.';
      return r({ category: utc ? 'Arithmetic (elapsed/UTC)' : unit === 'Weekday' ? 'Arithmetic (business days)' : 'Arithmetic (calendar)', mut: MUT.modifier, level: LEVEL.EXACT, notes });
    }
    if (/^(add|sub)(Real|UTC)?Units?(NoOverflow)?$/.test(n) || /^(add|sub|subtract|rawAdd|rawSub|plus|minus)$/.test(n))
      return r({ category: 'Arithmetic (generic)', mut: MUT.modifier, level: LEVEL.EXACT });
    if ((mm = n.match(/^(round|floor|ceil)(Unit|Week|[A-Z]\w*)?$/)))
      return r({ category: 'Rounding', mut: MUT.modifier, level: LEVEL.EXACT, notes: mm[2] && /Week/.test(mm[2]) ? 'Week rounding respects the locale/factory week start.' : '' });
    if ((mm = n.match(/^(start|end)Of(\w*)$/)))
      return r({ category: 'Boundaries', mut: MUT.modifier, level: LEVEL.EXACT,
        notes: mm[1] === 'end' ? 'End boundaries use .999999 µs (PHP precision). TS stores nanoseconds; endOf* sets ns fraction to 999_999_999 only when the precision setting is "nanosecond" (default "microsecond" for PHP parity, D-06).' : (mm[2] === 'Day' ? 'Start of day may not be 00:00 when a DST gap starts at midnight (e.g. America/Sao_Paulo historical); TS uses the first valid instant, as PHP does.' : '') });
    if ((mm = n.match(/^is(Start|End)Of(\w*)$/)))
      return r({ category: 'Predicates (boundaries)', mut: MUT.read, level: LEVEL.EXACT });
    if ((mm = n.match(/^is(Same|Current|Next|Last)([A-Z][a-z]+)$/)) && !/^isLastOf/.test(n))
      return r({ category: 'Predicates (unit comparison)', mut: MUT.read, level: LEVEL.EXACT,
        notes: mm[1] === 'Same' ? 'Compares the truncated unit in the receiver\'s timezone after converting the other date to it, like Carbon.' : 'Relative to "now" from the active clock (factory/test clock).' });
    if (/^is(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Weekday|Weekend|DayOfWeek)$/.test(n))
      return r({ category: 'Predicates (calendar)', mut: MUT.read, level: LEVEL.EXACT });
    if (/^is(Today|Tomorrow|Yesterday|Future|Past|NowOrFuture|NowOrPast|Birthday|LeapYear|LongYear|LongIsoYear|LastOfMonth|Midday|Midnight|DST|Utc|Local|Valid|EndOfTime|StartOfTime|CurrentUnit|SameAs|SameUnit|SameMonth|SameQuarter)$/.test(n))
      return r({ category: 'Predicates', mut: MUT.read, level: LEVEL.EXACT });
    if (/^(eq|ne|gt|gte|lt|lte|equalTo|notEqualTo|greaterThan|greaterThanOrEqualTo|lessThan|lessThanOrEqualTo|isAfter|isBefore|between|betweenIncluded|betweenExcluded|isBetween|closest|farthest|min|max|minimum|maximum|is)$/.test(n))
      return r({ category: 'Comparison', mut: n === 'min' || n === 'max' || n === 'minimum' || n === 'maximum' || n === 'closest' || n === 'farthest' ? 'Read-only; returns one of the compared instances (may be the receiver itself).' : MUT.read, level: LEVEL.EXACT,
        notes: n === 'is' ? 'is(string) accepts Carbon\'s keyword grammar ("Sunday", "June", "2019", "12:00", "2019-06", "June 2019", "2019-06-02 12:23"…); grammar reproduced from Comparison::is source.' : '' });
    if ((mm = n.match(/^(diffIn|floatDiffIn)(UTC|Real)?(\w+)$/)) && !/Filtered$/.test(n))
      return r({ category: 'Difference', mut: MUT.read, level: LEVEL.EXACT,
        notes: 'Carbon 3 semantics: signed (negative when the argument is before the receiver) and fractional (float). Calendar units interpolate the remainder between floor/ceil anchors exactly as Difference.php does. UTC variants force both dates to UTC first.' });
    if (/^diff(Filtered|InDaysFiltered|InHoursFiltered|InWeekdays|InWeekendDays)$/.test(n))
      return r({ category: 'Difference (filtered)', mut: MUT.read, level: LEVEL.EXACT, notes: 'Returns int (count of matching steps), like Carbon.' });
    if (/^diff(AsCarbonInterval|AsDateInterval|AsDuration)?$/.test(n))
      return r({ category: 'Difference (interval)', mut: MUT.read, level: n === 'diffAsDateInterval' ? LEVEL.ADAPTED : LEVEL.EXACT,
        ts: n === 'diffAsDateInterval' ? 'Returns CarbonInterval (no separate native DateInterval in JS). diffAsDuration() returns Temporal.Duration.' : undefined,
        notes: n === 'diffAsDuration' ? 'In PHP returns Symfony-style Duration; TS returns Temporal.Duration (balanced, signed).' : 'Interval components computed with PHP DateTime::diff semantics (timelib), including its day-borrow rules and the %a total days; this is NOT Temporal.until() — differences documented in TECHNICAL-DECISIONS D-11.' });
    if (/DiffForHumans$|^(diffForHumans|ago|from|since|fromNow|until|to|toNow|timespan)$/.test(n))
      return r({ category: 'Human-readable difference', mut: MUT.read, level: LEVEL.EXACT,
        notes: 'Output strings come from translated locale data, never hardcoded English. Exactness is per locale: guaranteed only for locales whose plural rules/closures have been ported (see locale matrix).' });
    if ((mm = n.match(/^(\w+?)(Until)$/)))
      return r({ category: 'Period shortcut', mut: MUT.read, level: LEVEL.EXACT, ts: `${n}(endDate?: DateInput, factor?: number): CarbonPeriod`, notes: 'Returns a CarbonPeriod iterating by the unit; requires the period module.' });
    if ((mm = n.match(/^(\w+?)(Of|In)([A-Z][a-z]+)$/)) && isMagic)
      return r({ category: mm[2] === 'Of' ? 'Unit position getter/setter' : 'Unit count getter', mut: mm[2] === 'Of' ? MUT.getset : MUT.read, level: LEVEL.ADAPTED,
        ts: `${n}(): number${mm[2] === 'Of' ? `; ${n}(value: number): this` : ''}`,
        notes: 'Exposed as a method (PHP also exposes it as a magic property). See D-04: properties map to methods.' });
    if (/^set(Year|Month|Day|Hour|Minute|Second|Milli|Millisecond|Micro|Microsecond)s?$/.test(n) || /^(year|month|day|hour|minute|second|milli|millis|millisecond|milliseconds|micro|micros|microsecond|microseconds|years|months|days|hours|minutes|seconds)$/.test(n))
      return r({ category: 'Unit getter/setter', mut: n.startsWith('set') ? MUT.modifier : MUT.getset, level: LEVEL.EXACT,
        notes: 'Month/year setters follow overflow settings exactly like setUnit(). Setting nanoseconds is a TS extension (setNanosecond).' });
    if (/^(set|setDate|setTime|setDateTime|setISODate|setTimestamp|setTimezone|setTimeFromTimeString|setDateFrom|setTimeFrom|setDateTimeFrom|setUnit|setUnitNoOverflow|setMicrosecond|setAnchorDay|setDaysFromStartOfWeek|change|modify|next|previous|nextWeekday|previousWeekday|nextWeekendDay|previousWeekendDay|firstOfMonth|lastOfMonth|nthOfMonth|firstOfQuarter|lastOfQuarter|nthOfQuarter|firstOfYear|lastOfYear|nthOfYear|average|midDay|utc|tz|timezone|shiftTimezone|timestamp|week|isoWeek|weekYear|isoWeekYear|weekday|isoWeekday|dayOfYear|utcOffset|locale|settings)$/.test(n))
      return r({ category: 'Modifiers', mut: /^(tz|timezone|timestamp|week|isoWeek|weekYear|isoWeekYear|weekday|isoWeekday|dayOfYear|utcOffset|locale)$/.test(n) ? MUT.getset : MUT.modifier, level: LEVEL.EXACT });
    if (/^(create|make|instance|parse|rawParse|now|today|tomorrow|yesterday|createFrom|createSafe|createStrict|createMidnightDate|rawCreateFromFormat|parseFromLocale|canBeCreatedFromFormat|fromSerialized)/.test(n) && m.static !== false)
      return r({ category: 'Creation / parsing', mut: n === 'canBeCreatedFromFormat' ? MUT.staticRead : MUT.staticNew, level: LEVEL.EXACT });
    if (/^(to|raw)?[A-Za-z0-9]*String$|^(format|rawFormat|isoFormat|translatedFormat|toArray|toObject|toDate|toDateTime|toDateTimeImmutable|toJSON|jsonSerialize|valueOf|unix|getTimestampMs|getPreciseTimestamp|getTimestamp|getOffsetString|getPaddedUnit|calendar|toPeriod|toImmutable|toMutable|ordinal|meridiem|getAltNumber)$/.test(n))
      return r({ category: n === 'toImmutable' || n === 'toMutable' || n === 'toPeriod' ? 'Conversion' : 'Formatting / conversion', mut: n === 'toImmutable' || n === 'toMutable' ? MUT.newInstance : MUT.read, level: LEVEL.EXACT });
    if (/^(get|getDaysFromStartOfWeek|getMicrosecond|getOffset|getTimezone|isoWeeksInYear|weeksInYear|secondsSinceMidnight|secondsUntilEndOfDay)$/.test(n))
      return r({ category: 'Getters', mut: MUT.read, level: LEVEL.EXACT, notes: n === 'get' ? 'get(name) accepts every magic property name listed in the Properties table; unknown names throw UnknownGetterError in strict mode (PHP: UnknownGetterException).' : '' });
    if (/^(avoidMutation|nowWithSameTz|carbonize|cast|range)$/.test(n))
      return r({ category: 'Conversion / helpers', mut: MUT.newInstance, level: LEVEL.EXACT });
    if (/TestNow|^sleep$|^getClock$/.test(n))
      return r({ category: 'Testing / clock', mut: /^(get|has)/.test(n) ? MUT.staticRead : MUT.staticConfig, level: LEVEL.ADAPTED });
    if (/Locale|Translat|translate|^getAvailableLocales|^localeHas|^executeWithLocale|^getTranslated|^getIsoFormats$|^getCalendarFormats$|^era/.test(n))
      return r({ category: 'Localization', mut: m.static ? (/^(get|has|locale|translate)/.test(n) ? MUT.staticRead : MUT.staticConfig) : MUT.read, level: LEVEL.EXACT });
    if (/^should(Overflow)(Months|Years)$/.test(n)) return r({ category: 'Settings / static helpers', mut: MUT.staticRead, level: LEVEL.EXACT });
    if (/^(use|reset|should|set|get|enable|disable|is)\w*(Overflow|StrictMode|ToStringFormat|HumanDiffOption|HumanDiffOptions|WeekendDays|WeekStartsAt|WeekEndsAt|MidDayAt|StrictModeEnabled|Settings|Days|IsoUnits|FormatsToIsoReplacements|TimeFormatByPrecision|LastErrors)s?$/.test(n) || /^(isMutable|isImmutable|hasFormat|hasFormatWithModifiers|hasRelativeKeywords|isModifiableUnit|singularUnit|pluralUnit|serializeUsing|getSettings)$/.test(n))
      return r({ category: 'Settings / static helpers', mut: /^(get|is|has|should|singular|plural)/.test(n) ? MUT.staticRead : MUT.staticConfig, level: LEVEL.EXACT });
  }

  // ---- CarbonInterval ----------------------------------------------------------------------
  if (cls === 'Carbon\\CarbonInterval') {
    const IMUT = 'Mutates the receiver and returns it (CarbonInterval is mutable in Carbon 3 — verified: $i->add(), ->times(), ->hours(5) return the same object). TS keeps this for parity; use copy() first for value semantics.';
    let mm;
    if (m.static && (mm = n.match(new RegExp(`^(${UNIT_WORDS})s?(ExcludeWeeks)?$`, 'i'))))
      return r({ category: 'Static constructor', mut: MUT.staticNew, level: LEVEL.EXACT, ts: `static ${n}(value?: number): CarbonInterval`,
        notes: /dayz|ExcludeWeeks/i.test(n) ? 'PHP DateInterval stores days and weeks together ($d); Carbon\'s "dayz"/"daysExcludeWeeks" distinguish total days from days-beyond-weeks. Reproduced with separate weeks/days storage.' : 'Float values cascade into smaller units (e.g. days(1.5) = 1 day 12 hours) when float setters are enabled, as Carbon.' });
    if (m.static && /^(year|month)(NoOverflow|WithAnchorDay)$/.test(n))
      return r({ category: 'Static constructor', mut: MUT.staticNew, level: LEVEL.EXACT, notes: 'Interval that carries an overflow/anchor-day policy applied when added to a date (Carbon 3.x feature).' });
    if ((mm = n.match(/^(add|sub)([A-Z][a-z]+)$/)))
      return r({ category: 'Interval arithmetic', mut: IMUT, level: LEVEL.EXACT });
    if (!m.static && (mm = n.match(new RegExp(`^(${UNIT_WORDS})s?(ExcludeWeeks)?$`, 'i'))))
      return r({ category: 'Unit setter', mut: IMUT, level: LEVEL.ADAPTED, notes: 'In PHP the same name is a static constructor when called statically and a setter on an instance; JS allows a static and an instance member with the same name, so both are kept.' });
    if (/^(round|floor|ceil)/.test(n)) return r({ category: 'Rounding', mut: IMUT, level: LEVEL.EXACT });
    if (/^(add|sub|subtract|plus|minus|times|multiply|divide|abs|absolute|invert|cascade|optimize|set|setStep|stepBy|setTimezone|shiftTimezone|settings)$/.test(n))
      return r({ category: 'Interval arithmetic / mutation', mut: IMUT, level: LEVEL.EXACT,
        notes: /^(times|multiply|divide)$/.test(n) ? 'Fractional results cascade to smaller units using cascade factors, as Carbon (CarbonInterval::multiply).' : (n === 'invert' ? 'Toggles/sets the invert flag (sign) like PHP DateInterval::$invert.' : '') });
    if (/^(eq|ne|gt|gte|lt|lte|equalTo|notEqualTo|greaterThan|greaterThanOrEqualTo|lessThan|lessThanOrEqualTo|between|betweenIncluded|betweenExcluded|isBetween|compare)$/.test(n))
      return r({ category: 'Comparison', mut: MUT.read, level: LEVEL.EXACT, notes: 'Carbon compares intervals by applying both to the same reference date (start or now); reproduced, so month-length dependence matches PHP.' });
    if (/^(total|forHumans|format|spec|toArray|get|getNonZeroValues|getValuesSequence|hasNegativeValues|hasPositiveValues|isEmpty|getStep|weeksAndDays|shares|toPeriod|original|start|end|getSettings)$/.test(n))
      return r({ category: 'Reading / conversion', mut: MUT.read, level: LEVEL.EXACT });
    if (/^(copy|clone|cast)$/.test(n)) return r({ category: 'Copy', mut: MUT.newInstance, level: LEVEL.EXACT });
    if (m.static && /^(create|make|instance|diff|fromString|createFromFormat|createFromDateString|fromDuration|parseFromLocale)$/.test(n))
      return r({ category: 'Creation / parsing', mut: MUT.staticNew, level: LEVEL.EXACT });
    if (m.static && /^get(DaysPerWeek|HoursPerDay|MinutesPerHour|SecondsPerMinute|MillisecondsPerSecond|MicrosecondsPerMillisecond|Factor|FactorWithDefault|CascadeFactors|DateIntervalSpec)$/.test(n))
      return r({ category: 'Factors (static)', mut: MUT.staticRead, level: LEVEL.EXACT });
  }

  // ---- CarbonPeriod / CarbonPeriodImmutable -----------------------------------------------
  if (cls === 'Carbon\\CarbonPeriod' || cls === 'Carbon\\CarbonPeriodImmutable') {
    const PMUT = 'CarbonPeriod: mutates the receiver and returns it. CarbonPeriodImmutable: returns a modified copy (verified with Carbon 3.16.1).';
    let mm;
    if (m.static && /^(between|dates|day|days|dayz|each|end|every|filter|filters|hour|hours|interval|invert|microsecond|microseconds|millisecond|milliseconds|minute|minutes|month|months|options|prepend|push|recurrences|second|seconds|since|sinceNow|start|step|stepBy|times|toggle|until|untilNow|week|weeks|year|years)$/.test(n))
      return r({ category: 'Static builder', mut: MUT.staticNew, level: LEVEL.EXACT, notes: 'PHP __callStatic creates a new period then forwards to the instance method of the same name; TS emits real static methods doing the same.' });
    if (m.static && /^(create|make|instance|createFromArray|createFromIso|createFromISO8601String|monthly|quarterly|yearly)$/.test(n))
      return r({ category: 'Creation', mut: MUT.staticNew, level: LEVEL.EXACT });
    if (/^(round|floor|ceil)/.test(n)) return r({ category: 'Rounding (interval & dates)', mut: PMUT, level: LEVEL.EXACT });
    if (/^(set\w*|excludeEndDate|excludeStartDate|addFilter|prependFilter|removeFilter|resetFilters|resetDateInterval|invertDateInterval|toggleOptions|skip|shiftTimezone|settings|locale)$/.test(n) && !/^setDateClass$/.test(n))
      return r({ category: 'Configuration', mut: PMUT, level: LEVEL.EXACT, notes: n === 'skip' ? 'Advances the iterator by N steps (PHP: skip(int $count)).' : '' });
    if (/^(startsAfter|startsAfterOrAt|startsAt|startsBefore|startsBeforeOrAt|endsAfter|endsAfterOrAt|endsAt|endsBefore|endsBeforeOrAt|isStarted|isEnded|isInProgress|overlaps|contains|follows|isFollowedBy|isConsecutiveWith|eq|ne|equalTo|notEqualTo|isStartIncluded|isStartExcluded|isEndIncluded|isEndExcluded|isUnfilteredAndEndLess|hasFilter)$/.test(n))
      return r({ category: 'Predicates / comparison', mut: MUT.read, level: LEVEL.EXACT });
    if (/^(get\w*|first|last|toArray|toString|toIso8601String|spec|count|__toString)$/.test(n))
      return r({ category: 'Reading / conversion', mut: MUT.read, level: LEVEL.EXACT, notes: /^(first|last|toArray|count)$/.test(n) ? 'Eager on the iteration; endless periods throw EndlessPeriodError (Carbon throws EndLessPeriodException for toArray/count; TS extends the guard to first/last where they would not terminate) (D-16).' : '' });
    if (/^(copy|clone|cast)$/.test(n)) return r({ category: 'Copy', mut: MUT.newInstance, level: LEVEL.EXACT });
  }

  // ---- Shared trait families (all classes) -------------------------------------------------
  if (/^(macro|mixin|genericMacro|hasMacro|getMacro|resetMacros|hasLocalMacro|getLocalMacro)$/.test(n))
    return r({ category: 'Macros', mut: /^(has|get)/.test(n) ? MUT.staticRead : MUT.staticConfig, level: LEVEL.ADAPTED });
  if (/TestNow|^sleep$|^getClock$|CurrentClock$/.test(n))
    return r({ category: 'Testing / clock', mut: /^(get|has)/.test(n) ? MUT.staticRead : MUT.staticConfig, level: LEVEL.ADAPTED });
  if (/^(locale|translate|translateNumber|translateTimeStringTo)$/.test(n) || /^(getLocale|setLocale|getFallbackLocale|setFallbackLocale|getAvailableLocales|getAvailableLocalesInfo|translateTimeString|translateWith|getTranslationMessageWith|executeWithLocale)$/.test(n) || /^localeHas/.test(n) || /^(getTranslationMessage|getLocalTranslator|setLocalTranslator|hasLocalTranslator|getTranslator|setTranslator)$/.test(n))
    return r({ category: 'Localization', mut: n === 'locale' ? 'No argument: getter. With argument: sets the instance locale (date/period mutable classes mutate; immutable classes return a copy).' : (m.static && /^(set)/.test(n) ? MUT.staticConfig : MUT.read), level: LEVEL.EXACT });
  if (/^(use|reset|should|enable|disable|is|get|set)(StrictMode|StrictModeEnabled|MonthsOverflow|YearsOverflow|OverflowMonths|OverflowYears|ToStringFormat|HumanDiffOption|HumanDiffOptions|FloatSetters|WeekendDays|MidDayAt|Settings|CascadeFactors)$/.test(n) || /^(mergeSettings|settings|serializeUsing)$/.test(n))
    return r({ category: 'Settings', mut: /^(get|is|should)/.test(n) ? MUT.read : (m.static ? MUT.staticConfig : 'Changes the settings of this object/factory and returns it.'), level: LEVEL.EXACT });
  if (/^(copy|clone)$/.test(n)) return r({ category: 'Copy', mut: MUT.newInstance, level: LEVEL.EXACT });
  if (/^(toArray|toString|jsonSerialize|__toString)$/.test(n)) return r({ category: 'Conversion', mut: MUT.read, level: LEVEL.EXACT });

  // ---- Factory ----------------------------------------------------------------------------
  if (cls === 'Carbon\\Factory' || cls === 'Carbon\\FactoryImmutable') {
    if (/^(now|today|tomorrow|yesterday|parse|rawParse|make|instance|create\w*|rawCreateFromFormat|parseFromLocale|fromSerialized)$/.test(n))
      return r({ category: 'Creation via factory', mut: 'Returns a new date (Factory → Carbon, FactoryImmutable → CarbonImmutable, or the configured class) carrying the factory settings; factory unchanged.', level: LEVEL.ADAPTED,
        notes: 'PHP routes these through Factory::__call to the static Carbon method inside the factory context; TS has real methods with identical parameters. Parsing limitations of the Carbon method of the same name apply.' });
    if (/^(get|has|is|should|singular|plural|canBe)/.test(n)) return r({ category: 'Factory query', mut: MUT.read, level: LEVEL.EXACT });
    return r({ category: 'Factory configuration', mut: 'Changes this factory\'s configuration (affects dates it creates afterwards; never a process global) and returns it/void.', level: LEVEL.EXACT });
  }

  // ---- CarbonTimeZone ----------------------------------------------------------------------
  if (cls === 'Carbon\\CarbonTimeZone' || cls === 'DateTimeZone') {
    if (m.static) return r({ category: 'Timezone creation / listing', mut: MUT.staticNew, level: LEVEL.EXACT });
    if (/^to(Offset|Region)(Name|TimeZone)$/.test(n)) return r({ category: 'Timezone conversion', mut: /TimeZone$/.test(n) ? MUT.newInstance : MUT.read, level: LEVEL.EXACT });
    return r({ category: 'Timezone query', mut: MUT.read, level: LEVEL.EXACT });
  }

  // ---- Language / Translator / enums ------------------------------------------------------
  if (cls === 'Carbon\\Language') return r({ category: 'Language metadata', mut: /^set/.test(n) ? 'Mutates the Language object and returns it.' : (m.static ? MUT.staticRead : MUT.read), level: LEVEL.EXACT, notes: 'Data ported from Carbon\'s List/languages.php and List/regions.php (ISO 639 / ISO 3166 names).' });
  if (cls === 'Carbon\\Translator') return r({ category: 'Translator', mut: /^(set|add|remove|reset)/.test(n) ? 'Mutates the translator.' : MUT.read, level: LEVEL.EXACT });
  if (/^Carbon\\(WeekDay|Month|Unit)$/.test(cls)) {
    if (/^(cases|from|tryFrom)$/.test(n)) return r({ category: 'Enum (PHP built-in)', mut: MUT.staticRead, level: LEVEL.ADAPTED, notes: 'PHP backed-enum API. TS: frozen enum objects with the same static helpers; values identical.' });
    return r({ category: 'Enum helper', mut: MUT.read, level: LEVEL.EXACT });
  }
  if (/^Date(Time|TimeImmutable|TimeInterface|Interval|Period)$/.test(cls))
    return r({ category: 'PHP native', mut: /^(add|sub|modify|set)/.test(n) ? (cls === 'DateTimeImmutable' ? MUT.newInstance : 'Mutates the receiver.') : (m.static ? MUT.staticNew : MUT.read), level: LEVEL.EXACT });
  return null;
}

// Generic fallback for any class
function fallback(cls, m) {
  const n = m.name;
  const ret = (m.return || m.doc_return || '').toLowerCase();
  const returnsSelf = /(^|\|)(static|self|\$this)(\||$)/.test(ret);
  let mut = MUT.read;
  if (m.static) mut = returnsSelf ? MUT.staticNew : (/^(set|use|reset|enable|disable|macro|mixin)/.test(n) ? MUT.staticConfig : MUT.staticRead);
  else if (returnsSelf && /^(get|is|has|to|copy|clone|cast)/.test(n) === false) {
    mut = /Immutable$/.test(cls) ? 'Returns a new instance; receiver unchanged.' :
      (/Interval|Period$/.test(cls) ? 'Mutates the receiver and returns it (CarbonPeriodImmutable/immutable usage returns a copy).' : 'Mutates the receiver and returns it.');
  }
  return { category: 'General', mut, level: LEVEL.EXACT };
}

// ---------------------------------------------------------------------------------------------
// Build rows
// ---------------------------------------------------------------------------------------------
function buildRows(clsName, { includePhpInternal = true } = {}) {
  const c = dump.classes[clsName];
  const rows = [];
  for (const m of c.methods) {
    const base = classify(clsName, m, false) || fallback(clsName, m);
    rows.push(finish(clsName, m, base, false));
  }
  for (const m of c.magic_methods) {
    if (m.shadowed_by_real_method) continue;
    const mm = { ...m, params: parseTagParams(m.params) };
    const base = classify(clsName, mm, true) || fallback(clsName, mm);
    rows.push(finish(clsName, mm, base, true));
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || (a.static === b.static ? 0 : a.static ? -1 : 1));
}

// Owner decision 2026-12-25: every member deprecated in Carbon 3.16.1 is dropped.
const DEPRECATED_REPLACEMENT = {
  addRealUnit: 'addUTCUnit()', subRealUnit: 'subUTCUnit()',
  useStrictMode: 'factory.useStrictMode() or settings({ strictMode })',
  useMonthsOverflow: 'factory.useMonthsOverflow() or settings({ monthOverflow })', resetMonthsOverflow: 'factory.resetMonthsOverflow()',
  useYearsOverflow: 'factory.useYearsOverflow() or settings({ yearOverflow })', resetYearsOverflow: 'factory.resetYearsOverflow()',
  setToStringFormat: 'factory.setToStringFormat() or settings({ toStringFormat })',
  setWeekendDays: 'factory.setWeekendDays()', setMidDayAt: 'none — Carbon advises treating midday as 12:00 (use setTime(13, 0) explicitly)',
  serializeUsing: 'factory.serializeUsing() or settings({ toJsonFormat })',
  setHumanDiffOptions: 'factory.setHumanDiffOptions() or settings({ humanDiffOptions })',
  enableHumanDiffOption: 'factory.enableHumanDiffOption()', disableHumanDiffOption: 'factory.disableHumanDiffOption()',
};

function finish(clsName, m, baseIn, isMagic) {
  let base = baseIn;
  const shortCls = clsName.replace(/^Carbon\\/, '');
  const ov = { ...(OVERRIDES['*']?.[m.name] || {}), ...(OVERRIDES[shortCls]?.[m.name] || {}), ...(m.static ? OVERRIDES[shortCls]?.['::' + m.name] || {} : {}) };
  const params = typeof m.params === 'string' ? parseTagParams(m.params) : m.params;
  const phpReturn = m.return || m.doc_return || (isMagic ? 'mixed' : 'mixed');
  let tsSig = `${m.static ? 'static ' : ''}${m.name}(${tsParams(params)}): ${phpTypeToTs(phpReturn)}`;
  const purpose = ov.purpose || m.summary || m.description || base.purpose || '';
  const isDeprecated = !!m.deprecated || /@deprecated|deprecated/i.test(m.description || '');
  if (isDeprecated) {
    const rep = DEPRECATED_REPLACEMENT[m.name] || 'see Carbon docblock';
    Object.assign(ov, { level: LEVEL.OMITTED, ts: 'Not provided.', category: 'Deprecated in Carbon (dropped)',
      notes: `Deprecated in Carbon 3.16.1; dropped by owner decision (2026-12-25). Replacement: ${rep}.` });
    base = { ...base, notes: '' };
  }
  return {
    name: m.name,
    static: !!m.static,
    source: isMagic ? `magic (@method, ${m.declared_in.replace(/^Carbon\\/, '')})` : m.internal_php ? 'PHP native (inherited)' : `${(m.origin || m.declared_in).replace(/^Carbon\\(Traits\\)?/, '')}`,
    deprecated: !!m.deprecated || /deprecated/i.test(m.description || ''),
    category: ov.category || (base.category === 'General' && Object.keys(ov).length ? 'Special (see notes)' : base.category),
    purpose: purpose.replace(/\s+/g, ' ').trim() || `(no docblock) ${base.category}`,
    phpParams: fmtPhpParams(m),
    phpReturn,
    mutability: ov.mut || base.mut,
    level: ov.level || base.level,
    ts: ov.ts || base.ts || tsSig,
    tsSignature: tsSig,
    notes: [base.notes, ov.notes].filter(Boolean).join(' '),
  };
}

// ---------------------------------------------------------------------------------------------
// Markdown rendering
// ---------------------------------------------------------------------------------------------
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderTable(rows) {
  const out = [
    '| # | Member | Source | Purpose | PHP parameters | PHP return | Mutability | Reproducible | Proposed TypeScript | Differences / limitations |',
    '|---|---|---|---|---|---|---|---|---|---|',
  ];
  rows.forEach((r, i) => {
    out.push(`| ${i + 1} | \`${r.static ? '::' : ''}${esc(r.name)}\`${r.deprecated ? ' *(deprecated)*' : ''} | ${esc(r.source)} | ${esc(r.purpose)} | \`${esc(r.phpParams)}\` | \`${esc(r.phpReturn)}\` | ${esc(r.mutability)} | **${r.level}** | \`${esc(r.ts)}\` | ${esc(r.notes) || '—'} |`);
  });
  return out.join('\n');
}

function renderProps(c) {
  if (!c.magic_properties.length && !c.public_properties.length) return '';
  const out = ['', '### Properties', '',
    '| # | Property | Kind | PHP type | Purpose | Proposed TypeScript | Reproducible | Notes |', '|---|---|---|---|---|---|---|---|'];
  let i = 0;
  const shortCls = c.name.replace(/^Carbon\\/, '');
  for (const p of c.magic_properties) {
    const ov = OVERRIDES[shortCls]?.['$' + p.name] || OVERRIDES['*']?.['$' + p.name] || {};
    const writable = p.kind !== 'property-read';
    const ts = ov.ts || `${p.name}(): ${phpTypeToTs(p.type)}${writable ? `; ${p.name}(value: ${phpTypeToTs(p.type)}): this` : ''}  · also get('${p.name}')${writable ? ` / set('${p.name}', v)` : ''}`;
    out.push(`| ${++i} | \`$${esc(p.name)}\` | ${p.kind} | \`${esc(p.type)}\` | ${esc(p.description) || '—'} | \`${esc(ts)}\` | **${ov.level || LEVEL.ADAPTED}** | ${esc(ov.notes || (writable ? 'PHP magic property → TS method pair (D-04). Writing on CarbonImmutable throws ImmutableError, as PHP throws ImmutableException.' : 'PHP read-only magic property → TS zero-arg method (D-04).'))} |`);
  }
  for (const p of c.public_properties) {
    const ov = OVERRIDES[shortCls]?.['$' + p.name] || {};
    out.push(`| ${++i} | \`$${esc(p.name)}\` | public${p.readonly ? ' readonly' : ''} | \`${esc(p.type || 'mixed')}\` | declared in ${esc(p.declared_in)} | \`${esc(ov.ts || p.name)}\` | **${ov.level || LEVEL.ADAPTED}** | ${esc(ov.notes || '—')} |`);
  }
  return out.join('\n');
}

function renderConstants(c) {
  if (!c.constants.length && !c.enum_cases.length) return '';
  const out = ['', '### Constants / enum cases', '', '| Name | Value | Declared in | TS |', '|---|---|---|---|'];
  for (const k of c.enum_cases) out.push(`| \`${k.name}\` (case) | \`${esc(JSON.stringify(k.value))}\` | enum | \`${c.name.replace(/^Carbon\\/, '')}.${k.name}\` |`);
  for (const k of c.constants) out.push(`| \`${k.name}\` | \`${esc(JSON.stringify(k.value)).slice(0, 120)}\` | ${esc(k.declared_in)} | \`static readonly ${k.name}\` |`);
  return out.join('\n');
}

function summarise(rows) {
  const by = {};
  for (const r of rows) by[r.level] = (by[r.level] || 0) + 1;
  return Object.entries(by).map(([k, v]) => `${k}: ${v}`).join(' · ');
}

// ---------------------------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------------------------
const DOCS = [
  { file: 'Carbon.md', title: 'Carbon, CarbonImmutable, CarbonInterface', primary: 'Carbon\\CarbonImmutable', also: ['Carbon\\Carbon', 'Carbon\\CarbonInterface'] },
  { file: 'CarbonInterval.md', title: 'CarbonInterval', primary: 'Carbon\\CarbonInterval' },
  { file: 'CarbonPeriod.md', title: 'CarbonPeriod, CarbonPeriodImmutable', primary: 'Carbon\\CarbonPeriod', also: ['Carbon\\CarbonPeriodImmutable'] },
  { file: 'CarbonTimeZone.md', title: 'CarbonTimeZone', primary: 'Carbon\\CarbonTimeZone' },
  { file: 'Factory.md', title: 'Factory, FactoryImmutable', primary: 'Carbon\\FactoryImmutable', also: ['Carbon\\Factory'] },
  { file: 'Translator.md', title: 'Translator', primary: 'Carbon\\Translator' },
  { file: 'Language.md', title: 'Language', primary: 'Carbon\\Language' },
  { file: 'Enums.md', title: 'WeekDay, Month, Unit enums', primaries: ['Carbon\\WeekDay', 'Carbon\\Month', 'Carbon\\Unit'] },
  { file: 'PHP-native-inherited.md', title: 'PHP native DateTime / DateTimeImmutable / DateTimeZone / DateInterval / DatePeriod', primaries: ['DateTime', 'DateTimeImmutable', 'DateTimeZone', 'DateInterval', 'DatePeriod'] },
];

mkdirSync(join(ROOT, 'docs/api-inventory'), { recursive: true });
mkdirSync(join(ROOT, 'specification'), { recursive: true });

const machine = { carbon_version: dump.carbon_version, php_version: dump.php_version, tzdb_version: dump.tzdb_version, generated_from: 'tools/carbon-reference/api-dump.json', classes: {} };
const indexLines = [];
let grand = 0;

for (const doc of DOCS) {
  const primaries = doc.primaries || [doc.primary];
  const parts = [`# API inventory — ${doc.title}`, '',
    `> Generated by \`tools/inventory/generate-inventory.mjs\` from Reflection of **nesbot/carbon ${dump.carbon_version}** (PHP ${dump.php_version}, tzdb ${dump.tzdb_version}). Do not edit by hand: change \`overrides.mjs\` and regenerate.`,
    '', 'Legend for **Reproducible**: Exact · Adapted · Partial · Replaced · Omitted — defined in [API-COMPATIBILITY.md §2](../../API-COMPATIBILITY.md#2-reproducibility-levels).', ''];
  if (CLASS_OVERRIDES[doc.file]) parts.push(CLASS_OVERRIDES[doc.file], '');
  for (const cls of primaries) {
    const c = dump.classes[cls];
    const rows = buildRows(cls);
    grand += rows.length + c.magic_properties.length + c.public_properties.length;
    machine.classes[cls] = { rows, properties: c.magic_properties, public_properties: c.public_properties, constants: c.constants, enum_cases: c.enum_cases };
    parts.push(`## ${cls}`, '',
      `- Kind: ${c.kind}${c.parent ? ` · extends \`${c.parent}\`` : ''}${c.interfaces.length ? ` · implements ${c.interfaces.map((i) => '`' + i + '`').join(', ')}` : ''}`,
      c.traits.length ? `- Traits: ${c.traits.map((t) => '`' + t.replace(/^Carbon\\Traits\\/, '') + '`').join(', ')}` : '',
      `- Members: **${rows.length} methods** (${rows.filter((r) => r.source.startsWith('magic')).length} magic via \`__call\`/\`__callStatic\`), ${c.magic_properties.length} magic properties, ${c.public_properties.length} public properties, ${c.constants.length} constants`,
      `- Reproducibility: ${summarise(rows)}`, '', '### Methods', '', renderTable(rows), renderProps(c), renderConstants(c), '');
    indexLines.push(`| ${cls} | [${doc.file}](docs/api-inventory/${doc.file}) | ${rows.length} | ${c.magic_properties.length + c.public_properties.length} | ${c.constants.length + c.enum_cases.length} | ${summarise(rows)} |`);
  }
  for (const cls of doc.also || []) {
    const c = dump.classes[cls];
    const rows = buildRows(cls);
    machine.classes[cls] = { rows, properties: c.magic_properties, public_properties: c.public_properties, constants: c.constants };
    const primaryNames = new Set(buildRows(primaries[0]).map((r) => (r.static ? '::' : '') + r.name));
    const extra = rows.filter((r) => !primaryNames.has((r.static ? '::' : '') + r.name));
    const missing = [...primaryNames].filter((n) => !rows.some((r) => (r.static ? '::' : '') + r.name === n));
    parts.push(`## ${cls}`, '',
      `Same member set as \`${primaries[0]}\` (${rows.length} methods) except as listed below. Mutability column above already states the behaviour of both classes.`, '',
      `- Members only in \`${cls}\`: ${extra.length ? extra.map((r) => '`' + (r.static ? '::' : '') + r.name + '`').join(', ') : 'none'}`,
      `- Members only in \`${primaries[0]}\`: ${missing.length ? missing.map((n) => '`' + n + '`').join(', ') : 'none'}`, '');
    if (extra.length) parts.push(renderTable(extra), '');
    indexLines.push(`| ${cls} | [${doc.file}](docs/api-inventory/${doc.file}) | ${rows.length} | ${c.magic_properties.length + c.public_properties.length} | ${c.constants.length} | (see primary) |`);
  }
  writeFileSync(join(ROOT, 'docs/api-inventory', doc.file), parts.join('\n').replace(/\n{3,}/g, '\n\n').replace(/([^\n])\n(#+ |\| # \||> )/g, '$1\n\n$2') + '\n');
}

writeFileSync(join(ROOT, 'specification/api-inventory.json'), JSON.stringify(machine, null, 1));
writeFileSync(join(ROOT, 'docs/api-inventory/INDEX.md'), [
  '# API inventory index', '',
  `Generated from nesbot/carbon ${dump.carbon_version}. ${grand} member entries in primary tables (methods + properties).`, '',
  '| Class | Document | Methods | Properties | Constants/cases | Reproducibility (methods) |', '|---|---|---|---|---|---|', ...indexLines, ''].join('\n'));
console.log(`OK: ${grand} primary member entries written.`);

/**
 * Carbon 3 enums: WeekDay, Month, Unit, OverflowMode.
 *
 * PHP backed enums become classes with frozen singleton cases (`WeekDay.Monday`), exposing the
 * same `name` / `value` and the PHP enum helpers (`cases`, `from`, `tryFrom`) plus Carbon's own
 * static helpers. Instance helpers that need the date classes (`next`, `locale`, `ofTheYear`,
 * `interval`, `toPeriod`, `fromName`) are attached by the modules that own those features, so
 * this module has no dependency on them.
 */
import { pinClassName } from '../core/classNames.js';
import { ValueError } from '../errors/index.js';

abstract class BackedEnum<V extends string | number> {
  protected constructor(
    readonly name: string,
    readonly value: V,
  ) {}

  toString(): string {
    return this.name;
  }

  toJSON(): V {
    return this.value;
  }
}

function makeFrom<E extends BackedEnum<V>, V extends string | number>(label: string, cases: readonly E[]) {
  const byValue = new Map<V, E>(cases.map((c) => [c.value, c]));
  return {
    from(value: V): E {
      const found = byValue.get(value);
      if (found === undefined) {
        throw new ValueError(`${JSON.stringify(value)} is not a valid backing value for enum ${label}`);
      }
      return found;
    },
    tryFrom(value: V): E | null {
      return byValue.get(value) ?? null;
    },
  };
}

// ---------------------------------------------------------------------------------------------

export type WeekDayName = 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

export class WeekDay extends BackedEnum<number> {
  declare readonly name: WeekDayName;
  static readonly Sunday = new WeekDay('Sunday', 0);
  static readonly Monday = new WeekDay('Monday', 1);
  static readonly Tuesday = new WeekDay('Tuesday', 2);
  static readonly Wednesday = new WeekDay('Wednesday', 3);
  static readonly Thursday = new WeekDay('Thursday', 4);
  static readonly Friday = new WeekDay('Friday', 5);
  static readonly Saturday = new WeekDay('Saturday', 6);

  private constructor(name: WeekDayName, value: number) {
    super(name, value);
    Object.freeze(this);
  }

  static cases(): WeekDay[] {
    return [WeekDay.Sunday, WeekDay.Monday, WeekDay.Tuesday, WeekDay.Wednesday, WeekDay.Thursday, WeekDay.Friday, WeekDay.Saturday];
  }

  static from(value: number): WeekDay {
    return weekDayLookup.from(value);
  }

  static tryFrom(value: number): WeekDay | null {
    return weekDayLookup.tryFrom(value);
  }

  /** Carbon `WeekDay::int()`: enum → int, int/null passthrough. */
  static int(value: WeekDay | number | null | undefined): number | null {
    if (value === undefined || value === null) return null;
    return value instanceof WeekDay ? value.value : value;
  }

  /** Carbon `WeekDay::fromNumber()`: wraps any integer into 0..6. */
  static fromNumber(number: number): WeekDay {
    const day = number % 7;
    return WeekDay.from(day < 0 ? day + 7 : day);
  }
}
const weekDayLookup = makeFrom<WeekDay, number>('Carbon\\WeekDay', WeekDay.cases());

// ---------------------------------------------------------------------------------------------

export type MonthName =
  | 'January' | 'February' | 'March' | 'April' | 'May' | 'June'
  | 'July' | 'August' | 'September' | 'October' | 'November' | 'December';

export class Month extends BackedEnum<number> {
  declare readonly name: MonthName;
  static readonly January = new Month('January', 1);
  static readonly February = new Month('February', 2);
  static readonly March = new Month('March', 3);
  static readonly April = new Month('April', 4);
  static readonly May = new Month('May', 5);
  static readonly June = new Month('June', 6);
  static readonly July = new Month('July', 7);
  static readonly August = new Month('August', 8);
  static readonly September = new Month('September', 9);
  static readonly October = new Month('October', 10);
  static readonly November = new Month('November', 11);
  static readonly December = new Month('December', 12);

  private constructor(name: MonthName, value: number) {
    super(name, value);
    Object.freeze(this);
  }

  static cases(): Month[] {
    return [
      Month.January, Month.February, Month.March, Month.April, Month.May, Month.June,
      Month.July, Month.August, Month.September, Month.October, Month.November, Month.December,
    ];
  }

  static from(value: number): Month {
    return monthLookup.from(value);
  }

  static tryFrom(value: number): Month | null {
    return monthLookup.tryFrom(value);
  }

  static int(value: Month | number | null | undefined): number | null {
    if (value === undefined || value === null) return null;
    return value instanceof Month ? value.value : value;
  }

  /** Carbon `Month::fromNumber()`: wraps any integer into 1..12. */
  static fromNumber(number: number): Month {
    let month = number % 12;
    if (month < 1) month += 12;
    return Month.from(month);
  }
}
const monthLookup = makeFrom<Month, number>('Carbon\\Month', Month.cases());

// ---------------------------------------------------------------------------------------------

export type UnitName =
  | 'microsecond' | 'millisecond' | 'second' | 'minute' | 'hour' | 'day' | 'week'
  | 'month' | 'quarter' | 'year' | 'decade' | 'century' | 'millennium';

export class Unit extends BackedEnum<UnitName> {
  static readonly Microsecond = new Unit('Microsecond', 'microsecond');
  static readonly Millisecond = new Unit('Millisecond', 'millisecond');
  static readonly Second = new Unit('Second', 'second');
  static readonly Minute = new Unit('Minute', 'minute');
  static readonly Hour = new Unit('Hour', 'hour');
  static readonly Day = new Unit('Day', 'day');
  static readonly Week = new Unit('Week', 'week');
  static readonly Month = new Unit('Month', 'month');
  static readonly Quarter = new Unit('Quarter', 'quarter');
  static readonly Year = new Unit('Year', 'year');
  static readonly Decade = new Unit('Decade', 'decade');
  static readonly Century = new Unit('Century', 'century');
  static readonly Millennium = new Unit('Millennium', 'millennium');

  private constructor(name: string, value: UnitName) {
    super(name, value);
    Object.freeze(this);
  }

  static cases(): Unit[] {
    return [
      Unit.Microsecond, Unit.Millisecond, Unit.Second, Unit.Minute, Unit.Hour, Unit.Day, Unit.Week,
      Unit.Month, Unit.Quarter, Unit.Year, Unit.Decade, Unit.Century, Unit.Millennium,
    ];
  }

  static from(value: UnitName): Unit {
    return unitLookup.from(value);
  }

  static tryFrom(value: string): Unit | null {
    return unitLookup.tryFrom(value as UnitName);
  }

  /** Carbon `Unit::toName()`. */
  static toName(unit: Unit | string): string {
    return unit instanceof Unit ? unit.value : unit;
  }

  /** Carbon `Unit::toNameIfUnit()`. */
  static toNameIfUnit<T>(unit: T): T | string {
    return unit instanceof Unit ? unit.value : unit;
  }
}
const unitLookup = makeFrom<Unit, UnitName>('Carbon\\Unit', Unit.cases());

// ---------------------------------------------------------------------------------------------

/** Carbon 3 `OverflowMode` (pure enum, no backing value). */
export class OverflowMode {
  static readonly AnchorDay = new OverflowMode('AnchorDay');
  static readonly NoOverflow = new OverflowMode('NoOverflow');
  static readonly Overflow = new OverflowMode('Overflow');

  private constructor(readonly name: 'AnchorDay' | 'NoOverflow' | 'Overflow') {
    Object.freeze(this);
  }

  static cases(): OverflowMode[] {
    return [OverflowMode.AnchorDay, OverflowMode.NoOverflow, OverflowMode.Overflow];
  }

  toString(): string {
    return this.name;
  }
}

/** Accepted wherever Carbon accepts a unit. */
export type UnitInput = Unit | string;

pinClassName(WeekDay, 'WeekDay');
pinClassName(Month, 'Month');
pinClassName(Unit, 'Unit');
pinClassName(OverflowMode, 'OverflowMode');

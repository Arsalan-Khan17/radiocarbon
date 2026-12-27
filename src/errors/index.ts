import { pinClassName } from '../core/classNames.js';

/**
 * Error hierarchy (TECHNICAL-DECISIONS D-19).
 *
 * Every Carbon 3.16.1 exception class (src/Carbon/Exceptions, 31 classes) maps to one TS error
 * class named `…Error`. Each carries a stable `code` so other language ports can map them.
 * `carbonExceptionName` records the PHP class it mirrors, used by the compatibility test runner.
 */
export class CarbonError extends Error {
  readonly code: string = 'CARBON_ERROR';
  readonly carbonExceptionName: string = 'Exception';

  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

pinClassName(CarbonError, 'CarbonError');

function define(name: string, code: string, carbonName: string, parent: typeof CarbonError = CarbonError) {
  const cls = class extends parent {
    override readonly code = code;
    override readonly carbonExceptionName = carbonName;
  };
  Object.defineProperty(cls, 'name', { value: name });
  return cls;
}

// Generic bases (Carbon: InvalidArgumentException, RuntimeException, BadMethodCallException)
export const InvalidArgumentError = define('InvalidArgumentError', 'INVALID_ARGUMENT', 'InvalidArgumentException');
export type InvalidArgumentError = InstanceType<typeof InvalidArgumentError>;
export const RuntimeError = define('RuntimeError', 'RUNTIME', 'RuntimeException');
export type RuntimeError = InstanceType<typeof RuntimeError>;
export const BadMethodCallError = define('BadMethodCallError', 'BAD_METHOD_CALL', 'BadMethodCallException');
export type BadMethodCallError = InstanceType<typeof BadMethodCallError>;

export const BadComparisonUnitError = define('BadComparisonUnitError', 'BAD_COMPARISON_UNIT', 'BadComparisonUnitException', InvalidArgumentError);
export const BadFluentConstructorError = define('BadFluentConstructorError', 'BAD_FLUENT_CONSTRUCTOR', 'BadFluentConstructorException', BadMethodCallError);
export const BadFluentSetterError = define('BadFluentSetterError', 'BAD_FLUENT_SETTER', 'BadFluentSetterException', BadMethodCallError);
export const EndlessPeriodError = define('EndlessPeriodError', 'ENDLESS_PERIOD', 'EndLessPeriodException', RuntimeError);
export const ImmutableError = define('ImmutableError', 'IMMUTABLE', 'ImmutableException', RuntimeError);
export const InvalidCastError = define('InvalidCastError', 'INVALID_CAST', 'InvalidCastException', InvalidArgumentError);
export const InvalidDateError = define('InvalidDateError', 'INVALID_DATE', 'InvalidDateException', InvalidArgumentError);
export const InvalidFormatError = define('InvalidFormatError', 'INVALID_FORMAT', 'InvalidFormatException', InvalidArgumentError);
export const InvalidIntervalError = define('InvalidIntervalError', 'INVALID_INTERVAL', 'InvalidIntervalException', InvalidArgumentError);
export const InvalidPeriodDateError = define('InvalidPeriodDateError', 'INVALID_PERIOD', 'InvalidPeriodDateException', InvalidArgumentError);
export const InvalidPeriodParameterError = define('InvalidPeriodParameterError', 'INVALID_PERIOD', 'InvalidPeriodParameterException', InvalidArgumentError);
export const InvalidTimeZoneError = define('InvalidTimeZoneError', 'INVALID_TIMEZONE', 'InvalidTimeZoneException', InvalidArgumentError);
export const InvalidTypeError = define('InvalidTypeError', 'INVALID_TYPE', 'InvalidTypeException', InvalidArgumentError);
export const NotACarbonClassError = define('NotACarbonClassError', 'NOT_A_CARBON_CLASS', 'NotACarbonClassException', InvalidArgumentError);
export const NotAPeriodError = define('NotAPeriodError', 'NOT_A_PERIOD', 'NotAPeriodException', InvalidArgumentError);
export const NotLocaleAwareError = define('NotLocaleAwareError', 'NOT_LOCALE_AWARE', 'NotLocaleAwareException', InvalidArgumentError);
export const OutOfRangeError = define('OutOfRangeError', 'OUT_OF_RANGE', 'OutOfRangeException', InvalidArgumentError);
export const ParseError = define('ParseError', 'PARSE_ERROR', 'ParseErrorException', InvalidArgumentError);
export const PeriodFilterSafetyError = define('PeriodFilterSafetyError', 'PERIOD_FILTER_SAFETY', 'PeriodFilterSafetyException', RuntimeError);
export const UnitError = define('UnitError', 'UNIT', 'UnitException', InvalidArgumentError);
export const UnitNotConfiguredError = define('UnitNotConfiguredError', 'UNIT_NOT_CONFIGURED', 'UnitNotConfiguredException', UnitError);
export const UnknownGetterError = define('UnknownGetterError', 'UNKNOWN_GETTER', 'UnknownGetterException', InvalidArgumentError);
export const UnknownMethodError = define('UnknownMethodError', 'UNKNOWN_METHOD', 'UnknownMethodException', BadMethodCallError);
export const UnknownSetterError = define('UnknownSetterError', 'UNKNOWN_SETTER', 'UnknownSetterException', InvalidArgumentError);
export const UnknownUnitError = define('UnknownUnitError', 'UNKNOWN_UNIT', 'UnknownUnitException', InvalidArgumentError);
// PHP's native DateMalformedIntervalStringException (new DateInterval() with a bad spec, PHP ≥ 8.3)
export const DateMalformedIntervalStringError = define('DateMalformedIntervalStringError', 'DATE_MALFORMED_INTERVAL', 'DateMalformedIntervalStringException', InvalidIntervalError);
export type DateMalformedIntervalStringError = InstanceType<typeof DateMalformedIntervalStringError>;
// PHP's native ValueError (BackedEnum::from() with an unknown value); an InvalidArgumentError here
export const ValueError = define('ValueError', 'VALUE', 'ValueError', InvalidArgumentError);
export type ValueError = InstanceType<typeof ValueError>;
export const UnreachableError = define('UnreachableError', 'UNREACHABLE', 'UnreachableException', RuntimeError);
export const UnsupportedUnitError = define('UnsupportedUnitError', 'UNSUPPORTED_UNIT', 'UnsupportedUnitException', UnitError);

// TS-only errors (no Carbon equivalent)
export const UnsupportedOperationError = define('UnsupportedOperationError', 'UNSUPPORTED', 'UnsupportedOperationException');
export const EngineUnavailableError = define('EngineUnavailableError', 'ENGINE_UNAVAILABLE', 'EngineUnavailableException');
export const InvalidLocaleError = define('InvalidLocaleError', 'INVALID_LOCALE', 'InvalidLocaleException', InvalidArgumentError);

// Every error class is also a type (e.g. `catch (e) { (e as InvalidFormatError).code }`)
export type BadComparisonUnitError = InstanceType<typeof BadComparisonUnitError>;
export type BadFluentConstructorError = InstanceType<typeof BadFluentConstructorError>;
export type BadFluentSetterError = InstanceType<typeof BadFluentSetterError>;
export type EndlessPeriodError = InstanceType<typeof EndlessPeriodError>;
export type ImmutableError = InstanceType<typeof ImmutableError>;
export type InvalidCastError = InstanceType<typeof InvalidCastError>;
export type InvalidDateError = InstanceType<typeof InvalidDateError>;
export type InvalidFormatError = InstanceType<typeof InvalidFormatError>;
export type InvalidIntervalError = InstanceType<typeof InvalidIntervalError>;
export type InvalidPeriodDateError = InstanceType<typeof InvalidPeriodDateError>;
export type InvalidPeriodParameterError = InstanceType<typeof InvalidPeriodParameterError>;
export type InvalidTimeZoneError = InstanceType<typeof InvalidTimeZoneError>;
export type InvalidTypeError = InstanceType<typeof InvalidTypeError>;
export type NotACarbonClassError = InstanceType<typeof NotACarbonClassError>;
export type NotAPeriodError = InstanceType<typeof NotAPeriodError>;
export type NotLocaleAwareError = InstanceType<typeof NotLocaleAwareError>;
export type OutOfRangeError = InstanceType<typeof OutOfRangeError>;
export type ParseError = InstanceType<typeof ParseError>;
export type PeriodFilterSafetyError = InstanceType<typeof PeriodFilterSafetyError>;
export type UnitError = InstanceType<typeof UnitError>;
export type UnitNotConfiguredError = InstanceType<typeof UnitNotConfiguredError>;
export type UnknownGetterError = InstanceType<typeof UnknownGetterError>;
export type UnknownMethodError = InstanceType<typeof UnknownMethodError>;
export type UnknownSetterError = InstanceType<typeof UnknownSetterError>;
export type UnknownUnitError = InstanceType<typeof UnknownUnitError>;
export type UnreachableError = InstanceType<typeof UnreachableError>;
export type UnsupportedUnitError = InstanceType<typeof UnsupportedUnitError>;
export type UnsupportedOperationError = InstanceType<typeof UnsupportedOperationError>;
export type EngineUnavailableError = InstanceType<typeof EngineUnavailableError>;
export type InvalidLocaleError = InstanceType<typeof InvalidLocaleError>;

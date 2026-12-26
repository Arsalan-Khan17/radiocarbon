/**
 * Assembles the date classes: method groups are imported for their side effect of augmenting
 * CarbonBase.prototype, in dependency order. Generated magic methods are installed last so that
 * hand-written implementations take precedence.
 */
import '../parsing/construct.js';
import './methods/units.js';
import './methods/arithmetic.js';
import './methods/format.js';
import './methods/comparison.js';
import './methods/difference.js';
import './methods/calendar.js';
import './methods/rounding.js';
import './methods/options.js';
import './methods/intervals.js';
import './methods/periods.js';
import '../enums/helpers.js';
import './methods/localization.js';
import './methods/macros.js';
import './methods/helpers.js';
import '../interval/humans.js';
import '../period/humans.js';
import '../serialization/index.js';
import './methods/magic.js';
// Types only: tsc drops the value imports of this module from the declarations, and with them its
// CarbonBase augmentation (addMonthNoOverflow, isMonday, daysUntil…). A bare import is kept.
import '../generated/magic.js';

export { CarbonBase, type DateInput } from './CarbonBase.js';
export { Carbon } from './Carbon.js';
export { CarbonImmutable } from './CarbonImmutable.js';

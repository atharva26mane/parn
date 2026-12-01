// One signal for every kind of log (water, food, supplement, note, to-do). It is the same event water already
// used, so Home and History refresh and a sync starts after any log.
export { onWaterChanged as onDataChanged, emitWaterChanged as emitDataChanged } from './waterEvents';

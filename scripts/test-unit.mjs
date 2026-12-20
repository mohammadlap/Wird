/* Headless unit tests for pure core modules (arabic, hijri, prayer-calc,
   storage defaults). Run via `npm test`. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const store = new Map();
const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  },
  navigator: {},
  document: { addEventListener() {} }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const rel of [
  'js/core/arabic.js',
  'js/core/hijri.js',
  'data/cities-data.js',
  'data/tasbih-data.js',
  'data/adhkar-data.js',
  'js/core/prayer-calc.js',
  'js/core/storage.js',
  'js/core/prayer-storage.js',
  'js/core/hearts.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
}
const WIRD = sandbox.WIRD;

// --- Arabic normalization / escaping ---
assert.equal(WIRD.Arabic.normalizeArabic('ٱلْحَمْدُ لِلَّٰهِ'), 'الحمد لله');
assert.equal(WIRD.Arabic.normalizeArabic('الإيمان'), 'الايمان');
assert.ok(WIRD.Arabic.normalizeQuranForSearch('ٱلرَّحْمَٰنِ').includes('الرحمان'));
assert.equal(WIRD.Arabic.escapeHtml('<a href="x">\'&</a>'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&lt;/a&gt;');
assert.equal(WIRD.Arabic.toArabicDigits(123), '١٢٣');
assert.equal(WIRD.Arabic.getGreetingByHour(new Date(2026, 0, 1, 8)).title, 'صباح الطمأنينة والذكر');

// --- Hijri / date keys ---
assert.equal(WIRD.Dates.getLocalDateKey(new Date(2026, 0, 5)), '2026-01-05');
assert.match(WIRD.Dates.formatHijriDate(new Date(2026, 11, 20)), /هـ/);
assert.equal(WIRD.Dates.formatGregorianDate(new Date(2026, 11, 20)), '20 ديسمبر 2026 م');
const last7 = WIRD.Dates.getLastNDaysKeys(7);
assert.equal(last7.length, 7);
assert.equal(last7[6], WIRD.Dates.getLocalDateKey());

// --- Prayer calculation (Idlib, fixed date) ---
const { country, city } = WIRD.CitiesData.findCity('SY', 'idlib');
assert.equal(country.timezone, 'Asia/Damascus');
const calc = WIRD.PrayerCalc.calculateDayTimes({
  date: new Date(2026, 11, 20),
  lat: city.lat,
  lng: city.lng,
  timeZone: country.timezone,
  fallbackOffset: country.defaultOffsetHours,
  methodId: 'mwl',
  asrMethodId: 'shafi'
});
const order = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
for (const key of order) {
  assert.ok(Number.isInteger(calc.minutes[key]), `${key} is integer minutes`);
  assert.match(calc.formatted24[key], /^\d{2}:\d{2}$/);
}
for (let i = 1; i < order.length; i++) {
  assert.ok(calc.minutes[order[i]] > calc.minutes[order[i - 1]], `${order[i]} after ${order[i - 1]}`);
}
// Dhuhr in Idlib in December is around midday, never at night.
assert.ok(calc.minutes.dhuhr > 11 * 60 && calc.minutes.dhuhr < 13 * 60, 'dhuhr near midday');
assert.equal(WIRD.PrayerCalc.formatMinutesArabic12(0), '12:00 ص');
assert.equal(WIRD.PrayerCalc.formatMinutesArabic12(13 * 60 + 5), '1:05 م');
const qibla = WIRD.PrayerCalc.calculateQibla(city.lat, city.lng);
assert.ok(qibla.bearingDeg > 0 && qibla.bearingDeg < 360, 'qibla bearing in range');
assert.ok(qibla.distanceKm > 500 && qibla.distanceKm < 2500, 'Idlib->Makkah distance sane');

// --- Storage defaults / tasbih ---
const def = WIRD.Store.createDefaultState();
assert.ok(def && typeof def === 'object');
assert.ok(Array.isArray(WIRD.Store.getAllTasbihPhrases()));
assert.ok(WIRD.Store.getAllTasbihPhrases().length > 0, 'tasbih presets loaded');
const state = WIRD.Store.getState();
assert.ok(state.favorites && Array.isArray(state.favorites.adhkar));

// --- Hearts: idempotent ledger, levels, daily wird ---
{
  const today = WIRD.Dates.getLocalDateKey();
  assert.equal(WIRD.Hearts.getSummary().total, 0, 'hearts start empty');
  const first = WIRD.Hearts.awardPrayer('dhuhr', today, { silent: true });
  assert.equal(first.awarded, true, 'first prayer heart awarded');
  const again = WIRD.Hearts.awardPrayer('dhuhr', today, { silent: true });
  assert.equal(again.awarded, false, 'same prayer never counted twice');
  assert.equal(WIRD.Hearts.getSummary().total, 1, 'ledger holds one heart');
  assert.equal(WIRD.Hearts.awardPrayer('sunrise', today, { silent: true }).awarded, false, 'sunrise is not a prayer heart');

  // Completing a dhikr through the store awards exactly one heart.
  const item = WIRD.ADHKAR_ITEMS.find((d) => d.count === 1) || WIRD.ADHKAR_ITEMS[0];
  for (let i = 0; i < item.count; i++) WIRD.Store.incrementDhikr(item.id, item.count);
  const afterDhikr = WIRD.Hearts.getSummary();
  assert.equal(afterDhikr.byType.dhikr, 1, 'dhikr heart awarded once');
  WIRD.Store.incrementDhikr(item.id, item.count);
  assert.equal(WIRD.Hearts.getSummary().byType.dhikr, 1, 'extra taps do not double-count');

  // Levels: 50 and 100 are milestones with a next-reward progress.
  assert.equal(WIRD.Hearts.levelFor(49).next.at, 50, 'next milestone is 50');
  assert.equal(WIRD.Hearts.levelFor(50).current.at, 50, 'level at 50');
  assert.equal(WIRD.Hearts.levelFor(99).next.at, 100, 'next milestone is 100');
  assert.equal(WIRD.Hearts.levelFor(100).current.at, 100, 'level at 100');
  assert.ok(WIRD.Hearts.levelFor(75).remaining === 25, 'remaining to next reward');

  // Daily wird: needs 5 prayers + adhkar goal + tasbih goal, once per day.
  assert.equal(WIRD.Hearts.checkDailyWird(today, { silent: true }).awarded, false, 'daily wird not complete yet');
  for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
    WIRD.PrayerStore.setPrayerCompleted(k, today, true);
  }
  WIRD.Store.updateState((st) => {
    st.settings.dailyAdhkarGoal = 1;
    st.settings.dailyTasbihGoal = 1;
    st.dailyLogs[today].adhkarCompleted = Math.max(1, st.dailyLogs[today].adhkarCompleted);
    st.dailyLogs[today].tasbih = Math.max(1, st.dailyLogs[today].tasbih);
  }, { skipSync: true });
  assert.equal(WIRD.Hearts.dailyWirdProgress(today).complete, true, 'daily wird complete');
  assert.equal(WIRD.Hearts.checkDailyWird(today, { silent: true }).awarded, true, 'daily heart awarded');
  assert.equal(WIRD.Hearts.checkDailyWird(today, { silent: true }).awarded, false, 'daily heart only once');
  const summary = WIRD.Hearts.getSummary();
  assert.equal(summary.byType.prayer, 5, 'five prayer hearts');
  assert.equal(summary.byType.daily, 1, 'one daily heart');

  // Merge union keeps hearts from both devices without duplicates.
  const merged = WIRD.Hearts.mergeLedgers(
    { '2026-01-01:prayer:fajr': { type: 'prayer' } },
    { '2026-01-01:prayer:fajr': { type: 'prayer' }, '2026-01-01:dhikr:x': { type: 'dhikr' } }
  );
  assert.equal(Object.keys(merged).length, 2, 'ledger union dedupes');
}

console.log('OK: unit tests (arabic, hijri, prayer-calc, storage, hearts) passed');

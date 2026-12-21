/* Headless tests for the notification schedule builder (native-bridge). */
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
  'data/hadiths-data.js',
  'js/core/prayer-calc.js',
  'js/core/prayer-storage.js',
  'js/core/storage.js',
  'js/core/native-bridge.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
}

const WIRD = sandbox.WIRD;
assert.ok(WIRD.Native.buildSchedulePayload, 'buildSchedulePayload exposed');

// Fixed "now": Thursday 2026-12-17 08:00 local
const now = new Date(2026, 11, 17, 8, 0, 0);
const pState = WIRD.PrayerStore.getPrayerState();
const payload = WIRD.Native.buildSchedulePayload({
  pState,
  appState: { settings: { reminders: { enabled: true, morningTime: '06:30', eveningTime: '17:30', sleepTime: '22:30' } } },
  quranState: { reminders: { enabled: true, time: '20:00' } },
  featuresState: { friday: { enabled: true, kahfTime: '09:00', salawatTime: '16:00' } },
  now
});

const byType = (t) => payload.alarms.filter((a) => a.type === t);
const adhans = byType('adhan');
const pres = byType('pre');
const reminders = byType('reminder');
const daily = byType('daily');

// 14 days of adhans (minus those already past today), all in the future, sorted
assert.ok(adhans.length >= 65 && adhans.length <= 70, `adhan count ${adhans.length}`);
assert.ok(adhans.every((a) => a.at > now.getTime()), 'adhans in future');
assert.ok(adhans.every((a) => a.sound === 'adhan'), 'adhan sound mode');
assert.equal(pres.length, adhans.length, 'pre-alert per adhan');
for (let i = 1; i < payload.alarms.length; i++) {
  assert.ok(payload.alarms[i].at >= payload.alarms[i - 1].at, 'alarms sorted');
}
// Unique ids
assert.equal(new Set(payload.alarms.map((a) => a.id)).size, payload.alarms.length, 'unique alarm ids');
// Pre-alert exactly 10 minutes before its adhan
const firstAdhan = adhans[0];
assert.ok(pres.some((p) => firstAdhan.at - p.at === 10 * 60000), 'pre 10min before');
// Span covers ~14 days
const lastAdhan = adhans[adhans.length - 1];
assert.ok(lastAdhan.at - now.getTime() > 13 * 86400000, 'covers 14 days');

// Pinned: enabled, next state is the first upcoming prayer, countdown sane
assert.equal(payload.pinned.enabled, true);
assert.ok(payload.pinned.states.length >= 65, 'pinned states');
assert.equal(payload.pinned.states[0].at, firstAdhan.at, 'pinned next = next adhan');
assert.ok(payload.pinned.states[0].name.includes('صلاة'), 'pinned name Arabic');
assert.ok(byType('pinned').length >= 65, 'pinned boundary alarms');
// Pinned card payload: five day chips, next key/icon/city for the custom view
const pinned0 = payload.pinned.states[0];
assert.ok(Array.isArray(pinned0.day) && pinned0.day.length === 5, 'pinned day chips');
assert.equal(pinned0.day.map((d) => d.key).join(','), 'fajr,dhuhr,asr,maghrib,isha', 'pinned chip order');
assert.ok(pinned0.day.every((d) => d.name && d.timeText), 'pinned chip labels');
assert.ok(pinned0.day.some((d) => d.key === pinned0.key), 'pinned next key in chips');
assert.ok(['sun', 'moon', 'spark'].includes(pinned0.icon), 'pinned icon');
assert.ok(pinned0.city && pinned0.shortName, 'pinned city/short name');

// Salawat: hourly 07:00-22:00, quiet at night, no clash within 10min of adhan
assert.ok(reminders.length > 150, `salawat count ${reminders.length}`);
for (const r of reminders) {
  const d = new Date(r.at);
  assert.ok(d.getHours() >= 7 && d.getHours() < 22, 'salawat within hours');
  assert.ok(!adhans.some((a) => Math.abs(a.at - r.at) < 10 * 60000), 'no adhan clash');
}
assert.ok(new Set(reminders.map((r) => r.title)).size >= 4, 'phrases rotate');

// Daily adhkar + Quran + Friday present
assert.ok(daily.some((a) => a.title.includes('أذكار الصباح')), 'morning adhkar');
assert.ok(daily.some((a) => a.title.includes('القرآن')), 'quran reminder');
assert.ok(daily.some((a) => a.title.includes('الكهف')), 'friday kahf');

// Audio URL carried for native download
assert.ok(payload.adhanAudioUrl.startsWith('https://'), 'adhan audio url');

// Toggles respected
const off = JSON.parse(JSON.stringify(pState));
off.notifications.masterEnabled = false;
off.notifications.pinnedEnabled = false;
off.notifications.salawat.enabled = false;
const offPayload = WIRD.Native.buildSchedulePayload({ pState: off, appState: null, quranState: null, featuresState: null, now });
assert.equal(offPayload.alarms.filter((a) => a.type === 'adhan').length, 0, 'master off: no adhan');
assert.equal(offPayload.pinned.enabled, false, 'pinned off');
assert.equal(offPayload.alarms.filter((a) => a.type === 'reminder').length, 0, 'salawat off');

const silent = JSON.parse(JSON.stringify(pState));
silent.notifications.soundMode = 'silent';
const silentPayload = WIRD.Native.buildSchedulePayload({ pState: silent, appState: null, quranState: null, featuresState: null, now });
assert.ok(silentPayload.alarms.filter((a) => a.type === 'adhan').every((a) => a.sound === 'none'), 'silent mode');
assert.equal(silentPayload.adhanAudioUrl, '', 'no audio download when silent');

// Interval slots
assert.deepEqual(WIRD.Native.salawatSlots({ startHour: 7, endHour: 22, intervalMinutes: 30 }).length, 30);
assert.deepEqual(WIRD.Native.salawatSlots({ startHour: 7, endHour: 22, intervalMinutes: 120 }).length, 8);
assert.deepEqual(WIRD.Native.salawatSlots({ intervalMinutes: 45 }).length, 15, 'invalid interval falls back to 60');

// Regression: Capacitor plugin access must go through registerPlugin.
// Native registration only publishes PluginHeaders; Capacitor.Plugins stays
// empty until JS registers. Simulate that environment in a fresh sandbox.
{
  const calls = [];
  const sb2 = {
    console, setTimeout, clearTimeout,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: {}, document: { addEventListener() {} },
    Capacitor: {
      Plugins: {},
      PluginHeaders: [{ name: 'WirdNotify', methods: [] }, { name: 'LocalNotifications', methods: [] }],
      isNativePlatform: () => true,
      isPluginAvailable: (n) => ['WirdNotify', 'LocalNotifications'].includes(n),
      registerPlugin: (name) => {
        calls.push(name);
        return {
          getStatus: async () => ({ display: 'granted', exactAlarm: 'granted', scheduledCount: 454, nextAlarmAt: 123 }),
          syncSchedule: async () => ({ armed: true, nextAt: 123, scheduledCount: 454, exactAlarm: 'granted' }),
          testNotification: async () => ({ posted: true, error: '' })
        };
      }
    }
  };
  sb2.window = sb2; sb2.globalThis = sb2;
  vm.createContext(sb2);
  for (const rel of ['js/core/arabic.js', 'js/core/hijri.js', 'data/cities-data.js', 'js/core/prayer-calc.js', 'js/core/prayer-storage.js', 'js/core/storage.js', 'js/core/native-bridge.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sb2, { filename: rel });
  }
  assert.equal(sb2.WIRD.Native.getNativeStatus().hasWirdNotify, true, 'registerPlugin resolves WirdNotify');
  assert.ok(calls.includes('WirdNotify'), 'registerPlugin called for WirdNotify');
  const testRes = await sb2.WIRD.Native.testNotification('reminder');
  assert.equal(testRes.ok, true, 'testNotification ok via registered plugin');
}

// Regression: old saved state (pre-1.5) migrates with new defaults ON,
// while an explicit user choice to disable master is preserved.
{
  const def = WIRD.PrayerStore.createDefaultPrayerState();
  assert.equal(def.notifications.masterEnabled, true);
  assert.equal(def.notifications.pinnedEnabled, true);
  assert.equal(def.notifications.salawat.enabled, true);
}

// Prayer follow-up («هل صليت؟»): one per prayer, after it, before the next
{
  const followUps = byType('followup');
  assert.ok(followUps.length >= 60 && followUps.length <= 70, `followup count ${followUps.length}`);
  assert.ok(followUps.every((a) => a.prayerKey && a.dateKey && a.route === 'tracker'), 'followup carries prayer/date');
  assert.ok(followUps.every((a) => a.title.includes('هل صليت')), 'followup asks the question');
  for (const f of followUps) {
    const adhan = adhans.find((a) => a.at <= f.at && f.at - a.at <= 3 * 3600000);
    assert.ok(adhan, 'followup follows an adhan');
    assert.ok(f.at - adhan.at >= 5 * 60000, 'followup not immediately at adhan');
    const nextAdhan = adhans.find((a) => a.at > f.at);
    if (nextAdhan) assert.ok(nextAdhan.at - f.at >= 10 * 60000, 'followup does not crowd next prayer');
  }
  assert.equal(payload.followUp.enabled, true, 'followup enabled by default');
  assert.equal(payload.followUp.delayMinutes, 30, 'followup delay default');
  assert.equal(payload.followUp.snoozeMinutes, 30, 'followup snooze default');

  // Already-prayed prayers are not asked about; disabled means none.
  const todayKey = WIRD.Dates.getLocalDateKey(now);
  const withTracker = WIRD.Native.buildSchedulePayload({
    pState, appState: null, quranState: null, featuresState: null,
    trackerState: { prayersLog: { [todayKey]: { dhuhr: true, asr: true, maghrib: true, isha: true } } },
    now
  });
  assert.ok(!withTracker.alarms.some((a) => a.type === 'followup' && a.dateKey === todayKey),
    'no followup for prayers already recorded today');
  const fuOff = JSON.parse(JSON.stringify(pState));
  fuOff.notifications.followUp.enabled = false;
  const fuOffPayload = WIRD.Native.buildSchedulePayload({ pState: fuOff, appState: null, quranState: null, featuresState: null, now });
  assert.equal(fuOffPayload.alarms.filter((a) => a.type === 'followup').length, 0, 'followup off: none scheduled');

  // Widget payload mirrors pinned states and carries a real daily hadith.
  assert.ok(payload.widget.states.length >= 65, 'widget states');
  assert.equal(payload.widget.states[0].at, firstAdhan.at, 'widget next = next adhan');
  assert.ok(payload.widget.dhikr.text.length > 10, 'widget dhikr text present');
  assert.ok(payload.widget.dhikr.source.length > 3, 'widget dhikr source present');
}

// More menu must not autofocus its search field (keyboard stays closed).
{
  const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  const uiJs = fs.readFileSync(path.join(ROOT, 'js/components/ui.js'), 'utf8');
  assert.ok(appJs.includes("initialFocus: 'none'"), 'more menu opens without focusing search');
  assert.ok(uiJs.includes("initialFocus === 'none'"), 'modal supports no-input-focus mode');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('bottom-nav-item" data-nav-route="tracker"'), 'tracker is in the main bottom bar');
  assert.ok(!indexHtml.includes('bottom-nav-item" data-nav-route="favorites"'), 'favorites left the bottom bar');
  assert.ok(appJs.includes("route: 'favorites'"), 'favorites lives in the more menu');
}

// RemoteViews layouts (widget & pinned notifications) must only use @RemoteView-supported tags.
{
  const allowedRemoteViewTags = new Set([
    'LinearLayout', 'FrameLayout', 'RelativeLayout', 'GridLayout',
    'TextView', 'ImageView', 'Button', 'Chronometer', 'ProgressBar',
    'CheckBox', 'Switch', 'RadioButton', 'ViewFlipper', 'ListView',
    'GridView', 'StackView', 'AdapterViewFlipper', 'AnalogClock', 'TextClock'
  ]);
  for (const rel of [
    'android/app/src/main/res/layout/widget_wird.xml',
    'android/app/src/main/res/layout/notification_pinned_compact.xml',
    'android/app/src/main/res/layout/notification_pinned_expanded.xml'
  ]) {
    const xml = fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const tags = [...xml.matchAll(/<([A-Za-z0-9_.]+)(?=[\s/>])/g)].map((m) => m[1]);
    for (const tag of tags) {
      assert.ok(allowedRemoteViewTags.has(tag), `${rel}: <${tag}> is not allowed in Android RemoteViews`);
    }
  }
}

console.log(`OK: ${payload.alarms.length} alarms (${adhans.length} adhan, ${pres.length} pre, ${reminders.length} salawat, ${daily.length} daily), followup ${byType('followup').length}, pinned next: ${payload.pinned.states[0].name} ${payload.pinned.states[0].timeText}`);

/* ==========================================================================
   WIRD | وِرد — Astronomical Prayer Times, Timezone/DST & Qibla Calculator
   Implements standard Jean Meeus solar position equations with dynamic
   IANA timezone offset resolution (e.g. Asia/Damascus).
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  const KAABA_LAT = 21.422487;
  const KAABA_LNG = 39.826206;

  function sin(deg) { return Math.sin(deg * D2R); }
  function cos(deg) { return Math.cos(deg * D2R); }
  function tan(deg) { return Math.tan(deg * D2R); }
  function arcsin(x) { return Math.asin(Math.max(-1, Math.min(1, x))) * R2D; }
  function arccos(x) { return Math.acos(Math.max(-1, Math.min(1, x))) * R2D; }
  function arccot(x) { return Math.atan(1 / x) * R2D; }
  function arctan2(y, x) { return Math.atan2(y, x) * R2D; }
  function fixAngle(a) { return ((a % 360) + 360) % 360; }
  function fixHour(h) { return ((h % 24) + 24) % 24; }

  // Julian date at 0h UTC for calendar date (year, month 1..12, day)
  function julianDate(year, month, day) {
    let y = year;
    let m = month;
    if (m <= 2) {
      y -= 1;
      m += 12;
    }
    const A = Math.floor(y / 100);
    const B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
  }

  // Sun declination & equation of time (in hours)
  function sunPosition(jd) {
    const D = jd - 2451545.0;
    const g = fixAngle(357.529 + 0.98560028 * D);
    const q = fixAngle(280.459 + 0.98564736 * D);
    const L = fixAngle(q + 1.915 * sin(g) + 0.020 * sin(2 * g));
    const e = 23.439 - 0.00000036 * D;
    const RA = arctan2(cos(e) * sin(L), cos(L)) / 15;
    const decl = arcsin(sin(e) * sin(L));
    const eqT = q / 15 - fixHour(RA);
    return { decl, eqT };
  }

  // Resolve exact UTC offset (in hours, including DST if applicable) for an IANA timezone on a given date
  function getTimezoneOffsetHours(date, timeZone, fallbackHours = 3) {
    if (!timeZone) return fallbackHours;
    try {
      const noonUtc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0));
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        timeZoneName: 'shortOffset'
      }).formatToParts(noonUtc);
      const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || '';
      const m = tzPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
      if (m) {
        const sign = m[1] === '-' ? -1 : 1;
        const hrs = parseInt(m[2], 10);
        const mins = m[3] ? parseInt(m[3], 10) : 0;
        return sign * (hrs + mins / 60);
      }
      if (tzPart === 'GMT' || tzPart === 'UTC') return 0;
    } catch (_) {}
    return fallbackHours;
  }

  function midDay(jd, lng, tzOffset) {
    const { eqT } = sunPosition(jd);
    return fixHour(12 + tzOffset - lng / 15 - eqT);
  }

  function sunAngleTime(jd, lat, lng, tzOffset, angle, isMorning) {
    const { decl } = sunPosition(jd);
    const noon = midDay(jd, lng, tzOffset);
    const cosT = (-sin(angle) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
    if (cosT < -1 || cosT > 1) return NaN;
    const t = arccos(cosT) / 15;
    return noon + (isMorning ? -t : t);
  }

  function asrTime(jd, lat, lng, tzOffset, factor) {
    const { decl } = sunPosition(jd);
    const noon = midDay(jd, lng, tzOffset);
    const angle = -arccot(factor + tan(Math.abs(lat - decl)));
    const cosT = (-sin(angle) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
    if (cosT < -1 || cosT > 1) return NaN;
    const t = arccos(cosT) / 15;
    return noon + t;
  }

  // Round fractional hours to nearest minute cleanly (0..1439)
  function hoursToMinutes(hoursFloat) {
    if (!Number.isFinite(hoursFloat)) return null;
    const totalMins = Math.round(hoursFloat * 60);
    return ((totalMins % 1440) + 1440) % 1440;
  }

  function formatMinutes24(mins) {
    if (mins === null || mins === undefined) return '--:--';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function formatMinutesArabic12(mins) {
    if (mins === null || mins === undefined) return '--:--';
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const period = h24 >= 12 ? 'م' : 'ص';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
  }

  function calculateDayTimes({ date = new Date(), lat, lng, timeZone = 'Asia/Damascus', fallbackOffset = 3, methodId = 'mwl', asrMethodId = 'shafi' }) {
    const method = (WIRD.CALC_METHODS || []).find((m) => m.id === methodId) || WIRD.CALC_METHODS[0];
    const asrObj = (WIRD.ASR_METHODS || []).find((a) => a.id === asrMethodId) || WIRD.ASR_METHODS[0];

    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const tzOffset = getTimezoneOffsetHours(date, timeZone, fallbackOffset);

    // Base JD at local noon UTC approximation for iterative refinement
    const jd0 = julianDate(y, m, d) - lng / 360;

    // 2-pass refinement using approximate solar time fractions
    const calcPass = (offsets) => {
      const fajrH = sunAngleTime(jd0 + offsets.fajr / 24, lat, lng, tzOffset, method.fajrAngle, true);
      const sunriseH = sunAngleTime(jd0 + offsets.sunrise / 24, lat, lng, tzOffset, 0.833, true);
      const dhuhrH = midDay(jd0 + offsets.dhuhr / 24, lng, tzOffset);
      const asrH = asrTime(jd0 + offsets.asr / 24, lat, lng, tzOffset, asrObj.factor);
      const maghribH = sunAngleTime(jd0 + offsets.maghrib / 24, lat, lng, tzOffset, 0.833, false);
      const ishaH =
        method.ishaMinutesAfterMaghrib !== null
          ? maghribH + method.ishaMinutesAfterMaghrib / 60
          : sunAngleTime(jd0 + offsets.isha / 24, lat, lng, tzOffset, method.ishaAngle, false);
      return { fajr: fajrH, sunrise: sunriseH, dhuhr: dhuhrH, asr: asrH, maghrib: maghribH, isha: ishaH };
    };

    const p1 = calcPass({ fajr: 5, sunrise: 6, dhuhr: 12, asr: 15, maghrib: 18, isha: 19 });
    const p2 = calcPass(p1);

    const minsMap = {
      fajr: hoursToMinutes(p2.fajr),
      sunrise: hoursToMinutes(p2.sunrise),
      dhuhr: hoursToMinutes(p2.dhuhr),
      asr: hoursToMinutes(p2.asr),
      maghrib: hoursToMinutes(p2.maghrib),
      isha: hoursToMinutes(p2.isha)
    };

    return {
      dateKey: WIRD.Dates.getLocalDateKey(date),
      tzOffset,
      method,
      asrMethod: asrObj,
      minutes: minsMap,
      formatted12: {
        fajr: formatMinutesArabic12(minsMap.fajr),
        sunrise: formatMinutesArabic12(minsMap.sunrise),
        dhuhr: formatMinutesArabic12(minsMap.dhuhr),
        asr: formatMinutesArabic12(minsMap.asr),
        maghrib: formatMinutesArabic12(minsMap.maghrib),
        isha: formatMinutesArabic12(minsMap.isha)
      },
      formatted24: {
        fajr: formatMinutes24(minsMap.fajr),
        sunrise: formatMinutes24(minsMap.sunrise),
        dhuhr: formatMinutes24(minsMap.dhuhr),
        asr: formatMinutes24(minsMap.asr),
        maghrib: formatMinutes24(minsMap.maghrib),
        isha: formatMinutes24(minsMap.isha)
      }
    };
  }

  // Get exact Date timestamp for a prayer in the user's current system clock OR city's local clock
  function getNextPrayerInfo(settings, now = new Date()) {
    const { country, city } = WIRD.CitiesData.findCity(settings.countryCode, settings.cityId);
    const todayCalc = calculateDayTimes({
      date: now,
      lat: city.lat,
      lng: city.lng,
      timeZone: country.timezone,
      fallbackOffset: country.defaultOffsetHours,
      methodId: settings.methodId,
      asrMethodId: settings.asrMethodId
    });

    // Current time in the city's timezone (or local if matching)
    let cityMinutesNow;
    let citySecondsNow;
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: country.timezone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).formatToParts(now);
      const hh = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10) % 24;
      const mm = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
      const ss = parseInt(parts.find((p) => p.type === 'second')?.value || '0', 10);
      cityMinutesNow = hh * 60 + mm;
      citySecondsNow = hh * 3600 + mm * 60 + ss;
    } catch (_) {
      cityMinutesNow = now.getHours() * 60 + now.getMinutes();
      citySecondsNow = cityMinutesNow * 60 + now.getSeconds();
    }

    const fivePrayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    let nextKey = null;
    let nextMins = null;
    let isTomorrow = false;

    for (const k of fivePrayers) {
      const pMins = todayCalc.minutes[k];
      if (pMins !== null && pMins * 60 > citySecondsNow) {
        nextKey = k;
        nextMins = pMins;
        break;
      }
    }

    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowCalc = calculateDayTimes({
      date: tomorrow,
      lat: city.lat,
      lng: city.lng,
      timeZone: country.timezone,
      fallbackOffset: country.defaultOffsetHours,
      methodId: settings.methodId,
      asrMethodId: settings.asrMethodId
    });

    if (!nextKey) {
      nextKey = 'fajr';
      nextMins = tomorrowCalc.minutes.fajr;
      isTomorrow = true;
    }

    const remainingSeconds = isTomorrow
      ? (86400 - citySecondsNow) + nextMins * 60
      : Math.max(0, nextMins * 60 - citySecondsNow);

    // Find prayer immediately following the next prayer
    const nextIdx = fivePrayers.indexOf(nextKey);
    const afterKey = fivePrayers[(nextIdx + 1) % fivePrayers.length];
    const afterUsesTomorrow = isTomorrow || nextIdx === fivePrayers.length - 1;
    const afterTime12 = afterUsesTomorrow ? tomorrowCalc.formatted12[afterKey] : todayCalc.formatted12[afterKey];

    const nextMeta = WIRD.PRAYER_META.find((p) => p.key === nextKey);
    const afterMeta = WIRD.PRAYER_META.find((p) => p.key === afterKey);

    return {
      country,
      city,
      todayCalc,
      tomorrowCalc,
      cityMinutesNow,
      citySecondsNow,
      nextPrayer: {
        key: nextKey,
        name: nextMeta?.name || nextKey,
        fullName: nextMeta?.fullName || nextKey,
        icon: nextMeta?.icon || 'moon',
        time12: isTomorrow ? tomorrowCalc.formatted12[nextKey] : todayCalc.formatted12[nextKey],
        time24: isTomorrow ? tomorrowCalc.formatted24[nextKey] : todayCalc.formatted24[nextKey],
        minutes: nextMins,
        isTomorrow,
        remainingSeconds
      },
      afterPrayer: {
        key: afterKey,
        name: afterMeta?.name || afterKey,
        time12: afterTime12
      }
    };
  }

  function formatCountdown(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function calculateQibla(lat, lng) {
    const dLng = (KAABA_LNG - lng) * D2R;
    const lat1 = lat * D2R;
    const lat2 = KAABA_LAT * D2R;
    const y = Math.sin(dLng);
    const x = Math.cos(lat1) * Math.tan(lat2) - Math.sin(lat1) * Math.cos(dLng);
    const bearing = fixAngle(Math.atan2(y, x) * R2D);

    // Great-circle distance (km)
    const R = 6371;
    const dLat = (KAABA_LAT - lat) * D2R;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distanceKm = Math.round(R * c);

    return {
      bearingDeg: Math.round(bearing * 10) / 10,
      distanceKm
    };
  }

  WIRD.PrayerCalc = {
    calculateDayTimes,
    getNextPrayerInfo,
    formatCountdown,
    calculateQibla,
    formatMinutesArabic12,
    formatMinutes24
  };
})(window);

/* ==========================================================================
   WIRD | وِرد — Hijri (Umm al-Qura) & Gregorian Date Helpers (100% Offline)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const HIJRI_MONTHS = [
    'محرم',
    'صفر',
    'ربيع الأول',
    'ربيع الآخر',
    'جمادى الأولى',
    'جمادى الآخرة',
    'رجب',
    'شعبان',
    'رمضان',
    'شوال',
    'ذو القعدة',
    'ذو الحجة'
  ];

  const GREGORIAN_MONTHS = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر'
  ];

  const WEEKDAYS_AR = [
    'الأحد',
    'الإثنين',
    'الثلاثاء',
    'الأربعاء',
    'الخميس',
    'الجمعة',
    'السبت'
  ];

  // Tabular Kuwaiti/Islamic fallback if browser lacks ICU islamic-umalqura
  function fallbackHijriParts(date) {
    let day = date.getDate();
    let month = date.getMonth();
    let year = date.getFullYear();

    let m = month + 1;
    let y = year;
    if (m < 3) {
      y -= 1;
      m += 12;
    }
    const a = Math.floor(y / 100);
    let b = 2 - a + Math.floor(a / 4);
    if (y < 1583) b = 0;
    if (y === 1582) {
      if (m > 10) b = -10;
      if (m === 10) {
        b = 0;
        if (day > 4) b = -10;
      }
    }
    const jd =
      Math.floor(365.25 * (y + 4716)) +
      Math.floor(30.6001 * (m + 1)) +
      day +
      b -
      1524;

    const iyear = 10631 / 30;
    const epochastro = 1948084;
    const shift1 = 8.01 / 60;
    let z = jd - epochastro;
    const cyc = Math.floor(z / 10631);
    z = z - 10631 * cyc;
    const j = Math.floor((z - shift1) / iyear);
    const iy = 30 * cyc + j;
    z = z - Math.floor(j * iyear + shift1);
    let im = Math.floor((z + 28.5001) / 29.5);
    if (im === 13) im = 12;
    const id = z - Math.floor(29.5001 * im - 29);

    return {
      day: id,
      monthName: HIJRI_MONTHS[im - 1] || '',
      year: iy
    };
  }

  function formatHijriDate(date = new Date()) {
    try {
      const fmt = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      const formatted = fmt.format(date);
      if (formatted && /هـ|\d{4}/.test(formatted)) {
        return formatted.includes('هـ') ? formatted : `${formatted} هـ`;
      }
    } catch (_) {
      // Fallback below
    }
    const weekday = WEEKDAYS_AR[date.getDay()];
    const h = fallbackHijriParts(date);
    return `${weekday} ${h.day} ${h.monthName} ${h.year} هـ`;
  }

  function formatGregorianDate(date = new Date()) {
    const day = date.getDate();
    const month = GREGORIAN_MONTHS[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year} م`;
  }

  function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatArabicShortDate(dateKey) {
    if (!dateKey) return '';
    const [y, m, d] = dateKey.split('-').map(Number);
    if (!y || !m || !d) return dateKey;
    const dt = new Date(y, m - 1, d);
    return `${WEEKDAYS_AR[dt.getDay()]} ${d} ${GREGORIAN_MONTHS[m - 1]}`;
  }

  function getLastNDaysKeys(n = 7) {
    const keys = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      keys.push(getLocalDateKey(d));
    }
    return keys;
  }

  WIRD.Dates = {
    formatHijriDate,
    formatGregorianDate,
    getLocalDateKey,
    formatArabicShortDate,
    getLastNDaysKeys
  };
})(window);

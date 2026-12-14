/* ==========================================================================
   WIRD | وِرد — Arabic Text Normalization & Safe Formatting Helpers
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\uFEFF]/g;
  const DIACRITICS_KEEP_DAGGER = /[\u064B-\u065F\u06D6-\u06ED\u0640\uFEFF]/g;
  const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  function toArabicDigits(num) {
    return String(num).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] || d);
  }

  function normalizeArabic(text) {
    if (!text) return '';
    return String(text)
      .replace(DIACRITICS_REGEX, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  // Dual-form normalizer for Uthmani Quran script (matches both الرحمن & الرحمان, ملك & مالك, الصلاة & الصلوة)
  function normalizeQuranForSearch(text) {
    if (!text) return '';
    const base = normalizeArabic(text);
    const expanded = String(text)
      .replace(DIACRITICS_KEEP_DAGGER, '')
      .replace(/و\u0670/g, 'ا')
      .replace(/\u0670/g, 'ا')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    return base === expanded ? base : `${base} ${expanded}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumber(n) {
    const num = Number(n) || 0;
    return new Intl.NumberFormat('en-US').format(num);
  }

  function getGreetingByHour(date = new Date()) {
    const hour = date.getHours();
    if (hour >= 4 && hour < 12) {
      return {
        title: 'صباح الطمأنينة والذكر',
        subtitle: 'ابدأ يومك بحمد الله وذكره، تُفتح لك أبواب البركة والتوفيق'
      };
    }
    if (hour >= 12 && hour < 17) {
      return {
        title: 'أهلاً بك في وِرد',
        subtitle: 'اجعل لسانك رطباً بذكر الله في كل حين'
      };
    }
    if (hour >= 17 && hour < 21) {
      return {
        title: 'مساء السكينة والرضا',
        subtitle: 'لا تنسَ أذكار المساء وحصن يومك بالذكر والدعاء'
      };
    }
    return {
      title: 'طابت ليلتك بذكر الله',
      subtitle: 'اختم يومك بالاستغفار وأذكار النوم والسكينة'
    };
  }

  WIRD.Arabic = {
    normalizeArabic,
    normalizeQuranForSearch,
    toArabicDigits,
    escapeHtml,
    formatNumber,
    getGreetingByHour
  };
})(window);

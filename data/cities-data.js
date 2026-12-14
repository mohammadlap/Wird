/* ==========================================================================
   WIRD | وِرد — Syrian Cities Coordinates, Calculation Methods & Adhan Audio
   Default Country: Syria | Default City: Idlib
   Every city uses its own exact geographic coordinates.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  WIRD.DEFAULT_COUNTRY = 'SY';
  WIRD.DEFAULT_CITY = 'idlib';

  WIRD.COUNTRIES = [
    {
      code: 'SY',
      name: 'سوريا',
      timezone: 'Asia/Damascus',
      defaultOffsetHours: 3,
      cities: [
        { id: 'idlib', name: 'إدلب', lat: 35.9333, lng: 36.6333 },
        { id: 'damascus', name: 'دمشق', lat: 33.5131, lng: 36.2919 },
        { id: 'aleppo', name: 'حلب', lat: 36.2000, lng: 37.1600 },
        { id: 'homs', name: 'حمص', lat: 34.7333, lng: 36.7167 },
        { id: 'hama', name: 'حماة', lat: 35.1350, lng: 36.7500 },
        { id: 'latakia', name: 'اللاذقية', lat: 35.5200, lng: 35.7781 },
        { id: 'tartus', name: 'طرطوس', lat: 34.8833, lng: 35.8833 },
        { id: 'daraa', name: 'درعا', lat: 32.6189, lng: 36.1042 },
        { id: 'suwayda', name: 'السويداء', lat: 32.7117, lng: 36.5650 },
        { id: 'deir-ez-zor', name: 'دير الزور', lat: 35.3333, lng: 40.1500 },
        { id: 'raqqa', name: 'الرقة', lat: 35.9500, lng: 39.0100 },
        { id: 'hasakah', name: 'الحسكة', lat: 36.5117, lng: 40.7422 },
        { id: 'quneitra', name: 'القنيطرة', lat: 33.1267, lng: 35.8231 }
      ]
    },
    {
      code: 'SA',
      name: 'المملكة العربية السعودية',
      timezone: 'Asia/Riyadh',
      defaultOffsetHours: 3,
      cities: [
        { id: 'makkah', name: 'مكة المكرمة', lat: 21.4225, lng: 39.8262 },
        { id: 'madinah', name: 'المدينة المنورة', lat: 24.4672, lng: 39.6111 },
        { id: 'riyadh', name: 'الرياض', lat: 24.7136, lng: 46.6753 }
      ]
    },
    {
      code: 'JO',
      name: 'الأردن',
      timezone: 'Asia/Amman',
      defaultOffsetHours: 3,
      cities: [
        { id: 'amman', name: 'عمّان', lat: 31.9539, lng: 35.9106 },
        { id: 'irbid', name: 'إربد', lat: 32.5568, lng: 35.8469 }
      ]
    },
    {
      code: 'TR',
      name: 'تركيا',
      timezone: 'Europe/Istanbul',
      defaultOffsetHours: 3,
      cities: [
        { id: 'istanbul', name: 'إسطنبول', lat: 41.0082, lng: 28.9784 },
        { id: 'gaziantep', name: 'غازي عنتاب', lat: 37.0662, lng: 37.3833 }
      ]
    },
    {
      code: 'EG',
      name: 'مصر',
      timezone: 'Africa/Cairo',
      defaultOffsetHours: 2,
      cities: [
        { id: 'cairo', name: 'القاهرة', lat: 30.0444, lng: 31.2357 }
      ]
    }
  ];

  WIRD.CALC_METHODS = [
    {
      id: 'mwl',
      name: 'رابطة العالم الإسلامي (المعتمد في سوريا)',
      shortName: 'MWL (18° / 17°)',
      fajrAngle: 18.0,
      ishaAngle: 17.0,
      ishaMinutesAfterMaghrib: null,
      description: 'الطريقة القياسية المعتمدة للتقويم السوري: زاوية الفجر 18° وزاوية العشاء 17°.'
    },
    {
      id: 'egypt',
      name: 'الهيئة المصرية العامة للمساحة',
      shortName: 'المصرية (19.5° / 17.5°)',
      fajrAngle: 19.5,
      ishaAngle: 17.5,
      ishaMinutesAfterMaghrib: null,
      description: 'تعتمد زاوية الفجر 19.5° وزاوية العشاء 17.5°.'
    },
    {
      id: 'makkah',
      name: 'أم القرى — مكة المكرمة',
      shortName: 'أم القرى (18.5° / +90د)',
      fajrAngle: 18.5,
      ishaAngle: null,
      ishaMinutesAfterMaghrib: 90,
      description: 'زاوية الفجر 18.5° والعشاء بعد المغرب بـ 90 دقيقة.'
    },
    {
      id: 'karachi',
      name: 'جامعة العلوم الإسلامية بكراتشي',
      shortName: 'كراتشي (18° / 18°)',
      fajrAngle: 18.0,
      ishaAngle: 18.0,
      ishaMinutesAfterMaghrib: null,
      description: 'تعتمد زاوية 18° لكل من الفجر والعشاء.'
    },
    {
      id: 'isna',
      name: 'الجمعية الإسلامية بأمريكا الشمالية (ISNA)',
      shortName: 'ISNA (15° / 15°)',
      fajrAngle: 15.0,
      ishaAngle: 15.0,
      ishaMinutesAfterMaghrib: null,
      description: 'تعتمد زاوية 15° لكل من الفجر والعشاء.'
    }
  ];

  WIRD.ASR_METHODS = [
    { id: 'shafi', name: 'الجمهور (الشافعي والمالكي والحنبلي)', factor: 1 },
    { id: 'hanafi', name: 'المذهب الحنفي (مثلا الظل)', factor: 2 }
  ];

  WIRD.PRAYER_META = [
    { key: 'fajr', name: 'الفجر', fullName: 'صلاة الفجر', icon: 'moon' },
    { key: 'sunrise', name: 'الشروق', fullName: 'الشروق', icon: 'sun', isReferenceOnly: true },
    { key: 'dhuhr', name: 'الظهر', fullName: 'صلاة الظهر', icon: 'sun' },
    { key: 'asr', name: 'العصر', fullName: 'صلاة العصر', icon: 'sun' },
    { key: 'maghrib', name: 'المغرب', fullName: 'صلاة المغرب', icon: 'spark' },
    { key: 'isha', name: 'العشاء', fullName: 'صلاة العشاء', icon: 'moon' }
  ];

  WIRD.ADHAN_MUEZZINS = [
    {
      id: 'alafasy_a9',
      name: 'مشاري راشد العفاسي',
      desc: 'تسجيل أذان كامل بصوت الشيخ مشاري العفاسي',
      url: 'https://cdn.aladhan.com/audio/adhans/a9.mp3',
      isBuiltIn: false
    },
    {
      id: 'alafasy_dubai',
      name: 'مشاري العفاسي — تسجيل دبي',
      desc: 'نسخة تلفزيون دبي بصوت الشيخ مشاري العفاسي',
      url: 'https://cdn.aladhan.com/audio/adhans/a4.mp3',
      isBuiltIn: false
    },
    {
      id: 'nafees',
      name: 'أحمد النفيس',
      desc: 'أذان خاشع بصوت القارئ أحمد النفيس',
      url: 'https://cdn.aladhan.com/audio/adhans/a1.mp3',
      isBuiltIn: false
    },
    {
      id: 'ozcan',
      name: 'حافظ مصطفى أوزجان',
      desc: 'أذان بالطريقة التركية الهادئة',
      url: 'https://cdn.aladhan.com/audio/adhans/a2.mp3',
      isBuiltIn: false
    },
    {
      id: 'zahrani',
      name: 'منصور الزهراني',
      desc: 'أذان كامل بصوت المؤذن منصور الزهراني',
      url: 'https://cdn.aladhan.com/audio/adhans/a11-mansour-al-zahrani.mp3',
      isBuiltIn: false
    },
    {
      id: 'chime',
      name: 'تنبيه صوتي هادئ (مدمج)',
      desc: 'نغمة تنبيه لطيفة مولدة محلياً دون الحاجة للإنترنت',
      url: null,
      isBuiltIn: true
    }
  ];

  function findCountry(code) {
    return WIRD.COUNTRIES.find((c) => c.code === code) || WIRD.COUNTRIES[0];
  }

  function findCity(countryCode, cityId) {
    const country = findCountry(countryCode);
    const city = country.cities.find((c) => c.id === cityId);
    if (city) return { country, city };
    // Also search across all countries if only cityId is passed
    for (const cnt of WIRD.COUNTRIES) {
      const found = cnt.cities.find((c) => c.id === cityId);
      if (found) return { country: cnt, city: found };
    }
    return { country: findCountry(WIRD.DEFAULT_COUNTRY), city: findCountry(WIRD.DEFAULT_COUNTRY).cities[0] };
  }

  WIRD.CitiesData = {
    findCountry,
    findCity
  };
})(window);

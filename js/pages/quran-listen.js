/* ==========================================================================
   WIRD | وِرد — Dedicated Quran Listening Page
   - Full-surah streaming with verified reciter sources (including Mishary
     Al-Afasy & Abdulrahman Mossad)
   - Full transport controls, seek bar, volume, auto-resume, 114-surah picker
   - Wall-clock Sleep Timer (15, 30, 45, 60 min & custom)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let surahSearch = '';
  let surahFilter = 'auto'; // 'auto' | 'all' | 'available' | 'makki' | 'madani'
  let customTimerVal = '20';
  let isSeeking = false;
  let unsubMain = null;
  let unsubProgress = null;

  const HEADPHONES_ICON =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>';

  const VOLUME_ICON =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';

  const MUTE_ICON =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

  const TIMER_ICON =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3L2 6"/><path d="M22 6l-3-3"/><path d="M9 2h6"/></svg>';

  function getSurah(num) {
    return WIRD.QURAN_SURAHS?.[Number(num) - 1] || WIRD.QURAN_SURAHS?.[0];
  }

  function resolveFilterKey(rec) {
    const hasPartial = Array.isArray(rec?.availableSurahs);
    if (surahFilter === 'auto') return hasPartial ? 'available' : 'all';
    if (surahFilter === 'available' && !hasPartial) return 'all';
    return surahFilter;
  }

  function renderHtml() {
    const engine = WIRD.QuranListenAudio;
    if (!engine) return '';
    const st = engine.getState();
    const reciters = engine.getReciters();
    const curReciter = engine.getReciter(st.reciterId);
    const curSurah = getSurah(st.surah);
    const hasPartial = Array.isArray(curReciter?.availableSurahs);
    const availCount = hasPartial ? curReciter.availableSurahs.length : 114;
    const effectiveFilter = resolveFilterKey(curReciter);

    const dur = st.duration > 0 ? st.duration : 0;
    const cur = dur > 0 ? Math.min(dur, st.currentTime || 0) : st.currentTime || 0;
    const pct = dur > 0 ? Math.min(100, Math.round((cur / dur) * 1000) / 10) : 0;
    const volPct = Math.round((st.muted ? 0 : st.volume) * 100);
    const sleepSec = st.sleepRemainingSec || 0;

    const statusBadge = st.loading
      ? '⏳ جاري تحميل التلاوة...'
      : st.playing
        ? '🔊 جاري التشغيل الآن'
        : cur > 2
          ? `⏸ متوقف — محفوظ عند ${engine.formatTime(cur)}`
          : '🎧 مستعد للاستماع';

    // Filter 114 surahs list
    const normQ = WIRD.Arabic.normalizeArabic(surahSearch);
    const surahs = (WIRD.QURAN_SURAHS || []).filter((s) => {
      if (effectiveFilter === 'available' && !engine.isSurahAvailable(s.n, st.reciterId)) return false;
      if (effectiveFilter === 'makki' && s.rev !== 'مكية') return false;
      if (effectiveFilter === 'madani' && s.rev !== 'مدنية') return false;
      if (!normQ) return true;
      return WIRD.Arabic.normalizeArabic(`${s.n} ${s.name} ${s.clean} ${s.rev}`).includes(normQ);
    });

    return `
      <!-- Hero Full-Surah Player Card -->
      <section class="listen-player-card" aria-label="مشغل القرآن الكريم">
        <div class="listen-player-top">
          <span class="listen-status-pill" id="listen-status-pill">${WIRD.Arabic.escapeHtml(statusBadge)}</span>
          <span class="listen-sleep-pill ${sleepSec > 0 ? 'is-active' : ''}" id="listen-hero-sleep-pill" ${sleepSec > 0 ? '' : 'style="display:none;"'}>
            ${TIMER_ICON}
            <span id="listen-hero-sleep-text">${sleepSec > 0 ? engine.formatTime(sleepSec) : ''}</span>
          </span>
        </div>

        <div class="listen-surah-head">
          <div class="listen-surah-emblem" aria-hidden="true">${HEADPHONES_ICON}</div>
          <div style="min-width:0;flex:1;">
            <h2 class="listen-surah-title">${WIRD.Arabic.escapeHtml(curSurah?.name || '')}</h2>
            <div class="listen-surah-meta">
              السورة ${WIRD.Arabic.formatNumber(curSurah?.n || 1)} • ${WIRD.Arabic.escapeHtml(curSurah?.rev || '')} • ${WIRD.Arabic.formatNumber(curSurah?.count || 0)} آية
            </div>
          </div>
        </div>

        <div class="listen-reciter-box">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <label class="listen-reciter-label" for="listen-reciter-select">القارئ</label>
            <span class="listen-reciter-note">
              ${WIRD.Arabic.escapeHtml(curReciter?.style || '')} • ${WIRD.Arabic.formatNumber(availCount)} سورة كاملة
            </span>
          </div>
          <select id="listen-reciter-select" class="select-field listen-reciter-select" aria-label="اختيار القارئ">
            ${reciters.map((r) => {
              const count = Array.isArray(r.availableSurahs) ? r.availableSurahs.length : 114;
              const suffix = count < 114 ? ` (${WIRD.Arabic.formatNumber(count)} سورة كاملة)` : ' (المصحف كاملاً)';
              return `<option value="${r.id}" ${r.id === st.reciterId ? 'selected' : ''}>${WIRD.Arabic.escapeHtml(r.name)}${suffix}</option>`;
            }).join('')}
          </select>
        </div>

        <!-- Timeline / Progress Bar -->
        <div class="listen-seek-wrap">
          <div class="listen-time-row" dir="ltr">
            <span id="listen-cur-time">${engine.formatTime(cur)}</span>
            <span id="listen-dur-time">${dur > 0 ? engine.formatTime(dur) : '--:--'}</span>
          </div>
          <input
            type="range"
            id="listen-seek-range"
            class="listen-range listen-seek-range"
            dir="ltr"
            min="0"
            max="1000"
            value="${Math.round(pct * 10)}"
            aria-label="شريط تقدم التلاوة"
            style="--range-pct:${pct}%;"
          />
        </div>

        <!-- Transport Controls -->
        <div class="listen-controls-row">
          <button type="button" class="listen-ctrl-btn" id="listen-prev-surah" title="السورة السابقة" aria-label="السورة السابقة">
            <span>⏮</span>
            <small>السابقة</small>
          </button>
          <button type="button" class="listen-ctrl-btn" id="listen-back-15" title="تأخير 15 ثانية" aria-label="تأخير 15 ثانية">
            <span>↺</span>
            <small>-15ث</small>
          </button>
          <button type="button" class="listen-play-btn" id="listen-play-btn" aria-label="${st.playing ? 'إيقاف مؤقت' : 'تشغيل'}">
            ${st.loading ? '⏳' : st.playing ? '⏸' : '▶'}
          </button>
          <button type="button" class="listen-ctrl-btn" id="listen-fwd-15" title="تقديم 15 ثانية" aria-label="تقديم 15 ثانية">
            <span>↻</span>
            <small>+15ث</small>
          </button>
          <button type="button" class="listen-ctrl-btn" id="listen-next-surah" title="السورة التالية" aria-label="السورة التالية">
            <span>⏭</span>
            <small>التالية</small>
          </button>
        </div>

        <!-- Volume & Playback Modes -->
        <div class="listen-footer-bar">
          <div class="listen-volume-box">
            <button type="button" class="listen-icon-pill" id="listen-mute-btn" aria-label="${st.muted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}" title="${st.muted ? 'إلغاء الكتم' : 'كتم الصوت'}">
              ${st.muted || volPct === 0 ? MUTE_ICON : VOLUME_ICON}
            </button>
            <input
              type="range"
              id="listen-volume-range"
              class="listen-range listen-vol-range"
              dir="ltr"
              min="0"
              max="100"
              value="${volPct}"
              aria-label="مستوى الصوت"
              style="--range-pct:${volPct}%;"
            />
            <span class="listen-vol-val" id="listen-vol-val">${volPct}%</span>
          </div>

          <div class="listen-mode-pills">
            <button type="button" class="listen-toggle-pill ${st.repeatSurah ? 'is-active' : ''}" id="listen-repeat-btn">
              🔁 تكرار السورة
            </button>
            <button type="button" class="listen-toggle-pill ${st.autoNext ? 'is-active' : ''}" id="listen-autonext-btn">
              ⏭ الانتقال للتالية
            </button>
          </div>
        </div>
      </section>

      <!-- Sleep Timer Card -->
      <section class="card listen-sleep-card" aria-label="مؤقت إيقاف التشغيل">
        <div class="home-section-head" style="margin-bottom:10px;">
          <h2 class="section-title" style="font-size:1rem;">${TIMER_ICON} <span>مؤقت إيقاف التشغيل (مؤقت النوم)</span></h2>
          <span class="pill ${sleepSec > 0 ? 'pill-berry' : ''}" id="listen-sleep-badge">
            ${sleepSec > 0 ? `يتوقف خلال ${engine.formatTime(sleepSec)}` : 'غير مفعّل'}
          </span>
        </div>

        <div class="listen-timer-presets">
          <button type="button" class="preset-pill ${sleepSec === 0 ? 'active' : ''}" id="listen-sleep-off">إيقاف المؤقت</button>
          ${[15, 30, 45, 60].map((m) => `
            <button type="button" class="preset-pill ${sleepSec > 0 && st.sleepDurationMin === m ? 'active' : ''}" data-sleep-min="${m}">
              ${WIRD.Arabic.formatNumber(m)} دقيقة
            </button>
          `).join('')}
        </div>

        <div class="listen-custom-timer-row">
          <input
            type="number"
            id="listen-sleep-custom-input"
            class="input-field"
            min="1"
            max="360"
            value="${WIRD.Arabic.escapeHtml(customTimerVal)}"
            placeholder="مدة مخصصة (دقيقة)"
            aria-label="مدة مؤقت النوم بالدقائق"
          />
          <button type="button" class="btn btn-primary btn-sm" id="listen-sleep-custom-btn">تفعيل المدة</button>
        </div>

        <p class="listen-sleep-hint">
          عند انتهاء المدة يتوقف الصوت تلقائياً ويُحفظ موضع الاستماع الحالي، ويعمل المؤقت بالوقت الفعلي أثناء التشغيل حتى عند قفل الشاشة قدر الإمكان وفق قيود النظام.
        </p>
      </section>

      <!-- 114 Surahs Selector -->
      <section class="card">
        <div class="home-section-head" style="margin-bottom:10px;flex-wrap:wrap;">
          <div>
            <h2 class="section-title" style="font-size:1.02rem;">اختيار السورة</h2>
            <p class="section-subtitle" style="margin-top:2px;">
              ${hasPartial
                ? `تتوفر بصوت ${WIRD.Arabic.escapeHtml(curReciter.name)} ${WIRD.Arabic.formatNumber(availCount)} سورة كاملة موثقة؛ ولباقي السور يمكنك اختيار قارئ آخر.`
                : `جميع سور القرآن الكريم (114 سورة كاملة) بصوت ${WIRD.Arabic.escapeHtml(curReciter?.name || '')}.`}
            </p>
          </div>
          <span class="pill pill-berry">${WIRD.Arabic.formatNumber(surahs.length)} سورة</span>
        </div>

        <div class="tabs-scroll" style="padding-bottom:8px;">
          ${hasPartial ? `
            <button type="button" class="tab-chip ${effectiveFilter === 'available' ? 'active' : ''}" data-listen-filter="available">المسجلة كاملة (${WIRD.Arabic.formatNumber(availCount)})</button>
          ` : ''}
          <button type="button" class="tab-chip ${effectiveFilter === 'all' ? 'active' : ''}" data-listen-filter="all">كل السور (114)</button>
          <button type="button" class="tab-chip ${effectiveFilter === 'makki' ? 'active' : ''}" data-listen-filter="makki">مكية</button>
          <button type="button" class="tab-chip ${effectiveFilter === 'madani' ? 'active' : ''}" data-listen-filter="madani">مدنية</button>
        </div>

        <div class="search-box" style="margin-bottom:12px;">
          <span class="search-icon">${WIRD.UI.icon('search')}</span>
          <input
            type="search"
            id="listen-surah-search" aria-label="ابحث باسم السورة أو رقمها"
            class="input-field"
            value="${WIRD.Arabic.escapeHtml(surahSearch)}"
            placeholder="ابحث باسم السورة أو رقمها..."
          />
          ${surahSearch ? `<button type="button" class="search-clear-btn" id="listen-surah-clear" aria-label="مسح البحث">${WIRD.UI.icon('close')}</button>` : ''}
        </div>

        ${surahs.length === 0 ? `
          <div class="empty-state" style="padding:26px 16px;">
            <div class="empty-state-icon">${WIRD.UI.icon('search')}</div>
            <h3>لا توجد سورة مطابقة</h3>
            <p>جرّب كتابة اسم آخر أو تغيير التصفية.</p>
          </div>
        ` : `
          <div class="quran-index-grid listen-surah-grid">
            ${surahs.map((s) => {
              const isCurrent = s.n === st.surah;
              const isAvail = engine.isSurahAvailable(s.n, st.reciterId);
              return `
                <button
                  type="button"
                  class="surah-index-card listen-surah-card ${isCurrent ? 'is-current' : ''} ${!isAvail ? 'is-unavailable' : ''}"
                  data-listen-surah="${s.n}"
                >
                  <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                    <span class="surah-num-badge">${WIRD.Arabic.formatNumber(s.n)}</span>
                    <div style="min-width:0;">
                      <div style="font-weight:700;font-size:0.96rem;">${WIRD.Arabic.escapeHtml(s.name)}</div>
                      <div style="font-size:0.75rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(s.rev)} • ${WIRD.Arabic.formatNumber(s.count)} آية</div>
                    </div>
                  </div>
                  <span class="pill ${isCurrent ? 'pill-berry' : !isAvail ? '' : 'pill-success'}" style="font-size:0.72rem;">
                    ${isCurrent ? (st.playing ? '▶ يُتلى الآن' : 'محدد') : !isAvail ? 'قارئ آخر' : 'استماع'}
                  </span>
                </button>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  }

  function syncProgressUI(st) {
    const engine = WIRD.QuranListenAudio;
    if (!engine) return;
    const dur = st.duration > 0 ? st.duration : 0;
    const cur = dur > 0 ? Math.min(dur, st.currentTime || 0) : st.currentTime || 0;
    const pct = dur > 0 ? Math.min(100, Math.round((cur / dur) * 1000) / 10) : 0;

    if (!isSeeking) {
      const curEl = document.getElementById('listen-cur-time');
      const durEl = document.getElementById('listen-dur-time');
      const rangeEl = document.getElementById('listen-seek-range');
      if (curEl) curEl.textContent = engine.formatTime(cur);
      if (durEl) durEl.textContent = dur > 0 ? engine.formatTime(dur) : '--:--';
      if (rangeEl) {
        rangeEl.value = String(Math.round(pct * 10));
        rangeEl.style.setProperty('--range-pct', `${pct}%`);
      }
    }

    const sleepSec = st.sleepRemainingSec || 0;
    const sleepBadge = document.getElementById('listen-sleep-badge');
    const heroSleepPill = document.getElementById('listen-hero-sleep-pill');
    const heroSleepText = document.getElementById('listen-hero-sleep-text');
    if (sleepBadge) {
      sleepBadge.textContent = sleepSec > 0 ? `يتوقف خلال ${engine.formatTime(sleepSec)}` : 'غير مفعّل';
      sleepBadge.classList.toggle('pill-berry', sleepSec > 0);
    }
    if (heroSleepPill && heroSleepText) {
      heroSleepPill.style.display = sleepSec > 0 ? 'inline-flex' : 'none';
      heroSleepPill.classList.toggle('is-active', sleepSec > 0);
      heroSleepText.textContent = sleepSec > 0 ? engine.formatTime(sleepSec) : '';
    }
  }

  function promptUnavailableSurahModal(surahNo, curReciter) {
    const sObj = getSurah(surahNo);
    const fullReciters = WIRD.QuranListenAudio.getReciters().filter((r) =>
      WIRD.QuranListenAudio.isSurahAvailable(surahNo, r.id)
    );
    const defaultAlt = fullReciters[0];
    WIRD.UI.openModal({
      title: `${sObj?.name || ''}`,
      bodyHtml: `
        <p style="margin:0;color:var(--text-secondary);font-size:0.92rem;line-height:1.75;">
          لا يتوفر تسجيل كامل معتمد لهذه السورة بصوت <strong>${WIRD.Arabic.escapeHtml(curReciter?.name || '')}</strong>.
          يمكنك اختيار قارئ آخر تتوفر لديه السورة كاملة:
        </p>
        <div class="input-group">
          <label class="input-label" for="alt-reciter-select">اختر القارئ</label>
          <select id="alt-reciter-select" class="select-field">
            ${fullReciters.map((r) => `<option value="${r.id}">${WIRD.Arabic.escapeHtml(r.name)}</option>`).join('')}
          </select>
        </div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-secondary btn-sm" id="alt-reciter-cancel">إلغاء</button>
        <button type="button" class="btn btn-primary btn-sm" id="alt-reciter-play">▶ الاستماع الآن</button>
      `,
      onMount: () => {
        document.getElementById('alt-reciter-cancel')?.addEventListener('click', WIRD.UI.closeModal);
        document.getElementById('alt-reciter-play')?.addEventListener('click', () => {
          const picked = document.getElementById('alt-reciter-select')?.value || defaultAlt?.id || 'ar.alafasy';
          WIRD.UI.closeModal();
          WIRD.QuranListenAudio.playSurah(surahNo, picked, 0);
        });
      }
    });
  }

  function bindEvents(root, onRerender) {
    const engine = WIRD.QuranListenAudio;
    if (!engine) return;

    root.querySelector('#listen-reciter-select')?.addEventListener('change', (e) => {
      engine.setReciter(e.target.value);
    });

    root.querySelector('#listen-play-btn')?.addEventListener('click', () => engine.togglePlayPause());
    root.querySelector('#listen-prev-surah')?.addEventListener('click', () => engine.prevSurah());
    root.querySelector('#listen-next-surah')?.addEventListener('click', () => engine.nextSurah());
    root.querySelector('#listen-back-15')?.addEventListener('click', () => engine.seekBy(-15));
    root.querySelector('#listen-fwd-15')?.addEventListener('click', () => engine.seekBy(15));
    root.querySelector('#listen-mute-btn')?.addEventListener('click', () => engine.toggleMute());
    root.querySelector('#listen-repeat-btn')?.addEventListener('click', () => engine.toggleRepeatSurah());
    root.querySelector('#listen-autonext-btn')?.addEventListener('click', () => engine.toggleAutoNext());

    const seekEl = root.querySelector('#listen-seek-range');
    if (seekEl) {
      const previewSeek = () => {
        const st = engine.getState();
        const dur = st.duration || 0;
        const pct = Number(seekEl.value || 0) / 10;
        seekEl.style.setProperty('--range-pct', `${pct}%`);
        if (dur > 0) {
          const curEl = document.getElementById('listen-cur-time');
          if (curEl) curEl.textContent = engine.formatTime((pct / 100) * dur);
        }
      };
      const commitSeek = () => {
        const st = engine.getState();
        const dur = st.duration || 0;
        isSeeking = false;
        if (dur > 0) {
          const targetSec = (Number(seekEl.value || 0) / 1000) * dur;
          engine.seekTo(targetSec);
        }
      };
      seekEl.addEventListener('pointerdown', () => { isSeeking = true; });
      seekEl.addEventListener('touchstart', () => { isSeeking = true; }, { passive: true });
      seekEl.addEventListener('input', () => {
        isSeeking = true;
        previewSeek();
      });
      seekEl.addEventListener('change', commitSeek);
      seekEl.addEventListener('pointerup', () => { isSeeking = false; });
    }

    const volEl = root.querySelector('#listen-volume-range');
    if (volEl) {
      volEl.addEventListener('input', (e) => {
        const pct = Number(e.target.value || 0);
        volEl.style.setProperty('--range-pct', `${pct}%`);
        const lbl = document.getElementById('listen-vol-val');
        if (lbl) lbl.textContent = `${pct}%`;
        engine.setVolume(pct / 100);
      });
    }

    // Sleep timer events
    root.querySelector('#listen-sleep-off')?.addEventListener('click', () => engine.clearSleepTimer(false));
    root.querySelectorAll('[data-sleep-min]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.getAttribute('data-sleep-min'));
        engine.setSleepTimer(mins);
      });
    });

    const customSleepInp = root.querySelector('#listen-sleep-custom-input');
    customSleepInp?.addEventListener('input', (e) => {
      customTimerVal = e.target.value;
    });
    root.querySelector('#listen-sleep-custom-btn')?.addEventListener('click', () => {
      const mins = Math.round(Number(customSleepInp?.value || customTimerVal));
      if (!Number.isFinite(mins) || mins < 1 || mins > 360) {
        WIRD.Notify.toast('يرجى إدخال مدة بين 1 و 360 دقيقة', 'warning');
        return;
      }
      engine.setSleepTimer(mins);
    });

    // Surah browser events
    root.querySelectorAll('[data-listen-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        surahFilter = btn.getAttribute('data-listen-filter');
        onRerender();
      });
    });

    const searchInp = root.querySelector('#listen-surah-search');
    searchInp?.addEventListener('input', (e) => {
      surahSearch = e.target.value;
      const pos = e.target.selectionStart;
      onRerender();
      const ref = document.getElementById('listen-surah-search');
      if (ref) {
        ref.focus();
        try { ref.setSelectionRange(pos, pos); } catch (_) {}
      }
    });

    root.querySelector('#listen-surah-clear')?.addEventListener('click', () => {
      surahSearch = '';
      onRerender();
    });

    root.querySelectorAll('[data-listen-surah]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sNum = Number(btn.getAttribute('data-listen-surah'));
        const curRec = engine.getReciter(engine.getState().reciterId);
        if (!engine.isSurahAvailable(sNum, curRec?.id)) {
          promptUnavailableSurahModal(sNum, curRec);
          return;
        }
        engine.selectSurah(sNum);
      });
    });

    if (!unsubMain) {
      unsubMain = engine.subscribe(() => {
        if (WIRD.Router.getCurrentRoute() === 'quran' && WIRD.Pages.Quran?.getActiveView?.() === 'listen') {
          onRerender();
        }
      });
    }
    if (!unsubProgress) {
      unsubProgress = engine.subscribeProgress((st) => {
        if (WIRD.Router.getCurrentRoute() === 'quran' && WIRD.Pages.Quran?.getActiveView?.() === 'listen') {
          syncProgressUI(st);
        }
      });
    }
  }

  WIRD.Pages.QuranListen = {
    renderHtml,
    bindEvents,
    syncProgressUI,
    HEADPHONES_ICON
  };
})(window);

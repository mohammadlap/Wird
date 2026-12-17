/* ==========================================================================
   WIRD | وِرد — Noble Quran Reader, Index, Search, Bookmarks & Audio UI
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let activeView = 'chooser'; // 'chooser' | 'read' | 'listen'
  let activeMode = 'mushaf'; // 'mushaf' | 'index' | 'search' | 'bookmarks'
  let indexSubTab = 'surahs'; // 'surahs' | 'juz' | 'hizb'
  let indexFilter = '';
  let searchQuery = '';
  let currentPage = 1;
  let selectedAyahGlobal = null;
  let searchIndexCache = null;
  let audioUnsubscribe = null;
  let listenChooserUnsub = null;
  let lastCelebrateBanner = '';

  function getSearchIndex() {
    if (searchIndexCache) return searchIndexCache;
    searchIndexCache = (WIRD.QURAN_AYAHS || []).map((a, idx) => ({
      idx,
      surah: a[0],
      ayahInSurah: a[1],
      globalNo: a[2],
      page: a[3],
      text: a[7],
      norm: WIRD.Arabic.normalizeQuranForSearch(a[7])
    }));
    return searchIndexCache;
  }

  function getSurah(surahNo) {
    return WIRD.QURAN_SURAHS?.[Number(surahNo) - 1] || WIRD.QURAN_SURAHS?.[0];
  }

  function getAyahByGlobal(globalNo) {
    const row = WIRD.QURAN_AYAHS?.[Number(globalNo) - 1];
    if (row && row[2] === Number(globalNo)) return row;
    return (WIRD.QURAN_AYAHS || []).find((a) => a[2] === Number(globalNo)) || null;
  }

  function goToPage(pageNum, highlightGlobal = null, savePos = true) {
    const p = Math.max(1, Math.min(604, Number(pageNum) || 1));
    currentPage = p;
    activeMode = 'mushaf';
    const meta = WIRD.QURAN_PAGES_META?.[p - 1];
    if (highlightGlobal) {
      selectedAyahGlobal = highlightGlobal;
    } else if (meta && meta.indices.length > 0) {
      const firstRow = WIRD.QURAN_AYAHS[meta.indices[0]];
      selectedAyahGlobal = firstRow ? firstRow[2] : null;
    }
    if (savePos && meta) {
      const selRow = selectedAyahGlobal ? getAyahByGlobal(selectedAyahGlobal) : WIRD.QURAN_AYAHS[meta.indices[0]];
      WIRD.QuranStore.setLastPosition({
        page: p,
        surah: selRow ? selRow[0] : meta.surahStart,
        ayahInSurah: selRow ? selRow[1] : meta.ayahStart
      });
    }
    render();
  }

  function goToSurahAyah(surahNo, ayahNo = 1) {
    const sNum = Math.max(1, Math.min(114, Number(surahNo) || 1));
    const surahObj = getSurah(sNum);
    const aNum = Math.max(1, Math.min(surahObj?.count || 1, Number(ayahNo) || 1));
    const found = (WIRD.QURAN_AYAHS || []).find((a) => a[0] === sNum && a[1] === aNum);
    if (found) {
      goToPage(found[3], found[2], true);
    } else if (surahObj) {
      goToPage(surahObj.startPage, null, true);
    }
  }

  function openSurahInfoModal(surahNo) {
    const s = getSurah(surahNo);
    if (!s) return;
    WIRD.UI.openModal({
      title: `معلومات ${s.name}`,
      bodyHtml: `
        <div class="hadith-details-grid" style="flex-direction:column;gap:10px;">
          <div class="hadith-detail-item"><strong>رقم السورة:</strong> ${WIRD.Arabic.formatNumber(s.n)}</div>
          <div class="hadith-detail-item"><strong>نوع السورة:</strong> ${WIRD.Arabic.escapeHtml(s.rev)}</div>
          <div class="hadith-detail-item"><strong>عدد الآيات:</strong> ${WIRD.Arabic.formatNumber(s.count)} آية</div>
          <div class="hadith-detail-item"><strong>الصفحات في المصحف:</strong> من صفحة ${WIRD.Arabic.formatNumber(s.startPage)} إلى ${WIRD.Arabic.formatNumber(s.endPage)}</div>
          <div class="hadith-detail-item"><strong>بداية الجزء:</strong> الجزء ${WIRD.Arabic.formatNumber(s.startJuz)}</div>
        </div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-secondary" id="surah-info-close">إغلاق</button>
        <button type="button" class="btn btn-primary" id="surah-info-open">فتح بداية السورة</button>
      `,
      onMount: () => {
        document.getElementById('surah-info-close')?.addEventListener('click', WIRD.UI.closeModal);
        document.getElementById('surah-info-open')?.addEventListener('click', () => {
          WIRD.UI.closeModal();
          goToSurahAyah(s.n, 1);
        });
      }
    });
  }

  function openJumpModal() {
    const pageMeta = WIRD.QURAN_PAGES_META?.[currentPage - 1];
    const currentSurah = getSurah(pageMeta?.surahStart || 1);
    WIRD.UI.openModal({
      title: 'الانتقال السريع في المصحف',
      bodyHtml: `
        <div class="input-group">
          <label class="input-label" for="jump-surah-select">الانتقال إلى سورة وآية</label>
          <div style="display:flex;gap:8px;">
            <select id="jump-surah-select" class="select-field" style="flex:2;">
              ${(WIRD.QURAN_SURAHS || []).map((s) => `
                <option value="${s.n}" ${s.n === currentSurah?.n ? 'selected' : ''}>${WIRD.Arabic.formatNumber(s.n)}. ${WIRD.Arabic.escapeHtml(s.name)} (${s.count})</option>
              `).join('')}
            </select>
            <input type="number" id="jump-ayah-input" class="input-field" aria-label="رقم الآية" min="1" max="${currentSurah?.count || 286}" value="1" placeholder="آية" style="flex:1;" />
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="jump-surah-go" style="align-self:flex-start;">انتقال للسورة والآية</button>
        </div>

        <hr style="border:none;border-top:1px solid var(--border-subtle);width:100%;margin:4px 0;">

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="input-group">
            <label class="input-label" for="jump-juz-select">الجزء (1 - 30)</label>
            <select id="jump-juz-select" class="select-field">
              ${(WIRD.QURAN_JUZ_META || []).map((j) => `
                <option value="${j.startPage}" ${j.juz === pageMeta?.juz ? 'selected' : ''}>الجزء ${WIRD.Arabic.formatNumber(j.juz)} (صـ ${j.startPage})</option>
              `).join('')}
            </select>
          </div>
          <div class="input-group">
            <label class="input-label" for="jump-page-input">رقم الصفحة (1 - 604)</label>
            <div style="display:flex;gap:6px;">
              <input type="number" id="jump-page-input" class="input-field" min="1" max="604" value="${currentPage}" />
              <button type="button" class="btn btn-secondary btn-sm" id="jump-page-go">فتح</button>
            </div>
          </div>
        </div>
      `,
      actionsHtml: `<button type="button" class="btn btn-secondary" id="jump-close">إغلاق</button>`,
      onMount: () => {
        const surahSel = document.getElementById('jump-surah-select');
        const ayahInp = document.getElementById('jump-ayah-input');
        surahSel?.addEventListener('change', () => {
          const s = getSurah(surahSel.value);
          if (ayahInp && s) {
            ayahInp.max = String(s.count);
            ayahInp.value = '1';
          }
        });
        document.getElementById('jump-surah-go')?.addEventListener('click', () => {
          const sNum = Number(surahSel?.value || 1);
          const aNum = Number(ayahInp?.value || 1);
          WIRD.UI.closeModal();
          goToSurahAyah(sNum, aNum);
        });
        document.getElementById('jump-juz-select')?.addEventListener('change', (e) => {
          const pg = Number(e.target.value || 1);
          WIRD.UI.closeModal();
          goToPage(pg);
        });
        document.getElementById('jump-page-go')?.addEventListener('click', () => {
          const pg = Number(document.getElementById('jump-page-input')?.value || 1);
          WIRD.UI.closeModal();
          goToPage(pg);
        });
        document.getElementById('jump-close')?.addEventListener('click', WIRD.UI.closeModal);
      }
    });
  }

  function renderMushafMode(qState, summary) {
    const pageMeta = WIRD.QURAN_PAGES_META?.[currentPage - 1];
    if (!pageMeta) return '';
    const pageAyahs = pageMeta.indices.map((i) => WIRD.QURAN_AYAHS[i]);
    const hizbNo = Math.ceil((pageMeta.hizbQuarter || 1) / 4);
    const isPageDone = WIRD.QuranStore.isPageConfirmedInKhatmah(currentPage);
    const fontSize = Number(qState.reader?.fontSize || 24);
    const isReadingNight = Boolean(qState.reader?.nightMode);
    const audioState = WIRD.QuranAudio.getState();

    const firstSurah = getSurah(pageMeta.surahStart);
    const lastSurah = getSurah(pageMeta.surahEnd);
    const surahHeadingText =
      firstSurah?.n === lastSurah?.n
        ? firstSurah?.name
        : `${firstSurah?.clean} — ${lastSurah?.clean}`;

    // Build flowing Mushaf HTML with Surah headers whenever ayahInSurah === 1
    let flowHtml = '';
    for (const ay of pageAyahs) {
      const [sNum, aNum, globalNo, , , , sajda, text] = ay;
      if (aNum === 1) {
        const sObj = getSurah(sNum);
        flowHtml += `
          <div class="mushaf-surah-banner">
            <span class="mushaf-surah-title">${WIRD.Arabic.escapeHtml(sObj.name)}</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="pill pill-berry">${WIRD.Arabic.escapeHtml(sObj.rev)} • ${WIRD.Arabic.formatNumber(sObj.count)} آية</span>
              <button type="button" class="btn btn-ghost btn-sm" data-surah-info="${sNum}" style="padding:4px 8px;">معلومات</button>
            </div>
          </div>
        `;
        if (sNum !== 1 && sNum !== 9) {
          flowHtml += `<div class="mushaf-bismillah">${WIRD.Arabic.escapeHtml(WIRD.QURAN_BISMILLAH)}</div>`;
        }
      }

      const isSelected = selectedAyahGlobal === globalNo;
      const isPlaying = audioState.globalNo === globalNo && (audioState.playing || audioState.loading);
      flowHtml += `
        <span class="mushaf-ayah ${isSelected ? 'is-selected' : ''} ${isPlaying ? 'is-playing' : ''}" data-ayah-global="${globalNo}" id="ayah-node-${globalNo}">
          ${WIRD.Arabic.escapeHtml(text)}
          ${sajda ? '<span class="ayah-sajda-mark" title="سجدة تلاوة">۩ سجدة</span>' : ''}
          <span class="ayah-end-mark">﴿${WIRD.Arabic.toArabicDigits(aNum)}﴾</span>
        </span>
      `;
    }

    const selAyah = selectedAyahGlobal ? getAyahByGlobal(selectedAyahGlobal) : pageAyahs[0];
    const selSurah = selAyah ? getSurah(selAyah[0]) : firstSurah;
    const isSelBookmarked = selAyah ? WIRD.QuranStore.isBookmarked(selAyah[2]) : false;

    return `
      ${lastCelebrateBanner ? `
        <div class="celebration-callout" id="quran-celebrate-banner">
          <span style="font-size:1.45rem;">✨</span>
          <div style="flex:1;font-size:0.9rem;font-weight:700;">${WIRD.Arabic.escapeHtml(lastCelebrateBanner)}</div>
          <button type="button" class="icon-btn" id="dismiss-celebrate-banner" aria-label="إغلاق">${WIRD.UI.icon('close')}</button>
        </div>
      ` : ''}

      <!-- Reader Toolbar -->
      <section class="card quran-topbar-card">
        <div class="quran-toolbar-controls">
          <button type="button" class="btn btn-secondary btn-sm" id="quran-jump-btn">
            ${WIRD.UI.icon('book')}
            <span>انتقال سريع</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="quran-font-dec" aria-label="تصغير الخط">أ-</button>
          <span style="font-size:0.8rem;font-weight:700;min-width:32px;text-align:center;" id="quran-font-val">${fontSize}</span>
          <button type="button" class="btn btn-secondary btn-sm" id="quran-font-inc" aria-label="تكبير الخط">أ+</button>
          <button type="button" class="btn ${isReadingNight ? 'btn-plum' : 'btn-secondary'} btn-sm" id="quran-night-toggle" title="الوضع الليلي للقراءة">
            ${WIRD.UI.icon(isReadingNight ? 'sun' : 'moon')}
            <span>${isReadingNight ? 'إضاءة نهارية' : 'وضع ليلي للقراءة'}</span>
          </button>
        </div>
        <div class="quran-toolbar-controls">
          <select id="quran-reciter-select" class="select-field" style="width:auto;padding:6px 10px;font-size:0.82rem;" aria-label="اختيار القارئ">
            ${(WIRD.QURAN_RECITERS || []).map((r) => `
              <option value="${r.id}" ${r.id === (qState.reader?.reciterId || 'ar.alafasy') ? 'selected' : ''}>${WIRD.Arabic.escapeHtml(r.name)}</option>
            `).join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="quran-play-page-btn">
            <span>▶</span>
            <span>تلاوة الصفحة</span>
          </button>
        </div>
      </section>

      <!-- Mushaf Page Frame -->
      <section class="mushaf-shell ${isReadingNight ? 'mushaf-night' : ''}" style="--mushaf-font-size:${fontSize}px;">
        <div class="mushaf-inner-frame">
          <div class="mushaf-meta-bar">
            <span>${WIRD.Arabic.escapeHtml(surahHeadingText)}</span>
            <span>الجزء ${WIRD.Arabic.formatNumber(pageMeta.juz)} • الحزب ${WIRD.Arabic.formatNumber(hizbNo)}</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <span>صفحة ${WIRD.Arabic.formatNumber(currentPage)} / 604</span>
              ${isPageDone
                ? '<span class="pill pill-success">تم تأكيد القراءة ✓</span>'
                : '<span class="pill">غير مؤكدة بعد</span>'}
            </div>
          </div>

          <div class="mushaf-text-flow" id="mushaf-text-flow">${flowHtml}</div>

          ${selAyah ? `
            <div class="ayah-action-panel" id="ayah-action-panel">
              <div style="font-size:0.84rem;font-weight:700;">
                الآية المحددة: ${WIRD.Arabic.escapeHtml(selSurah?.clean || '')} (${WIRD.Arabic.formatNumber(selAyah[1])})
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <button type="button" class="btn btn-primary btn-sm" id="ayah-play-btn">▶ استماع</button>
                <button type="button" class="btn btn-secondary btn-sm" id="ayah-bookmark-btn">
                  ${isSelBookmarked ? '★ إزالة العلامة' : '☆ علامة مرجعية'}
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="ayah-copy-btn">
                  ${WIRD.UI.icon('copy')}
                  <span>نسخ</span>
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="ayah-share-btn">
                  ${WIRD.UI.icon('share')}
                  <span>مشاركة</span>
                </button>
              </div>
            </div>
          ` : ''}

          <div class="mushaf-footer-controls">
            <button type="button" class="btn btn-secondary" id="mushaf-prev-page" ${currentPage <= 1 ? 'disabled' : ''}>
              السابقة (${WIRD.Arabic.formatNumber(Math.max(1, currentPage - 1))})
            </button>

            ${isPageDone ? `
              <div style="display:flex;gap:8px;flex:1;min-width:210px;justify-content:center;flex-wrap:wrap;">
                <span class="btn btn-secondary" style="background:var(--color-success-bg);color:var(--color-success);border-color:rgba(62,142,110,0.3);cursor:default;">
                  ${WIRD.UI.icon('check')}
                  <span>تم تأكيد قراءة الصفحة</span>
                </span>
                <button type="button" class="btn btn-ghost btn-sm" id="mushaf-unconfirm-page" title="إلغاء تأكيد هذه الصفحة">تراجع</button>
              </div>
            ` : `
              <button type="button" class="btn btn-primary mushaf-confirm-btn" id="mushaf-confirm-page">
                ${WIRD.UI.icon('check')}
                <span>إتمام القراءة (صفحة ${WIRD.Arabic.formatNumber(currentPage)})</span>
              </button>
            `}

            <button type="button" class="btn btn-secondary" id="mushaf-next-page" ${currentPage >= 604 ? 'disabled' : ''}>
              التالية (${WIRD.Arabic.formatNumber(Math.min(604, currentPage + 1))})
            </button>
          </div>
        </div>
      </section>

      <!-- Mini Daily Goal Strip below Mushaf -->
      <section class="card" style="padding:14px 16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
          <span style="font-size:0.86rem;font-weight:700;">
            هدف اليوم: ${WIRD.Arabic.formatNumber(summary.periods.todayPages)} / ${WIRD.Arabic.formatNumber(summary.goalPages)} صفحة (${summary.dailyGoalPct}%)
          </span>
          <span style="font-size:0.82rem;color:var(--text-muted);">
            تقدم الختمة: ${WIRD.Arabic.formatNumber(summary.currentKhatmahPages)} / 604 (${summary.khatmahPct}%)
          </span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${summary.dailyGoalPct >= 100 ? 'is-complete' : ''}" style="width:${summary.dailyGoalPct}%"></div>
        </div>
      </section>
    `;
  }

  function renderIndexMode(qState, summary) {
    const readPagesSet = new Set(qState.currentKhatmah?.readPages || []);
    const normFilter = WIRD.Arabic.normalizeArabic(indexFilter);

    let listHtml = '';
    if (indexSubTab === 'surahs') {
      const filtered = (WIRD.QURAN_SURAHS || []).filter((s) => {
        if (!normFilter) return true;
        return WIRD.Arabic.normalizeArabic(`${s.n} ${s.name} ${s.clean} ${s.rev}`).includes(normFilter);
      });
      listHtml = `
        <div class="quran-index-grid">
          ${filtered.map((s) => {
            const totalPages = Math.max(1, s.endPage - s.startPage + 1);
            let donePages = 0;
            for (let p = s.startPage; p <= s.endPage; p++) {
              if (readPagesSet.has(p)) donePages++;
            }
            return `
              <button type="button" class="surah-index-card" data-open-surah="${s.n}">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                  <span class="surah-num-badge">${WIRD.Arabic.formatNumber(s.n)}</span>
                  <div style="min-width:0;">
                    <div style="font-weight:700;font-size:0.98rem;">${WIRD.Arabic.escapeHtml(s.name)}</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(s.rev)} • ${WIRD.Arabic.formatNumber(s.count)} آية • صـ ${WIRD.Arabic.formatNumber(s.startPage)}</div>
                  </div>
                </div>
                <span class="pill ${donePages >= totalPages ? 'pill-success' : ''}" style="font-size:0.72rem;">
                  ${donePages}/${totalPages}
                </span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    } else if (indexSubTab === 'juz') {
      listHtml = `
        <div class="quran-index-grid">
          ${(WIRD.QURAN_JUZ_META || []).map((j) => {
            const jInfo = summary.juzList[j.juz - 1];
            const firstS = getSurah(j.firstSurah);
            return `
              <button type="button" class="surah-index-card" data-open-page="${j.startPage}">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="surah-num-badge">${WIRD.Arabic.formatNumber(j.juz)}</span>
                  <div>
                    <div style="font-weight:700;font-size:0.96rem;">الجزء ${WIRD.Arabic.formatNumber(j.juz)}</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(firstS?.clean || '')} (${j.firstAyah}) • صـ ${j.startPage}–${j.endPage}</div>
                  </div>
                </div>
                <span class="pill ${jInfo?.completed ? 'pill-success' : 'pill-berry'}" style="font-size:0.72rem;">
                  ${jInfo?.pct || 0}%
                </span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    } else {
      listHtml = `
        <div class="quran-index-grid">
          ${(WIRD.QURAN_HIZB_META || []).map((h) => {
            const firstS = getSurah(h.firstSurah);
            return `
              <button type="button" class="surah-index-card" data-open-page="${h.startPage}">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="surah-num-badge">${WIRD.Arabic.formatNumber(h.hizb)}</span>
                  <div>
                    <div style="font-weight:700;font-size:0.95rem;">الحزب ${WIRD.Arabic.formatNumber(h.hizb)}</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);">الجزء ${h.juz} • ${WIRD.Arabic.escapeHtml(firstS?.clean || '')} (${h.firstAyah})</div>
                  </div>
                </div>
                <span class="pill" style="font-size:0.72rem;">صـ ${h.startPage}</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    return `
      <section class="card" style="padding:14px 16px;margin-bottom:14px;">
        <div class="tabs-scroll" style="padding-bottom:8px;">
          <button type="button" class="tab-chip ${indexSubTab === 'surahs' ? 'active' : ''}" data-index-sub="surahs">السور (114)</button>
          <button type="button" class="tab-chip ${indexSubTab === 'juz' ? 'active' : ''}" data-index-sub="juz">الأجزاء (30)</button>
          <button type="button" class="tab-chip ${indexSubTab === 'hizb' ? 'active' : ''}" data-index-sub="hizb">الأحزاب (60)</button>
        </div>
        ${indexSubTab === 'surahs' ? `
          <div class="search-box">
            <span class="search-icon">${WIRD.UI.icon('search')}</span>
            <input type="search" id="quran-index-filter" class="input-field" aria-label="تصفية السور باسم السورة أو رقمها" value="${WIRD.Arabic.escapeHtml(indexFilter)}" placeholder="تصفية السور باسم السورة أو رقمها..." />
          </div>
        ` : ''}
      </section>
      ${listHtml}
    `;
  }

  function renderSearchMode() {
    const normQ = WIRD.Arabic.normalizeArabic(searchQuery);
    let results = [];
    let totalFound = 0;

    if (normQ.length >= 2) {
      const idx = getSearchIndex();
      for (const item of idx) {
        if (item.norm.includes(normQ)) {
          totalFound++;
          if (results.length < 60) results.push(item);
        }
      }
    }

    return `
      <section class="card" style="margin-bottom:14px;">
        <h2 class="section-title" style="font-size:1rem;margin-bottom:10px;">${WIRD.UI.icon('search')} <span>البحث في القرآن الكريم</span></h2>
        <div class="search-box">
          <span class="search-icon">${WIRD.UI.icon('search')}</span>
          <input type="search" id="quran-ayah-search-input" class="input-field" aria-label="ابحث في آيات القرآن" value="${WIRD.Arabic.escapeHtml(searchQuery)}" placeholder="اكتب كلمة أو جزءاً من آية (مثال: الرحمن، الصبر، الله لا إله)..." />
          ${searchQuery ? `<button type="button" class="search-clear-btn" id="quran-ayah-search-clear" aria-label="مسح البحث">${WIRD.UI.icon('close')}</button>` : ''}
        </div>
      </section>

      ${normQ.length < 2 ? `
        <div class="card">
          <p style="margin:0 0 10px;font-size:0.86rem;color:var(--text-secondary);">كلمات مقترحة للبحث في آيات القرآن الكريم:</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${['الرحمن', 'اطمئن', 'الصبر', 'ادعوني', 'الهدى', 'التقوى'].map((w) => `
              <button type="button" class="preset-pill" data-q-term="${w}">${w}</button>
            `).join('')}
          </div>
        </div>
      ` : results.length === 0 ? `
        <div class="empty-state">
          <div class="empty-state-icon">${WIRD.UI.icon('search')}</div>
          <h3>لا توجد آيات مطابقة لـ «${WIRD.Arabic.escapeHtml(searchQuery)}»</h3>
          <p>تحقق من التهجئة أو جرّب كلمة أخرى من الآية.</p>
        </div>
      ` : `
        <p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-muted);">
          عدد النتائج: <strong>${WIRD.Arabic.formatNumber(totalFound)}</strong> ${totalFound > 60 ? '(يُعرض أول 60 نتيجة)' : ''}
        </p>
        <div class="adhkar-list">
          ${results.map((r) => {
            const s = getSurah(r.surah);
            return `
              <article class="card">
                <div class="dhikr-meta-top">
                  <span class="pill pill-berry">${WIRD.Arabic.escapeHtml(s?.name || '')} • الآية ${WIRD.Arabic.formatNumber(r.ayahInSurah)}</span>
                  <span class="pill">صفحة ${WIRD.Arabic.formatNumber(r.page)}</span>
                </div>
                <p class="mushaf-text-flow" style="font-size:1.35rem;line-height:2.1;margin:10px 0;">
                  ${WIRD.Arabic.escapeHtml(r.text)} <span class="ayah-end-mark">﴿${WIRD.Arabic.toArabicDigits(r.ayahInSurah)}﴾</span>
                </p>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm" data-goto-ayah="${r.page}:${r.globalNo}">فتح في المصحف</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-play-search-ayah="${r.globalNo}">▶ استماع</button>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  function renderBookmarksMode(qState) {
    const bookmarks = qState.bookmarks || [];
    if (bookmarks.length === 0) {
      return `
        <div class="empty-state">
          <div class="empty-state-icon">${WIRD.UI.icon('star')}</div>
          <h3>لا توجد علامات مرجعية محفوظة</h3>
          <p>اضغط على أي آية أثناء القراءة في المصحف ثم اختر «علامة مرجعية» لحفظها والعودة إليها سريعاً.</p>
          <button type="button" class="btn btn-primary btn-sm" id="bm-open-mushaf">العودة للمصحف</button>
        </div>
      `;
    }
    return `
      <div class="adhkar-list">
        ${bookmarks.map((b) => {
          const ay = getAyahByGlobal(b.globalNo);
          const s = getSurah(b.surah);
          return `
            <article class="card">
              <div class="dhikr-meta-top">
                <span class="pill pill-berry">${WIRD.Arabic.escapeHtml(s?.name || b.surahName)} • الآية ${WIRD.Arabic.formatNumber(b.ayahInSurah)}</span>
                <button type="button" class="icon-btn" data-remove-bm="${b.globalNo}" aria-label="حذف العلامة">${WIRD.UI.icon('trash')}</button>
              </div>
              <p class="mushaf-text-flow" style="font-size:1.3rem;line-height:2.1;margin:10px 0;">
                ${WIRD.Arabic.escapeHtml(ay ? ay[7] : b.textSnippet)}
              </p>
              <div style="display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap;">
                <span style="font-size:0.8rem;color:var(--text-muted);">صفحة ${WIRD.Arabic.formatNumber(b.page)}</span>
                <button type="button" class="btn btn-primary btn-sm" data-goto-ayah="${b.page}:${b.globalNo}">انتقال إلى الآية</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderAudioBar() {
    const audioState = WIRD.QuranAudio.getState();
    if (!audioState.globalNo) return '';
    const s = getSurah(audioState.surah);
    const reciter = (WIRD.QURAN_RECITERS || []).find((r) => r.id === audioState.reciterId);
    return `
      <section class="quran-audio-bar" aria-label="مشغل التلاوة الصوتية">
        <div style="min-width:0;">
          <div style="font-weight:700;font-size:0.9rem;">
            ${WIRD.Arabic.escapeHtml(s?.name || '')} • الآية ${WIRD.Arabic.formatNumber(audioState.ayahInSurah)}
          </div>
          <div style="font-size:0.76rem;opacity:0.86;">
            ${WIRD.Arabic.escapeHtml(reciter?.name || '')} ${audioState.loading ? '— جاري التحميل...' : ''}
          </div>
        </div>
        <div class="audio-controls-group">
          <button type="button" class="audio-btn" id="audio-prev-btn" title="الآية السابقة" aria-label="الآية السابقة">⏮</button>
          <button type="button" class="audio-btn is-primary" id="audio-toggle-btn" title="تشغيل أو إيقاف" aria-label="تشغيل أو إيقاف">
            ${audioState.playing ? '⏸' : '▶'}
          </button>
          <button type="button" class="audio-btn" id="audio-next-btn" title="الآية التالية" aria-label="الآية التالية">⏭</button>
          <button type="button" class="audio-btn ${audioState.repeatAyah ? 'is-active' : ''}" id="audio-repeat-btn" title="تكرار الآية" aria-label="تكرار الآية">🔁</button>
          <button type="button" class="audio-btn" id="audio-stop-btn" title="إغلاق المشغل" aria-label="إغلاق المشغل">✕</button>
        </div>
      </section>
    `;
  }

  function renderViewSwitcher() {
    const listenSt = WIRD.QuranListenAudio?.getState?.();
    const listenLive = Boolean(listenSt?.playing);
    const sleepActive = (listenSt?.sleepRemainingSec || 0) > 0;
    const headphones = WIRD.Pages.QuranListen?.HEADPHONES_ICON || WIRD.UI.icon('sparkles');

    return `
      <div class="quran-view-switcher" role="navigation" aria-label="اختيار وضع القرآن الكريم">
        <button type="button" class="quran-switch-tab ${activeView === 'read' ? 'is-active' : ''}" data-choose-view="read">
          ${WIRD.UI.icon('book')}
          <span>القراءة</span>
        </button>
        <button type="button" class="quran-switch-tab ${activeView === 'listen' ? 'is-active' : ''}" data-choose-view="listen">
          ${headphones}
          <span>الاستماع</span>
          ${listenLive ? '<span class="quran-live-dot" title="قيد التشغيل"></span>' : ''}
          ${sleepActive ? '<span class="quran-timer-badge">⏱</span>' : ''}
        </button>
        <button type="button" class="quran-switch-home" data-choose-view="chooser" title="العودة إلى اختيار القراءة أو الاستماع">
          الواجهتان
        </button>
      </div>
    `;
  }

  function renderChooserHtml(qState, summary) {
    const lastPosSurah = getSurah(qState.lastPosition?.surah || 1);
    const lastPage = qState.lastPosition?.page || 1;
    const listenEngine = WIRD.QuranListenAudio;
    const listenSt = listenEngine?.getState?.();
    const listenSurah = getSurah(listenSt?.surah || 1);
    const listenReciter = listenEngine?.getReciter?.(listenSt?.reciterId);
    const listenRecitersCount = (listenEngine?.getReciters?.() || []).length || 8;
    const headphones = WIRD.Pages.QuranListen?.HEADPHONES_ICON || WIRD.UI.icon('sparkles');

    const listenPos = listenSt?.currentTime || 0;
    const listenDur = listenSt?.duration || 0;
    const listenTimeText =
      listenPos > 2
        ? `استكمال عند ${listenEngine.formatTime(listenPos)}${listenDur > 0 ? ` / ${listenEngine.formatTime(listenDur)}` : ''}`
        : `${WIRD.Arabic.formatNumber(listenRecitersCount)} قرّاء • سور كاملة موثوقة`;
    const sleepSec = listenSt?.sleepRemainingSec || 0;

    return `
      <section class="quran-gateway-grid" aria-label="اختر قسم القراءة أو الاستماع">
        <button type="button" class="quran-choice-card quran-choice-read" data-choose-view="read">
          <div class="quran-choice-top">
            <span class="quran-choice-badge">١ • المصحف والتفسير</span>
            <span class="quran-choice-icon-wrap" aria-hidden="true">${WIRD.UI.icon('book')}</span>
          </div>
          <h2 class="quran-choice-title">القراءة</h2>
          <p class="quran-choice-desc">
            تلاوة المصحف الشريف صفحة بصفحة مع التفسير، الفهرس، البحث في الآيات، العلامات المرجعية ومتابعة الختمة اليومية.
          </p>
          <div class="quran-choice-meta">
            <span class="pill pill-rose">آخر موضع: ${WIRD.Arabic.escapeHtml(lastPosSurah?.clean || 'الفاتحة')} • ص ${WIRD.Arabic.formatNumber(lastPage)}</span>
            <span class="pill pill-berry">الختمة ${WIRD.Arabic.formatNumber(summary.khatmahPct)}% • اليوم ${WIRD.Arabic.formatNumber(summary.periods.todayPages)}/${WIRD.Arabic.formatNumber(summary.goalPages)}</span>
          </div>
          <span class="quran-choice-cta">
            <span>فتح صفحة القراءة</span>
            <span>←</span>
          </span>
        </button>

        <button type="button" class="quran-choice-card quran-choice-listen" data-choose-view="listen">
          <div class="quran-choice-top">
            <span class="quran-choice-badge quran-choice-badge-listen">٢ • مشغل السور الكاملة</span>
            <span class="quran-choice-icon-wrap is-plum" aria-hidden="true">${headphones}</span>
          </div>
          <h2 class="quran-choice-title">الاستماع</h2>
          <p class="quran-choice-desc">
            استماع متواصل للسور كاملة بصوت نخبة من القرّاء منهم مشاري العفاسي وعبد الرحمن مسعد، مع حفظ موضعك ومؤقت إيقاف تلقائي.
          </p>
          <div class="quran-choice-meta">
            <span class="pill pill-plum">${listenSt?.playing ? '🔊 قيد التشغيل: ' : 'آخر تلاوة: '}${WIRD.Arabic.escapeHtml(listenSurah?.clean || 'الفاتحة')} • ${WIRD.Arabic.escapeHtml(listenReciter?.shortName || 'العفاسي')}</span>
            <span class="pill pill-gold">${WIRD.Arabic.escapeHtml(listenTimeText)}${sleepSec > 0 ? ` • ⏱ ${listenEngine.formatTime(sleepSec)}` : ''}</span>
          </div>
          <span class="quran-choice-cta is-plum">
            <span>فتح صفحة الاستماع</span>
            <span>←</span>
          </span>
        </button>
      </section>
    `;
  }

  function render() {
    const root = document.getElementById('page-quran');
    if (!root) return;

    const isFreshMount = root.children.length === 0;
    const params = WIRD.Router.getParams();
    const qState = WIRD.QuranStore.getState();

    if (isFreshMount) {
      if (params.page || params.surah || params.tab || params.view === 'read') {
        activeView = 'read';
      } else if (params.view === 'listen') {
        activeView = 'listen';
      } else {
        activeView = 'chooser';
      }
    }

    if (params.tab && ['mushaf', 'index', 'search', 'bookmarks'].includes(params.tab)) {
      activeMode = params.tab;
    }
    if (params.page) {
      currentPage = Math.max(1, Math.min(604, Number(params.page) || 1));
      activeMode = 'mushaf';
    } else if (params.surah) {
      const s = getSurah(params.surah);
      const aNum = Number(params.ayah || 1);
      const found = (WIRD.QURAN_AYAHS || []).find((x) => x[0] === s.n && x[1] === aNum);
      if (found) {
        currentPage = found[3];
        selectedAyahGlobal = found[2];
      } else if (s) {
        currentPage = s.startPage;
      }
      activeMode = 'mushaf';
    } else if (!params._initDone && currentPage === 1 && qState.lastPosition?.page) {
      currentPage = qState.lastPosition.page;
    }

    const summary = WIRD.QuranMotivation.getSummary(qState);
    const lastPosSurah = getSurah(qState.lastPosition?.surah || 1);

    const headerSubtitle =
      activeView === 'chooser'
        ? 'اختر القراءة في المصحف أو الاستماع للسور كاملة مع مؤقت النوم'
        : activeView === 'listen'
          ? 'استماع كامل للسور بصوت نخبة من القرّاء ومؤقت إيقاف تلقائي'
          : `${WIRD.Arabic.escapeHtml(summary.currentLevel.icon)} ${WIRD.Arabic.escapeHtml(summary.currentLevel.title)} • آخر موضع: ${WIRD.Arabic.escapeHtml(lastPosSurah?.clean || 'الفاتحة')} (${WIRD.Arabic.formatNumber(qState.lastPosition?.page || 1)})`;

    let bodyHtml = '';
    if (activeView === 'chooser') {
      bodyHtml = renderChooserHtml(qState, summary);
    } else if (activeView === 'listen') {
      bodyHtml = `
        ${renderViewSwitcher()}
        ${WIRD.Pages.QuranListen?.renderHtml?.() || ''}
      `;
    } else {
      bodyHtml = `
        ${renderViewSwitcher()}
        <!-- Mode Tabs -->
        <div class="tabs-scroll" style="flex-wrap:wrap;overflow-x:visible;" role="tablist" aria-label="أقسام القرآن الكريم">
          <button type="button" class="tab-chip ${activeMode === 'mushaf' ? 'active' : ''}" data-q-mode="mushaf">المصحف الإلكتروني</button>
          <button type="button" class="tab-chip ${activeMode === 'index' ? 'active' : ''}" data-q-mode="index">الفهرس (السور والأجزاء)</button>
          <button type="button" class="tab-chip ${activeMode === 'search' ? 'active' : ''}" data-q-mode="search">البحث في الآيات</button>
          <button type="button" class="tab-chip ${activeMode === 'bookmarks' ? 'active' : ''}" data-q-mode="bookmarks">العلامات المرجعية (${qState.bookmarks?.length || 0})</button>
        </div>

        ${activeMode === 'mushaf' ? renderMushafMode(qState, summary) : ''}
        ${activeMode === 'index' ? renderIndexMode(qState, summary) : ''}
        ${activeMode === 'search' ? renderSearchMode() : ''}
        ${activeMode === 'bookmarks' ? renderBookmarksMode(qState) : ''}

        ${renderAudioBar()}
      `;
    }

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('book')} <span>القرآن الكريم</span></h1>
          <p class="section-subtitle">${headerSubtitle}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-plum btn-sm" id="quran-goto-journey">
            <span>${summary.currentLevel.icon}</span>
            <span>رحلتي مع القرآن</span>
          </button>
        </div>
      </section>

      ${bodyHtml}
    `;

    bindEvents(root, qState);
  }

  function bindEvents(root, qState) {
    root.querySelector('#quran-goto-journey')?.addEventListener('click', () => WIRD.Router.navigate('quran-journey'));

    root.querySelectorAll('[data-choose-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextView = btn.getAttribute('data-choose-view');
        if (!['chooser', 'read', 'listen'].includes(nextView) || nextView === activeView) return;
        activeView = nextView;
        render();
        if (typeof global.scrollTo === 'function') {
          global.scrollTo({ top: 0, behavior: 'auto' });
        }
      });
    });

    if (activeView === 'listen') {
      WIRD.Pages.QuranListen?.bindEvents?.(root, render);
    }

    root.querySelectorAll('[data-q-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeMode = btn.getAttribute('data-q-mode');
        render();
      });
    });

    // Mushaf events
    root.querySelector('#dismiss-celebrate-banner')?.addEventListener('click', () => {
      lastCelebrateBanner = '';
      render();
    });

    root.querySelector('#quran-jump-btn')?.addEventListener('click', openJumpModal);

    root.querySelector('#quran-font-inc')?.addEventListener('click', () => {
      const next = Math.min(34, Number(qState.reader?.fontSize || 24) + 2);
      WIRD.QuranStore.updateReaderSettings({ fontSize: next });
      render();
    });

    root.querySelector('#quran-font-dec')?.addEventListener('click', () => {
      const next = Math.max(18, Number(qState.reader?.fontSize || 24) - 2);
      WIRD.QuranStore.updateReaderSettings({ fontSize: next });
      render();
    });

    root.querySelector('#quran-night-toggle')?.addEventListener('click', () => {
      WIRD.QuranStore.updateReaderSettings({ nightMode: !qState.reader?.nightMode });
      render();
    });

    root.querySelector('#quran-reciter-select')?.addEventListener('change', (e) => {
      WIRD.QuranAudio.setReciter(e.target.value);
    });

    root.querySelector('#quran-play-page-btn')?.addEventListener('click', () => {
      const meta = WIRD.QURAN_PAGES_META?.[currentPage - 1];
      if (!meta || !meta.indices.length) return;
      const firstGlobal = selectedAyahGlobal || WIRD.QURAN_AYAHS[meta.indices[0]][2];
      WIRD.QuranAudio.playGlobalAyah(firstGlobal);
    });

    root.querySelectorAll('[data-surah-info]').forEach((btn) => {
      btn.addEventListener('click', () => openSurahInfoModal(Number(btn.getAttribute('data-surah-info'))));
    });

    root.querySelectorAll('.mushaf-ayah').forEach((el) => {
      el.addEventListener('click', () => {
        const gNo = Number(el.getAttribute('data-ayah-global'));
        selectedAyahGlobal = gNo;
        const row = getAyahByGlobal(gNo);
        if (row) {
          WIRD.QuranStore.setLastPosition({ page: row[3], surah: row[0], ayahInSurah: row[1] });
        }
        render();
      });
    });

    root.querySelector('#ayah-play-btn')?.addEventListener('click', () => {
      if (selectedAyahGlobal) WIRD.QuranAudio.playGlobalAyah(selectedAyahGlobal);
    });

    root.querySelector('#ayah-bookmark-btn')?.addEventListener('click', () => {
      if (!selectedAyahGlobal) return;
      const row = getAyahByGlobal(selectedAyahGlobal);
      if (!row) return;
      const { added } = WIRD.QuranStore.toggleBookmark({
        surah: row[0],
        ayahInSurah: row[1],
        globalNo: row[2],
        page: row[3],
        text: row[7]
      });
      WIRD.Notify.toast(added ? 'تم حفظ العلامة المرجعية للآية' : 'تمت إزالة العلامة المرجعية');
      render();
    });

    root.querySelector('#ayah-copy-btn')?.addEventListener('click', () => {
      if (!selectedAyahGlobal) return;
      const row = getAyahByGlobal(selectedAyahGlobal);
      if (!row) return;
      const s = getSurah(row[0]);
      WIRD.UI.copyText(`﴿${row[7]}﴾ [${s?.clean}: ${row[1]}]`);
    });

    root.querySelector('#ayah-share-btn')?.addEventListener('click', () => {
      if (!selectedAyahGlobal) return;
      const row = getAyahByGlobal(selectedAyahGlobal);
      if (!row) return;
      const s = getSurah(row[0]);
      WIRD.UI.shareText({
        title: `${s?.name} — الآية ${row[1]}`,
        text: `﴿${row[7]}﴾ [${s?.clean}: ${row[1]}]`
      });
    });

    root.querySelector('#mushaf-prev-page')?.addEventListener('click', () => {
      if (currentPage > 1) goToPage(currentPage - 1, null, true);
    });

    root.querySelector('#mushaf-next-page')?.addEventListener('click', () => {
      if (currentPage < 604) goToPage(currentPage + 1, null, true);
    });

    root.querySelector('#mushaf-confirm-page')?.addEventListener('click', () => {
      const res = WIRD.QuranStore.confirmPageRead(currentPage);
      WIRD.Notify.vibrate(18);
      if (res.alreadyRead) {
        WIRD.Notify.toast('هذه الصفحة مؤكدة بالفعل في الختمة الحالية');
        return;
      }
      const messages = [`تم تأكيد قراءة صفحة ${WIRD.Arabic.formatNumber(currentPage)} (+${WIRD.Arabic.formatNumber(res.ayahCount)} آية)`];
      if (res.dailyGoalJustReached) {
        messages.push('تقبّل الله منك! حققت هدفك اليومي في قراءة القرآن.');
        lastCelebrateBanner = 'ما شاء الله! حققت هدفك القرآني اليوم، بارك الله في وقتك وزادك توفيقاً.';
        WIRD.Notify.vibrate([30, 40, 50]);
      }
      if (res.levelUp) {
        lastCelebrateBanner = `مبارك! انتقلت إلى مستوى «${res.levelUp.icon} ${res.levelUp.title}» — ${res.levelUp.message}`;
        messages.push(`مستوى جديد: ${res.levelUp.title}`);
      }
      if (res.newBadges && res.newBadges.length > 0) {
        messages.push(`فتحت شارة: ${res.newBadges.map((b) => b.title).join('، ')}`);
      }
      if (res.khatmahCompletedNow) {
        lastCelebrateBanner = 'مبارك! أتممت جميع صفحات الختمة الحالية (604 صفحة). يمكنك تسجيلها الآن من لوحة رحلتي مع القرآن.';
      }
      WIRD.Notify.toast(messages.join(' • '), res.dailyGoalJustReached || res.levelUp ? 'celebrate' : 'success', 3800);
      render();
    });

    root.querySelector('#mushaf-unconfirm-page')?.addEventListener('click', () => {
      WIRD.QuranStore.unconfirmPageRead(currentPage);
      WIRD.Notify.toast('تم التراجع عن تأكيد هذه الصفحة');
      render();
    });

    // Index events
    root.querySelectorAll('[data-index-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        indexSubTab = btn.getAttribute('data-index-sub');
        render();
      });
    });

    const filterInp = root.querySelector('#quran-index-filter');
    filterInp?.addEventListener('input', (e) => {
      indexFilter = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const ref = document.getElementById('quran-index-filter');
      if (ref) {
        ref.focus();
        try { ref.setSelectionRange(pos, pos); } catch (_) {}
      }
    });

    root.querySelectorAll('[data-open-surah]').forEach((btn) => {
      btn.addEventListener('click', () => goToSurahAyah(Number(btn.getAttribute('data-open-surah')), 1));
    });

    root.querySelectorAll('[data-open-page]').forEach((btn) => {
      btn.addEventListener('click', () => goToPage(Number(btn.getAttribute('data-open-page')), null, true));
    });

    // Search events
    const searchInp = root.querySelector('#quran-ayah-search-input');
    searchInp?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const ref = document.getElementById('quran-ayah-search-input');
      if (ref) {
        ref.focus();
        try { ref.setSelectionRange(pos, pos); } catch (_) {}
      }
    });

    root.querySelector('#quran-ayah-search-clear')?.addEventListener('click', () => {
      searchQuery = '';
      render();
    });

    root.querySelectorAll('[data-q-term]').forEach((btn) => {
      btn.addEventListener('click', () => {
        searchQuery = btn.getAttribute('data-q-term');
        render();
      });
    });

    root.querySelectorAll('[data-goto-ayah]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [pg, gNo] = btn.getAttribute('data-goto-ayah').split(':').map(Number);
        goToPage(pg, gNo, true);
      });
    });

    root.querySelectorAll('[data-play-search-ayah]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gNo = Number(btn.getAttribute('data-play-search-ayah'));
        WIRD.QuranAudio.playGlobalAyah(gNo);
      });
    });

    // Bookmarks events
    root.querySelector('#bm-open-mushaf')?.addEventListener('click', () => {
      activeMode = 'mushaf';
      render();
    });

    root.querySelectorAll('[data-remove-bm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        WIRD.QuranStore.removeBookmark(Number(btn.getAttribute('data-remove-bm')));
        WIRD.Notify.toast('تمت إزالة العلامة المرجعية');
        render();
      });
    });

    // Audio bar events
    root.querySelector('#audio-toggle-btn')?.addEventListener('click', () => WIRD.QuranAudio.togglePlayPause());
    root.querySelector('#audio-prev-btn')?.addEventListener('click', () => WIRD.QuranAudio.playPrev());
    root.querySelector('#audio-next-btn')?.addEventListener('click', () => WIRD.QuranAudio.playNext());
    root.querySelector('#audio-repeat-btn')?.addEventListener('click', () => WIRD.QuranAudio.toggleRepeat());
    root.querySelector('#audio-stop-btn')?.addEventListener('click', () => WIRD.QuranAudio.stop());

    if (!audioUnsubscribe) {
      audioUnsubscribe = WIRD.QuranAudio.subscribe((aState) => {
        if (WIRD.Router.getCurrentRoute() !== 'quran') return;
        if (activeView === 'read' && activeMode === 'mushaf' && aState.page && aState.page !== currentPage && (aState.playing || aState.loading)) {
          currentPage = aState.page;
        }
        if (activeView === 'read') {
          render();
        }
      });
    }

    if (!listenChooserUnsub && WIRD.QuranListenAudio?.subscribe) {
      listenChooserUnsub = WIRD.QuranListenAudio.subscribe(() => {
        if (WIRD.Router.getCurrentRoute() === 'quran' && activeView === 'chooser') {
          render();
        }
      });
    }
  }

  WIRD.Pages.Quran = {
    render,
    getActiveView: () => activeView
  };
})(window);

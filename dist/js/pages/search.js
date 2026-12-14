/* ==========================================================================
   WIRD | وِرد — Unified Fast Arabic Search Page
   Searches Adhkar, Hadiths, and Tasbih phrases with diacritic normalization.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let query = '';
  let scope = 'all';

  function render() {
    const root = document.getElementById('page-search');
    if (!root) return;

    const normQ = WIRD.Arabic.normalizeArabic(query);
    const categories = WIRD.ADHKAR_CATEGORIES || [];
    const adhkarList = WIRD.ADHKAR_ITEMS || [];
    const hadithList = WIRD.HADITH_ITEMS || [];
    const tasbihList = WIRD.Store.getAllTasbihPhrases();
    const surahList = WIRD.QURAN_SURAHS || [];

    const matchedSurahs = normQ
      ? surahList.filter((s) => WIRD.Arabic.normalizeArabic(`${s.n} ${s.name} ${s.clean} ${s.rev}`).includes(normQ)).slice(0, 8)
      : [];

    const matchedAdhkar = normQ
      ? adhkarList.filter((d) => {
          const cat = categories.find((c) => c.id === d.category);
          const hay = WIRD.Arabic.normalizeArabic(`${d.text} ${d.virtue || ''} ${d.source} ${cat?.title || ''}`);
          return hay.includes(normQ);
        })
      : [];

    const matchedHadiths = normQ
      ? hadithList.filter((h) => {
          const hay = WIRD.Arabic.normalizeArabic(`${h.title} ${h.text} ${h.narrator} ${h.source} ${h.benefit || ''}`);
          return hay.includes(normQ);
        })
      : [];

    const matchedTasbih = normQ
      ? tasbihList.filter((t) => {
          const hay = WIRD.Arabic.normalizeArabic(`${t.text} ${t.virtue || ''} ${t.source || ''}`);
          return hay.includes(normQ);
        })
      : [];

    const showAdhkar = scope === 'all' || scope === 'adhkar';
    const showHadiths = scope === 'all' || scope === 'hadiths';
    const showTasbih = scope === 'all' || scope === 'tasbih';

    const totalMatches =
      (scope === 'all' ? matchedSurahs.length : 0) +
      (showAdhkar ? matchedAdhkar.length : 0) +
      (showHadiths ? matchedHadiths.length : 0) +
      (showTasbih ? matchedTasbih.length : 0);

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('search')} <span>البحث الشامل</span></h1>
          <p class="section-subtitle">ابحث في الأذكار والأحاديث والتسبيحات باللغة العربية (دون الحاجة للتشكيل)</p>
        </div>
      </section>

      <div class="search-box" style="margin-bottom:14px;">
        <span class="search-icon">${WIRD.UI.icon('search')}</span>
        <input type="search" id="global-search-input" class="input-field" value="${WIRD.Arabic.escapeHtml(query)}" placeholder="اكتب كلمة للبحث، مثل: الاستغفار، الصدق، الكرسي، سبحان الله..." aria-label="البحث الشامل" />
        ${query ? `<button type="button" class="search-clear-btn" id="global-search-clear" aria-label="مسح البحث">${WIRD.UI.icon('close')}</button>` : ''}
      </div>

      <div class="tabs-scroll" role="tablist">
        <button type="button" class="tab-chip ${scope === 'all' ? 'active' : ''}" data-search-scope="all">الكل</button>
        <button type="button" class="tab-chip ${scope === 'adhkar' ? 'active' : ''}" data-search-scope="adhkar">الأذكار (${matchedAdhkar.length})</button>
        <button type="button" class="tab-chip ${scope === 'hadiths' ? 'active' : ''}" data-search-scope="hadiths">الأحاديث (${matchedHadiths.length})</button>
        <button type="button" class="tab-chip ${scope === 'tasbih' ? 'active' : ''}" data-search-scope="tasbih">التسبيحات (${matchedTasbih.length})</button>
      </div>

      ${!normQ ? `
        <div class="card">
          <h2 class="section-title" style="font-size:0.98rem;margin-bottom:10px;">كلمات مقترحة للبحث السريع</h2>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${['الاستغفار', 'الكرسي', 'الصباح', 'الرحمة', 'الصدق', 'الصلاة على النبي', 'الكرب', 'المسجد'].map((term) => `
              <button type="button" class="preset-pill" data-quick-term="${term}">${term}</button>
            `).join('')}
          </div>
        </div>
      ` : totalMatches === 0 ? `
        <div class="empty-state">
          <div class="empty-state-icon">${WIRD.UI.icon('search')}</div>
          <h3>لا توجد نتائج مطابقة لـ «${WIRD.Arabic.escapeHtml(query)}»</h3>
          <p>تحقق من الكلمة أو جرّب البحث بكلمة مفردة أكثر شمولاً.</p>
        </div>
      ` : `
        <div class="adhkar-list">
          ${scope === 'all' && matchedSurahs.length > 0 ? matchedSurahs.map((s) => `
            <article class="card">
              <div class="dhikr-meta-top">
                <span class="pill pill-berry">سورة قرآنية • ${WIRD.Arabic.escapeHtml(s.rev)}</span>
                <button type="button" class="btn btn-primary btn-sm" data-open-q-surah="${s.startPage}">فتح في المصحف</button>
              </div>
              <h3 style="margin:8px 0 4px;font-size:1.08rem;">${WIRD.Arabic.escapeHtml(s.name)}</h3>
              <p style="margin:0;font-size:0.84rem;color:var(--text-muted);">${WIRD.Arabic.formatNumber(s.count)} آية • تبدأ في صفحة ${WIRD.Arabic.formatNumber(s.startPage)}</p>
            </article>
          `).join('') : ''}

          ${showTasbih && matchedTasbih.length > 0 ? matchedTasbih.map((t) => `
            <article class="card">
              <div class="dhikr-meta-top">
                <span class="pill pill-berry">تسبيحة</span>
                <button type="button" class="btn btn-primary btn-sm" data-activate-tasbih="${t.id}">تسبيح الآن</button>
              </div>
              <h3 style="margin:8px 0 6px;font-size:1.12rem;">${WIRD.Arabic.escapeHtml(t.text)}</h3>
              <p style="margin:0;font-size:0.86rem;color:var(--text-secondary);">${WIRD.Arabic.escapeHtml(t.virtue || '')}</p>
            </article>
          `).join('') : ''}

          ${showAdhkar && matchedAdhkar.length > 0 ? matchedAdhkar.map((d) => {
            const cat = categories.find((c) => c.id === d.category);
            return `
              <article class="card">
                <div class="dhikr-meta-top">
                  <span class="pill pill-plum">ذكر • ${WIRD.Arabic.escapeHtml(cat?.title || '')}</span>
                  <button type="button" class="btn btn-secondary btn-sm" data-jump-dhikr="${d.category}:${d.id}">فتح الذكر</button>
                </div>
                <p class="dhikr-arabic-text" style="margin:10px 0 6px;font-size:1.05rem;">${WIRD.Arabic.escapeHtml(d.text).replace(/\n/g, '<br>')}</p>
                <div style="font-size:0.8rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(d.source)} • ${WIRD.Arabic.escapeHtml(d.grade)}</div>
              </article>
            `;
          }).join('') : ''}

          ${showHadiths && matchedHadiths.length > 0 ? matchedHadiths.map((h) => `
            <article class="card">
              <div class="dhikr-meta-top">
                <span class="pill pill-success">حديث • ${WIRD.Arabic.escapeHtml(h.grade)}</span>
                <button type="button" class="btn btn-secondary btn-sm" data-jump-hadith="${h.id}">فتح الحديث</button>
              </div>
              <h3 style="margin:8px 0 4px;font-size:1rem;">${WIRD.Arabic.escapeHtml(h.title)}</h3>
              <p style="margin:0 0 8px;font-size:1.02rem;line-height:1.8;">«${WIRD.Arabic.escapeHtml(h.text)}»</p>
              <div style="font-size:0.8rem;color:var(--text-muted);">الراوي: ${WIRD.Arabic.escapeHtml(h.narrator)} • ${WIRD.Arabic.escapeHtml(h.source)} (${WIRD.Arabic.escapeHtml(h.number)})</div>
            </article>
          `).join('') : ''}
        </div>
      `}
    `;

    const inputEl = root.querySelector('#global-search-input');
    inputEl?.addEventListener('input', (e) => {
      query = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const refreshed = document.getElementById('global-search-input');
      if (refreshed) {
        refreshed.focus();
        try { refreshed.setSelectionRange(pos, pos); } catch (_) {}
      }
    });

    root.querySelector('#global-search-clear')?.addEventListener('click', () => {
      query = '';
      render();
    });

    root.querySelectorAll('[data-search-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scope = btn.getAttribute('data-search-scope');
        render();
      });
    });

    root.querySelectorAll('[data-quick-term]').forEach((btn) => {
      btn.addEventListener('click', () => {
        query = btn.getAttribute('data-quick-term');
        render();
      });
    });

    root.querySelectorAll('[data-open-q-surah]').forEach((btn) => {
      btn.addEventListener('click', () => {
        WIRD.Router.navigate('quran', { page: btn.getAttribute('data-open-q-surah') });
      });
    });

    root.querySelectorAll('[data-activate-tasbih]').forEach((btn) => {
      btn.addEventListener('click', () => {
        WIRD.Store.setTasbihPhrase(btn.getAttribute('data-activate-tasbih'));
        WIRD.Router.navigate('tasbih');
      });
    });

    root.querySelectorAll('[data-jump-dhikr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [cat, id] = btn.getAttribute('data-jump-dhikr').split(':');
        WIRD.Router.navigate('adhkar', { cat, highlight: id });
      });
    });

    root.querySelectorAll('[data-jump-hadith]').forEach((btn) => {
      btn.addEventListener('click', () => {
        WIRD.Router.navigate('hadith', { highlight: btn.getAttribute('data-jump-hadith') });
      });
    });
  }

  WIRD.Pages.Search = { render };
})(window);

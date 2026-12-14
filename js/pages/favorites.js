/* ==========================================================================
   WIRD | وِرد — Favorites Page (Saved Adhkar & Hadiths)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let activeFilter = 'all';

  function render() {
    const root = document.getElementById('page-favorites');
    if (!root) return;

    const state = WIRD.Store.getState();
    const favAdhkarIds = state.favorites.adhkar || [];
    const favHadithIds = state.favorites.hadiths || [];
    const favAyahIds = state.favorites.ayahs || [];
    const favDuaIds = WIRD.PrayerStore ? (WIRD.PrayerStore.getTrackerState().favoriteDuas || []) : [];

    const favAdhkar = (WIRD.ADHKAR_ITEMS || []).filter((d) => favAdhkarIds.includes(d.id));
    const favHadiths = (WIRD.HADITH_ITEMS || []).filter((h) => favHadithIds.includes(h.id));
    const favAyahs = (WIRD.DAILY_AYAHS || []).filter((a) => favAyahIds.includes(a.id));
    const favDuas = (WIRD.DUAS_ITEMS || []).filter((d) => favDuaIds.includes(d.id));
    const totalCount = favAdhkar.length + favHadiths.length + favAyahs.length + favDuas.length;

    const showAdhkar = activeFilter === 'all' || activeFilter === 'adhkar';
    const showHadiths = activeFilter === 'all' || activeFilter === 'hadiths';
    const showAyahs = activeFilter === 'all' || activeFilter === 'ayahs';
    const showDuas = activeFilter === 'all' || activeFilter === 'duas';

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('heartFilled')} <span>المفضلة</span></h1>
          <p class="section-subtitle">الآيات والأذكار والأحاديث التي قمت بحفظها للرجوع السريع (${WIRD.Arabic.formatNumber(totalCount)})</p>
        </div>
      </section>

      <div class="tabs-scroll" role="tablist">
        <button type="button" class="tab-chip ${activeFilter === 'all' ? 'active' : ''}" data-fav-filter="all">الكل (${totalCount})</button>
        <button type="button" class="tab-chip ${activeFilter === 'ayahs' ? 'active' : ''}" data-fav-filter="ayahs">الآيات (${favAyahs.length})</button>
        <button type="button" class="tab-chip ${activeFilter === 'adhkar' ? 'active' : ''}" data-fav-filter="adhkar">الأذكار (${favAdhkar.length})</button>
        <button type="button" class="tab-chip ${activeFilter === 'hadiths' ? 'active' : ''}" data-fav-filter="hadiths">الأحاديث (${favHadiths.length})</button>
        <button type="button" class="tab-chip ${activeFilter === 'duas' ? 'active' : ''}" data-fav-filter="duas">الأدعية (${favDuas.length})</button>
      </div>

      ${totalCount === 0 ? `
        <div class="empty-state">
          <div class="empty-state-icon">${WIRD.UI.icon('heart')}</div>
          <h3>قائمة المفضلة فارغة حالياً</h3>
          <p>يمكنك الضغط على أيقونة القلب في أي ذكر أو حديث لحفظه هنا والوصول إليه بسهولة في أي وقت.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px;">
            <button type="button" class="btn btn-primary btn-sm" id="fav-go-adhkar">تصفح الأذكار</button>
            <button type="button" class="btn btn-secondary btn-sm" id="fav-go-hadith">تصفح الأحاديث</button>
          </div>
        </div>
      ` : `
        <div class="adhkar-list">
          ${showAyahs ? favAyahs.map((a) => `
            <article class="dhikr-card">
              <div class="dhikr-meta-top">
                <span class="pill pill-berry">آية • ${WIRD.Arabic.escapeHtml(a.surahName)} (${WIRD.Arabic.formatNumber(a.ayah)})</span>
                <button type="button" class="icon-btn is-favorite" data-unfav-type="ayahs" data-unfav-id="${a.id}" title="إزالة من المفضلة" aria-label="إزالة من المفضلة">
                  ${WIRD.UI.icon('trash')}
                </button>
              </div>
              <p class="ayah-daily-text" style="margin:10px 0 8px;">﴿${WIRD.Arabic.escapeHtml(a.text)}﴾</p>
              <div class="ayah-tafsir-box" style="margin-bottom:12px;">
                <strong>التفسير المختصر:</strong> ${WIRD.Arabic.escapeHtml(a.tafsir)}
                <div style="margin-top:4px;font-size:0.75rem;color:var(--color-berry);font-weight:700;">المصدر: ${WIRD.Arabic.escapeHtml(a.tafsirSource)}</div>
              </div>
              <div class="dhikr-actions-bar">
                <div class="dhikr-secondary-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-play-fav-ayah="${a.globalNo}">▶ استماع</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-copy-fav="ayahs:${a.id}">${WIRD.UI.icon('copy')} <span>نسخ</span></button>
                  <button type="button" class="btn btn-secondary btn-sm" data-share-fav="ayahs:${a.id}">${WIRD.UI.icon('share')} <span>مشاركة</span></button>
                </div>
                <button type="button" class="btn btn-primary btn-sm" data-open-ayah="${a.surah}:${a.ayah}">فتح في المصحف</button>
              </div>
            </article>
          `).join('') : ''}

          ${showAdhkar ? favAdhkar.map((item) => {
            const cat = (WIRD.ADHKAR_CATEGORIES || []).find((c) => c.id === item.category);
            return `
              <article class="dhikr-card">
                <div class="dhikr-meta-top">
                  <span class="pill pill-berry">ذكر • ${WIRD.Arabic.escapeHtml(cat?.title || '')}</span>
                  <button type="button" class="icon-btn is-favorite" data-unfav-type="adhkar" data-unfav-id="${item.id}" title="إزالة من المفضلة" aria-label="إزالة من المفضلة">
                    ${WIRD.UI.icon('trash')}
                  </button>
                </div>
                <p class="dhikr-arabic-text">${WIRD.Arabic.escapeHtml(item.text).replace(/\n/g, '<br>')}</p>
                <div class="dhikr-source-row">
                  <span>${WIRD.Arabic.escapeHtml(item.source)}</span>
                  <span class="pill pill-plum">${WIRD.Arabic.escapeHtml(item.grade)}</span>
                </div>
                <div class="dhikr-actions-bar">
                  <div class="dhikr-secondary-actions">
                    <button type="button" class="btn btn-secondary btn-sm" data-copy-fav="adhkar:${item.id}">${WIRD.UI.icon('copy')} <span>نسخ</span></button>
                    <button type="button" class="btn btn-secondary btn-sm" data-share-fav="adhkar:${item.id}">${WIRD.UI.icon('share')} <span>مشاركة</span></button>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" data-open-dhikr="${item.category}:${item.id}">فتح في قسم الأذكار</button>
                </div>
              </article>
            `;
          }).join('') : ''}

          ${showHadiths ? favHadiths.map((h) => `
            <article class="hadith-card">
              <div class="hadith-header-row">
                <span class="pill pill-success">حديث • ${WIRD.Arabic.escapeHtml(h.grade)}</span>
                <button type="button" class="icon-btn is-favorite" data-unfav-type="hadiths" data-unfav-id="${h.id}" title="إزالة من المفضلة" aria-label="إزالة من المفضلة">
                  ${WIRD.UI.icon('trash')}
                </button>
              </div>
              <div class="hadith-intro">${WIRD.Arabic.escapeHtml(h.title)}</div>
              <p class="hadith-body">«${WIRD.Arabic.escapeHtml(h.text)}»</p>
              <div class="hadith-details-grid">
                <div class="hadith-detail-item"><strong>الراوي:</strong> ${WIRD.Arabic.escapeHtml(h.narrator)}</div>
                <div class="hadith-detail-item"><strong>المصدر:</strong> ${WIRD.Arabic.escapeHtml(h.source)} (${WIRD.Arabic.escapeHtml(h.number)})</div>
              </div>
              <div class="hadith-footer-row">
                <div class="dhikr-secondary-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-copy-fav="hadiths:${h.id}">${WIRD.UI.icon('copy')} <span>نسخ</span></button>
                  <button type="button" class="btn btn-secondary btn-sm" data-share-fav="hadiths:${h.id}">${WIRD.UI.icon('share')} <span>مشاركة</span></button>
                </div>
                <button type="button" class="btn btn-primary btn-sm" data-open-hadith="${h.id}">فتح في مكتبة الأحاديث</button>
              </div>
            </article>
          `).join('') : ''}

          ${showDuas ? favDuas.map((d) => `
            <article class="dhikr-card">
              <div class="dhikr-meta-top">
                <span class="pill pill-berry">دعاء • ${WIRD.Arabic.escapeHtml(d.title)}</span>
                <button type="button" class="icon-btn is-favorite" data-unfav-dua="${d.id}" title="إزالة من المفضلة" aria-label="إزالة من المفضلة">
                  ${WIRD.UI.icon('trash')}
                </button>
              </div>
              <p class="dhikr-arabic-text">${WIRD.Arabic.escapeHtml(d.text)}</p>
              <div class="dhikr-source-row">
                <span>${WIRD.Arabic.escapeHtml(d.source)}</span>
                <span class="pill pill-plum">${WIRD.Arabic.escapeHtml(d.grade)}</span>
              </div>
              <div class="dhikr-actions-bar">
                <button type="button" class="btn btn-secondary btn-sm" data-copy-dua-fav="${d.id}">${WIRD.UI.icon('copy')} <span>نسخ</span></button>
                <button type="button" class="btn btn-primary btn-sm" id="fav-open-duas-btn" data-open-duas="1">فتح في قسم الأدعية</button>
              </div>
            </article>
          `).join('') : ''}

          ${(showAyahs && favAyahs.length === 0 && !showAdhkar && !showHadiths && !showDuas) || (showAdhkar && favAdhkar.length === 0 && !showHadiths && !showDuas && !showAyahs) || (showHadiths && favHadiths.length === 0 && !showAdhkar && !showDuas && !showAyahs) || (showDuas && favDuas.length === 0 && !showAdhkar && !showHadiths && !showAyahs) ? `
            <div class="empty-state">
              <div class="empty-state-icon">${WIRD.UI.icon('heart')}</div>
              <h3>لا توجد عناصر محفوظة في هذا التصنيف</h3>
              <p>أضف ما يناسبك من الأذكار والأحاديث لتظهر هنا.</p>
            </div>
          ` : ''}
        </div>
      `}
    `;

    root.querySelectorAll('[data-fav-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.getAttribute('data-fav-filter');
        render();
      });
    });

    root.querySelector('#fav-go-adhkar')?.addEventListener('click', () => WIRD.Router.navigate('adhkar'));
    root.querySelector('#fav-go-hadith')?.addEventListener('click', () => WIRD.Router.navigate('hadith'));

    root.querySelectorAll('[data-unfav-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.getAttribute('data-unfav-type');
        const id = btn.getAttribute('data-unfav-id');
        WIRD.Store.toggleFavorite(type, id);
        WIRD.Notify.toast('تمت الإزالة من المفضلة');
        WIRD.Router.renderCurrent();
      });
    });

    root.querySelectorAll('[data-unfav-dua]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-unfav-dua');
        WIRD.PrayerStore.updateTrackerState((s) => {
          s.favoriteDuas = (s.favoriteDuas || []).filter((x) => x !== id);
        });
        WIRD.Notify.toast('تمت الإزالة من المفضلة');
        render();
      });
    });

    root.querySelectorAll('[data-copy-dua-fav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = favDuas.find((x) => x.id === btn.getAttribute('data-copy-dua-fav'));
        if (d) WIRD.UI.copyText(`${d.text}\n(${d.source})`);
      });
    });

    root.querySelectorAll('[data-open-duas]').forEach((btn) => {
      btn.addEventListener('click', () => WIRD.Router.navigate('duas'));
    });

    root.querySelectorAll('[data-open-dhikr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [cat, id] = btn.getAttribute('data-open-dhikr').split(':');
        WIRD.Router.navigate('adhkar', { cat, highlight: id });
      });
    });

    root.querySelectorAll('[data-open-ayah]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [surah, ayah] = btn.getAttribute('data-open-ayah').split(':').map(Number);
        WIRD.Router.navigate('quran', { surah, ayah });
      });
    });

    root.querySelectorAll('[data-play-fav-ayah]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gNo = Number(btn.getAttribute('data-play-fav-ayah'));
        if (WIRD.QuranAudio) WIRD.QuranAudio.playGlobalAyah(gNo);
      });
    });

    root.querySelectorAll('[data-open-hadith]').forEach((btn) => {
      btn.addEventListener('click', () => {
        WIRD.Router.navigate('hadith', { highlight: btn.getAttribute('data-open-hadith') });
      });
    });

    root.querySelectorAll('[data-copy-fav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [type, id] = btn.getAttribute('data-copy-fav').split(':');
        if (type === 'ayahs') {
          const a = favAyahs.find((x) => x.id === id);
          if (a) WIRD.UI.copyText(`﴿${a.text}﴾ [${a.surahClean}: ${a.ayah}]\n\nالتفسير: ${a.tafsir}\nالمصدر: ${a.tafsirSource}`);
        } else if (type === 'adhkar') {
          const item = favAdhkar.find((d) => d.id === id);
          if (item) WIRD.UI.copyText(`${item.text}\n\nالمصدر: ${item.source} (${item.grade})`);
        } else {
          const h = favHadiths.find((x) => x.id === id);
          if (h) WIRD.UI.copyText(`قال رسول الله ﷺ: «${h.text}»\nالراوي: ${h.narrator}\nالمصدر: ${h.source} (${h.number})`);
        }
      });
    });

    root.querySelectorAll('[data-share-fav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [type, id] = btn.getAttribute('data-share-fav').split(':');
        if (type === 'ayahs') {
          const a = favAyahs.find((x) => x.id === id);
          if (a) WIRD.UI.shareText({ title: `${a.surahName} — آية ${a.ayah}`, text: `﴿${a.text}﴾ [${a.surahClean}: ${a.ayah}]\n${a.tafsir}\n(${a.tafsirSource})` });
        } else if (type === 'adhkar') {
          const item = favAdhkar.find((d) => d.id === id);
          if (item) WIRD.UI.shareText({ title: 'ذكر من تطبيق وِرد', text: `${item.text}\nالمصدر: ${item.source}` });
        } else {
          const h = favHadiths.find((x) => x.id === id);
          if (h) WIRD.UI.shareText({ title: h.title, text: `قال رسول الله ﷺ: «${h.text}»\nالمصدر: ${h.source} (${h.number})` });
        }
      });
    });
  }

  WIRD.Pages.Favorites = { render };
})(window);

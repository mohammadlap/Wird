/* ==========================================================================
   WIRD | وِرد — Verified Prophetic Hadiths Page
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let selectedTopic = 'all';
  let searchQuery = '';

  function openHadithModal(hadith) {
    WIRD.UI.openModal({
      title: hadith.title,
      bodyHtml: `
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <span class="pill pill-success">${WIRD.Arabic.escapeHtml(hadith.grade)}</span>
          <span class="pill pill-berry">${WIRD.Arabic.escapeHtml(hadith.source)}</span>
        </div>
        <div class="hadith-intro" style="margin-top:4px;">قال رسول الله ﷺ:</div>
        <p style="margin:0;font-size:1.12rem;line-height:1.95;font-weight:600;color:var(--text-primary);">«${WIRD.Arabic.escapeHtml(hadith.text)}»</p>
        <div class="hadith-details-grid">
          <div class="hadith-detail-item"><strong>الراوي:</strong> ${WIRD.Arabic.escapeHtml(hadith.narrator)}</div>
          <div class="hadith-detail-item"><strong>الكتاب/الباب:</strong> ${WIRD.Arabic.escapeHtml(hadith.book)}</div>
          <div class="hadith-detail-item"><strong>رقم الحديث:</strong> ${WIRD.Arabic.escapeHtml(hadith.number)}</div>
        </div>
        ${hadith.benefit ? `
          <div class="dhikr-virtue-box">
            <div class="dhikr-virtue-title">${WIRD.UI.icon('spark')} <span>من فوائد الحديث:</span></div>
            <div>${WIRD.Arabic.escapeHtml(hadith.benefit)}</div>
          </div>
        ` : ''}
      `,
      actionsHtml: `
        <button type="button" class="btn btn-secondary" id="modal-hadith-copy">${WIRD.UI.icon('copy')} <span>نسخ</span></button>
        <button type="button" class="btn btn-primary" id="modal-hadith-close">إغلاق</button>
      `,
      onMount: () => {
        document.getElementById('modal-hadith-close')?.addEventListener('click', WIRD.UI.closeModal);
        document.getElementById('modal-hadith-copy')?.addEventListener('click', () => {
          WIRD.UI.copyText(`قال رسول الله ﷺ: «${hadith.text}»\nالراوي: ${hadith.narrator}\nالمصدر: ${hadith.source} (${hadith.number}) — ${hadith.grade}`);
        });
      }
    });
  }

  function render() {
    const root = document.getElementById('page-hadith');
    if (!root) return;

    const params = WIRD.Router.getParams();
    const topics = WIRD.HADITH_TOPICS || [];
    const allHadiths = WIRD.HADITH_ITEMS || [];
    const hadithToday = WIRD.UI.getHadithOfTheDay();

    const normQuery = WIRD.Arabic.normalizeArabic(searchQuery);
    const filtered = allHadiths.filter((h) => {
      const topicMatch = selectedTopic === 'all' || h.topic === selectedTopic;
      if (!topicMatch) return false;
      if (!normQuery) return true;
      const hay = WIRD.Arabic.normalizeArabic(`${h.title} ${h.text} ${h.narrator} ${h.source} ${h.benefit || ''}`);
      return hay.includes(normQuery);
    });

    root.innerHTML = `
      <!-- Topic Tabs -->
      <div class="tabs-scroll" role="tablist" aria-label="تصنيفات الأحاديث">
        ${topics.map((tp) => `
          <button type="button" role="tab" aria-selected="${tp.id === selectedTopic}" class="tab-chip ${tp.id === selectedTopic ? 'active' : ''}" data-hadith-topic="${tp.id}">
            ${WIRD.Arabic.escapeHtml(tp.title)}
          </button>
        `).join('')}
      </div>

      <!-- Hadith of the Day Banner -->
      ${hadithToday ? `
        <section class="hero-banner" style="min-height:170px;">
          <img class="hero-banner-img" src="./assets/images/banner-hadith.svg" alt="" />
          <div class="hero-banner-overlay"></div>
          <div class="hero-banner-content">
            <span class="hero-banner-badge">حديث اليوم • ${WIRD.Arabic.escapeHtml(hadithToday.grade)}</span>
            <h1 class="hero-banner-title">${WIRD.Arabic.escapeHtml(hadithToday.title)}</h1>
            <p class="hero-banner-sub">نورٌ نهتدي به من السنة النبوية الصحيحة — رواه ${WIRD.Arabic.escapeHtml(hadithToday.narrator)}</p>
          </div>
        </section>
      ` : ''}

      <!-- Search & Filter Input -->
      <div class="search-box" style="margin-bottom:16px;">
        <span class="search-icon">${WIRD.UI.icon('search')}</span>
        <input type="search" id="hadith-search-input" class="input-field" value="${WIRD.Arabic.escapeHtml(searchQuery)}" placeholder="ابحث في نصوص الأحاديث أو الرواة أو المصادر..." aria-label="البحث في الأحاديث" />
        ${searchQuery ? `<button type="button" class="search-clear-btn" id="hadith-clear-search" aria-label="مسح البحث">${WIRD.UI.icon('close')}</button>` : ''}
      </div>

      <!-- Hadiths List -->
      ${filtered.length > 0 ? `
        <section class="adhkar-list">
          ${filtered.map((h) => {
            const isFav = WIRD.Store.isFavorite('hadiths', h.id);
            const topicObj = topics.find((t) => t.id === h.topic);
            return `
              <article class="hadith-card" id="hadith-${h.id}">
                <div class="hadith-header-row">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span class="pill pill-berry">${WIRD.Arabic.escapeHtml(topicObj?.title || '')}</span>
                    <span class="pill pill-success">${WIRD.Arabic.escapeHtml(h.grade)}</span>
                  </div>
                  <button type="button" class="icon-btn ${isFav ? 'is-favorite' : ''}" data-fav-hadith="${h.id}" title="حفظ في المفضلة" aria-label="حفظ الحديث في المفضلة">
                    ${isFav ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart')}
                  </button>
                </div>

                <div class="hadith-intro">قال رسول الله ﷺ:</div>
                <p class="hadith-body">«${WIRD.Arabic.escapeHtml(h.text)}»</p>

                <div class="hadith-details-grid">
                  <div class="hadith-detail-item"><strong>الراوي:</strong> ${WIRD.Arabic.escapeHtml(h.narrator)}</div>
                  <div class="hadith-detail-item"><strong>المصدر:</strong> ${WIRD.Arabic.escapeHtml(h.source)} — ${WIRD.Arabic.escapeHtml(h.book)}</div>
                  <div class="hadith-detail-item"><strong>الرقم:</strong> ${WIRD.Arabic.escapeHtml(h.number)}</div>
                </div>

                <div class="hadith-footer-row">
                  <div class="dhikr-secondary-actions">
                    <button type="button" class="btn btn-secondary btn-sm" data-copy-hadith="${h.id}">
                      ${WIRD.UI.icon('copy')}
                      <span>نسخ</span>
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm" data-share-hadith="${h.id}">
                      ${WIRD.UI.icon('share')}
                      <span>مشاركة</span>
                    </button>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm" data-read-hadith="${h.id}">
                    ${WIRD.UI.icon('book')}
                    <span>قراءة الفائدة</span>
                  </button>
                </div>
              </article>
            `;
          }).join('')}
        </section>
      ` : `
        <div class="empty-state">
          <div class="empty-state-icon">${WIRD.UI.icon('search')}</div>
          <h3>لم يتم العثور على أحاديث مطابقة</h3>
          <p>جرّب البحث بكلمات أخرى أو اختر تصنيف «جميع الأحاديث».</p>
          <button type="button" class="btn btn-secondary btn-sm" id="hadith-reset-filter">إعادة ضبط البحث</button>
        </div>
      `}
    `;

    root.querySelectorAll('[data-hadith-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedTopic = btn.getAttribute('data-hadith-topic');
        render();
      });
    });

    const inputEl = root.querySelector('#hadith-search-input');
    inputEl?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const refreshed = document.getElementById('hadith-search-input');
      if (refreshed) {
        refreshed.focus();
        try { refreshed.setSelectionRange(pos, pos); } catch (_) {}
      }
    });

    root.querySelector('#hadith-clear-search')?.addEventListener('click', () => {
      searchQuery = '';
      render();
    });

    root.querySelector('#hadith-reset-filter')?.addEventListener('click', () => {
      selectedTopic = 'all';
      searchQuery = '';
      render();
    });

    root.querySelectorAll('[data-fav-hadith]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-fav-hadith');
        const { added } = WIRD.Store.toggleFavorite('hadiths', id);
        WIRD.Notify.toast(added ? 'تم حفظ الحديث في المفضلة' : 'تمت إزالة الحديث من المفضلة');
        WIRD.Router.renderCurrent();
      });
    });

    root.querySelectorAll('[data-copy-hadith]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = allHadiths.find((x) => x.id === btn.getAttribute('data-copy-hadith'));
        if (!h) return;
        WIRD.UI.copyText(`قال رسول الله ﷺ: «${h.text}»\nالراوي: ${h.narrator}\nالمصدر: ${h.source} (${h.number}) — ${h.grade}`);
      });
    });

    root.querySelectorAll('[data-share-hadith]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = allHadiths.find((x) => x.id === btn.getAttribute('data-share-hadith'));
        if (!h) return;
        WIRD.UI.shareText({
          title: h.title,
          text: `قال رسول الله ﷺ: «${h.text}»\nالراوي: ${h.narrator}\nالمصدر: ${h.source} (${h.number}) — ${h.grade}`
        });
      });
    });

    root.querySelectorAll('[data-read-hadith]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = allHadiths.find((x) => x.id === btn.getAttribute('data-read-hadith'));
        if (h) openHadithModal(h);
      });
    });

    if (params.highlight) {
      const targetEl = document.getElementById(`hadith-${params.highlight}`);
      if (targetEl) {
        setTimeout(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          targetEl.style.borderColor = 'var(--color-berry)';
        }, 80);
      }
    }
  }

  WIRD.Pages.Hadith = { render };
})(window);

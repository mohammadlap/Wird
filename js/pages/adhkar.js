/* ==========================================================================
   WIRD | وِرد — Adhkar Library Page (10 Authentic Categories)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let selectedCategory = 'morning';

  function render() {
    const root = document.getElementById('page-adhkar');
    if (!root) return;

    const params = WIRD.Router.getParams();
    if (params.cat && WIRD.ADHKAR_CATEGORIES.some((c) => c.id === params.cat)) {
      selectedCategory = params.cat;
    }

    const categories = WIRD.ADHKAR_CATEGORIES || [];
    const activeCat = categories.find((c) => c.id === selectedCategory) || categories[0];
    const items = (WIRD.ADHKAR_ITEMS || []).filter((d) => d.category === activeCat.id);

    const completedInCat = items.filter((d) => WIRD.Store.getDhikrDoneCount(d.id) >= d.count).length;
    const catProgressPct = items.length ? Math.round((completedInCat / items.length) * 100) : 0;

    root.innerHTML = `
      <!-- Category Pills -->
      <div class="tabs-scroll" role="tablist" aria-label="أقسام الأذكار">
        ${categories.map((cat) => `
          <button type="button" role="tab" aria-selected="${cat.id === activeCat.id}" class="tab-chip ${cat.id === activeCat.id ? 'active' : ''}" data-cat-tab="${cat.id}">
            ${WIRD.Arabic.escapeHtml(cat.title)}
          </button>
        `).join('')}
      </div>

      <!-- Category Hero Banner -->
      <section class="hero-banner">
        <img class="hero-banner-img" src="${WIRD.Arabic.escapeHtml(activeCat.banner)}" alt="" />
        <div class="hero-banner-overlay"></div>
        <div class="hero-banner-content">
          <span class="hero-banner-badge">${WIRD.Arabic.escapeHtml(activeCat.badge)} • ${completedInCat} / ${items.length} منجز</span>
          <h1 class="hero-banner-title">${WIRD.Arabic.escapeHtml(activeCat.title)}</h1>
          <p class="hero-banner-sub">${WIRD.Arabic.escapeHtml(activeCat.subtitle)}</p>
        </div>
      </section>

      <!-- Category Progress Bar & Reset -->
      <section class="card" style="padding:14px 16px;margin-bottom:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;flex-wrap:wrap;">
          <span style="font-size:0.88rem;font-weight:700;color:var(--text-primary);">تقدمك في ${WIRD.Arabic.escapeHtml(activeCat.title)}: ${catProgressPct}%</span>
          ${completedInCat > 0 || items.some((i) => WIRD.Store.getDhikrDoneCount(i.id) > 0) ? `
            <button type="button" class="btn btn-ghost btn-sm" id="adhkar-reset-cat-btn">
              ${WIRD.UI.icon('refresh')}
              <span>إعادة ضبط عداد القسم</span>
            </button>
          ` : ''}
        </div>
        <div class="progress-track" role="progressbar" aria-label="تقدم القسم" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${catProgressPct}">
          <div class="progress-fill ${catProgressPct === 100 ? 'is-complete' : ''}" style="width:${catProgressPct}%"></div>
        </div>
      </section>

      <!-- Dhikr Cards -->
      <section class="adhkar-list">
        ${items.map((item) => {
          const done = WIRD.Store.getDhikrDoneCount(item.id);
          const remaining = Math.max(0, item.count - done);
          const pct = Math.min(100, Math.round((done / item.count) * 100));
          const isComplete = remaining === 0;
          const isFav = WIRD.Store.isFavorite('adhkar', item.id);
          const repeatLabel = item.count === 1 ? 'مرة واحدة' : item.count === 3 ? '3 مرات' : `${WIRD.Arabic.formatNumber(item.count)} مرة`;

          return `
            <article class="dhikr-card ${isComplete ? 'is-completed' : ''}" id="dhikr-${item.id}">
              <div class="dhikr-meta-top">
                <span class="pill ${isComplete ? 'pill-success' : 'pill-berry'}">
                  ${WIRD.UI.icon('refresh')}
                  <span>التكرار: ${repeatLabel}</span>
                </span>
                <button type="button" class="icon-btn ${isFav ? 'is-favorite' : ''}" data-fav-dhikr="${item.id}" title="حفظ في المفضلة" aria-label="حفظ الذكر في المفضلة" aria-pressed="${isFav}">
                  ${isFav ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart')}
                </button>
              </div>

              <p class="dhikr-arabic-text">${WIRD.Arabic.escapeHtml(item.text).replace(/\n/g, '<br>')}</p>

              ${item.virtue ? `
                <div class="dhikr-virtue-box">
                  <div class="dhikr-virtue-title">${WIRD.UI.icon('star')} <span>فضل الذكر:</span></div>
                  <div>${WIRD.Arabic.escapeHtml(item.virtue)}</div>
                </div>
              ` : ''}

              <div class="dhikr-source-row">
                <span><strong>المصدر والتخريج:</strong> ${WIRD.Arabic.escapeHtml(item.source)}</span>
                <span class="pill pill-plum">${WIRD.Arabic.escapeHtml(item.grade)}</span>
              </div>

              <div class="dhikr-progress-row">
                <span class="dhikr-remaining-label">المنجز: ${WIRD.Arabic.formatNumber(done)}</span>
                <div class="progress-track" style="flex:1;" role="progressbar" aria-label="تقدم الذكر" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
                  <div class="progress-fill ${isComplete ? 'is-complete' : ''}" style="width:${pct}%"></div>
                </div>
                <span class="dhikr-remaining-label">المتبقي: ${WIRD.Arabic.formatNumber(remaining)}</span>
              </div>

              <div class="dhikr-actions-bar">
                <div class="dhikr-secondary-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-copy-dhikr="${item.id}">
                    ${WIRD.UI.icon('copy')}
                    <span>نسخ</span>
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm" data-share-dhikr="${item.id}">
                    ${WIRD.UI.icon('share')}
                    <span>مشاركة</span>
                  </button>
                </div>
                <button type="button" class="btn ${isComplete ? 'btn-secondary' : 'btn-primary'} dhikr-tap-action" data-tap-dhikr="${item.id}" ${isComplete ? 'disabled' : ''}>
                  ${WIRD.UI.icon('check')}
                  <span>${isComplete ? 'تم إتمام الذكر' : `تسجيل التكرار (${WIRD.Arabic.formatNumber(remaining)})`}</span>
                </button>
              </div>
            </article>
          `;
        }).join('')}
      </section>
    `;

    root.querySelectorAll('[data-cat-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        selectedCategory = tab.getAttribute('data-cat-tab');
        WIRD.Router.navigate('adhkar', { cat: selectedCategory });
      });
    });

    root.querySelector('#adhkar-reset-cat-btn')?.addEventListener('click', () => {
      WIRD.UI.confirmModal({
        title: 'إعادة ضبط أذكار القسم',
        message: `هل تريد تصفير عداد التكرارات المنجزة اليوم في «${activeCat.title}»؟`,
        confirmLabel: 'إعادة الضبط',
        danger: true,
        onConfirm: () => {
          WIRD.Store.resetCategoryAdhkar(activeCat.id);
          WIRD.Notify.toast('تمت إعادة ضبط عداد القسم');
          render();
        }
      });
    });

    root.querySelectorAll('[data-tap-dhikr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-tap-dhikr');
        const item = items.find((d) => d.id === id);
        if (!item) return;

        const { justCompleted } = WIRD.Store.incrementDhikr(id, item.count);
        WIRD.Notify.vibrate(14);
        if (justCompleted) {
          WIRD.Notify.vibrate([22, 35, 30]);
          const allDoneNow = items.every((d) => WIRD.Store.getDhikrDoneCount(d.id) >= d.count);
          if (allDoneNow) {
            WIRD.Notify.toast(`ما شاء الله! أتممت جميع ${activeCat.title}`, 'celebrate', 3400);
          } else {
            WIRD.Notify.toast('تم إتمام الذكر', 'success', 1600);
          }
        }
        render();
        // Restore focus after re-render: same dhikr if still tappable, else next incomplete one.
        const nextBtn =
          root.querySelector(`[data-tap-dhikr="${id}"]:not([disabled])`) ||
          root.querySelector('[data-tap-dhikr]:not([disabled])');
        nextBtn?.focus({ preventScroll: true });
      });
    });

    root.querySelectorAll('[data-fav-dhikr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-fav-dhikr');
        const { added } = WIRD.Store.toggleFavorite('adhkar', id);
        WIRD.Notify.toast(added ? 'تم حفظ الذكر في المفضلة' : 'تمت إزالة الذكر من المفضلة');
        WIRD.Router.renderCurrent();
      });
    });

    root.querySelectorAll('[data-copy-dhikr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = items.find((d) => d.id === btn.getAttribute('data-copy-dhikr'));
        if (!item) return;
        const formatted = `${item.text}\n\nالفضل: ${item.virtue}\nالمصدر: ${item.source} (${item.grade})`;
        WIRD.UI.copyText(formatted);
      });
    });

    root.querySelectorAll('[data-share-dhikr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = items.find((d) => d.id === btn.getAttribute('data-share-dhikr'));
        if (!item) return;
        WIRD.UI.shareText({
          title: activeCat.title,
          text: `${item.text}\n\nالمصدر: ${item.source} (${item.grade})`
        });
      });
    });

    if (params.highlight) {
      const targetEl = document.getElementById(`dhikr-${params.highlight}`);
      if (targetEl) {
        setTimeout(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          targetEl.style.borderColor = 'var(--color-berry)';
        }, 80);
      }
    }
  }

  WIRD.Pages.Adhkar = { render };
})(window);

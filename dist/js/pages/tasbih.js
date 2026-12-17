/* ==========================================================================
   WIRD | وِرد — Smart Tasbih Page (Core Centerpiece)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let keyListenerAttached = false;

  function render() {
    const root = document.getElementById('page-tasbih');
    if (!root) return;

    const state = WIRD.Store.getState();
    const tasbih = state.tasbih;
    const phrases = WIRD.Store.getAllTasbihPhrases();
    const activePhrase = WIRD.Store.getPhraseById(tasbih.activePhraseId);
    const target = Math.max(1, Number(tasbih.target || 33));
    const count = Number(tasbih.currentCount || 0);

    const todayKey = WIRD.Dates.getLocalDateKey();
    const todayCount = state.dailyLogs[todayKey]?.tasbih || 0;
    const prevDaysTotal = Math.max(0, Number(tasbih.totalAllTime || 0) - todayCount);

    const ringRadius = 94;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const progressRatio = Math.min(1, count / target);
    const dashOffset = ringCircumference * (1 - progressRatio);
    const goalReached = count >= target;

    root.innerHTML = `
      <section class="tasbih-stage">
        <img class="tasbih-backdrop" src="./assets/images/banner-tasbih.svg" alt="" aria-hidden="true" />
        <div class="tasbih-stage-inner">
          <!-- Phrase Picker + Custom Phrase Trigger -->
          <div class="tasbih-phrase-picker">
            <button type="button" class="tasbih-select-btn" id="tasbih-phrase-btn" aria-label="اختيار التسبيحة">
              <span>${WIRD.Arabic.escapeHtml(activePhrase?.text || 'سبحان الله')}</span>
              ${WIRD.UI.icon('chevronDown')}
            </button>
            <button type="button" class="icon-btn" id="tasbih-add-phrase-btn" title="إضافة تسبيحة مخصصة" aria-label="إضافة تسبيحة مخصصة">
              ${WIRD.UI.icon('plus')}
            </button>
          </div>

          <p class="tasbih-virtue-hint">${WIRD.Arabic.escapeHtml(activePhrase?.virtue || '')}</p>

          <!-- Circular Counter Ring & Tap Medallion -->
          <div class="tasbih-ring-wrap">
            <svg class="tasbih-ring-svg" viewBox="0 0 224 224" aria-hidden="true">
              <defs>
                <linearGradient id="tasbihRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#D9B8A7" />
                  <stop offset="50%" stop-color="#B65D7A" />
                  <stop offset="100%" stop-color="#493B4D" />
                </linearGradient>
              </defs>
              <circle class="tasbih-ring-track" cx="112" cy="112" r="${ringRadius}" />
              <circle
                class="tasbih-ring-progress"
                id="tasbih-ring-arc"
                cx="112"
                cy="112"
                r="${ringRadius}"
                stroke-dasharray="${ringCircumference.toFixed(2)}"
                stroke-dashoffset="${dashOffset.toFixed(2)}"
              />
            </svg>

            <button type="button" class="tasbih-ring-center" id="tasbih-center-tap" aria-label="الضغط للتسبيح">
              <span class="tasbih-count-num" id="tasbih-count-display" aria-live="polite" aria-atomic="true">${WIRD.Arabic.formatNumber(count)}</span>
              <span class="tasbih-count-sub">${goalReached ? 'ما شاء الله! تم بلوغ الهدف' : `المتبقي ${WIRD.Arabic.formatNumber(Math.max(0, target - count))}`}</span>
            </button>

            <div class="tasbih-beads-accent" aria-hidden="true">
              <span class="tasbih-bead"></span>
              <span class="tasbih-bead"></span>
              <span class="tasbih-bead"></span>
              <span class="tasbih-bead"></span>
            </div>
          </div>

          <div class="tasbih-target-badge" id="tasbih-target-badge">
            ${WIRD.UI.icon('target')}
            <span>الهدف: ${WIRD.Arabic.formatNumber(target)}</span>
            ${goalReached ? `<span class="pill pill-success" style="padding:2px 8px;">مكتمل</span>` : ''}
          </div>

          <!-- Big Tactile Tap Button -->
          <button type="button" class="tasbih-tap-btn ${goalReached ? 'goal-reached' : ''}" id="tasbih-main-tap">
            ${WIRD.UI.icon('tap')}
            <span>تسبيح</span>
          </button>

          <p class="tasbih-keyboard-hint">بلوحة المفاتيح: المسافة أو ↑ للتسبيح، وBackspace أو ↓ للتراجع</p>

          <!-- Preset Targets Row -->
          <div class="tasbih-presets-bar" aria-label="الأهداف الجاهزة">
            ${(WIRD.TASBIH_TARGETS || [33, 99, 100, 1000]).map((val) => `
              <button type="button" class="preset-pill ${target === val ? 'active' : ''}" data-preset-target="${val}">
                ${WIRD.Arabic.formatNumber(val)}
              </button>
            `).join('')}
            <button type="button" class="preset-pill ${!(WIRD.TASBIH_TARGETS || []).includes(target) ? 'active' : ''}" id="tasbih-custom-target-btn">
              هدف مخصص
            </button>
          </div>

          <!-- Controls Row: Undo, Reset, New Session -->
          <div class="tasbih-controls-row">
            <button type="button" class="tasbih-ctrl-btn" id="tasbih-undo-btn" ${count === 0 ? 'disabled' : ''}>
              ${WIRD.UI.icon('undo')}
              <span>تراجع</span>
            </button>
            <button type="button" class="tasbih-ctrl-btn" id="tasbih-reset-btn" ${count === 0 ? 'disabled' : ''}>
              ${WIRD.UI.icon('refresh')}
              <span>إعادة تصفير</span>
            </button>
            <button type="button" class="tasbih-ctrl-btn" id="tasbih-new-session-btn">
              ${WIRD.UI.icon('spark')}
              <span>جلسة جديدة</span>
            </button>
            <button type="button" class="tasbih-ctrl-btn" id="tasbih-share-btn" ${todayCount === 0 ? 'disabled' : ''}>
              ${WIRD.UI.icon('share')}
              <span>مشاركة إنجازي</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Stats Summary Cards -->
      <section class="tasbih-summary-grid" style="margin-bottom:16px;">
        <div class="tasbih-stat-tile">
          <div>
            <span class="mini-stat-val">${WIRD.Arabic.formatNumber(todayCount)}</span>
            <span class="mini-stat-lbl">تسبيحات اليوم</span>
          </div>
          <span class="kpi-icon">${WIRD.UI.icon('sun')}</span>
        </div>
        <div class="tasbih-stat-tile">
          <div>
            <span class="mini-stat-val">${WIRD.Arabic.formatNumber(prevDaysTotal)}</span>
            <span class="mini-stat-lbl">الأيام السابقة</span>
          </div>
          <span class="kpi-icon">${WIRD.UI.icon('chart')}</span>
        </div>
        <div class="tasbih-stat-tile">
          <div>
            <span class="mini-stat-val">${WIRD.Arabic.formatNumber(tasbih.totalAllTime)}</span>
            <span class="mini-stat-lbl">إجمالي التسبيحات</span>
          </div>
          <span class="kpi-icon">${WIRD.UI.icon('award')}</span>
        </div>
      </section>

      <!-- Recent Sessions Log -->
      <section class="card">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h2 class="section-title" style="font-size:1rem;">سجل الجلسات الأخيرة</h2>
            <p class="section-subtitle">تُحفظ جلساتك تلقائياً عند بدء جلسة جديدة أو تغيير الذكر</p>
          </div>
          <span class="pill">${WIRD.Arabic.formatNumber(tasbih.sessions?.length || 0)} جلسة</span>
        </div>
        ${tasbih.sessions && tasbih.sessions.length > 0 ? `
          <div class="tasbih-session-list">
            ${tasbih.sessions.slice(0, 6).map((sess) => `
              <div class="session-row">
                <div>
                  <strong>${WIRD.Arabic.escapeHtml(sess.phraseText)}</strong>
                  <div style="font-size:0.75rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(WIRD.Dates.formatArabicShortDate(sess.dateKey))}</div>
                </div>
                <span class="pill pill-berry">${WIRD.Arabic.formatNumber(sess.count)} تسبيحة</span>
              </div>
            `).join('')}
          </div>
        ` : `
          <p style="margin:0;font-size:0.86rem;color:var(--text-muted);">ابدأ التسبيح ثم اضغط «جلسة جديدة» لحفظ الجلسة في سجلك دون فقدان الإحصائيات.</p>
        `}
      </section>
    `;

    const handleTap = (e) => {
      const focusedId = document.activeElement?.id || e?.currentTarget?.id || '';
      const { targetReachedNow } = WIRD.Store.incrementTasbih();
      WIRD.Notify.vibrate(14);

      if (targetReachedNow) {
        WIRD.Notify.vibrate([30, 45, 50]);
        WIRD.Notify.toast(`مبارك! أتممت ${WIRD.Arabic.formatNumber(target)} من «${activePhrase?.text || 'التسبيح'}»`, 'celebrate', 3400);
      }
      render();
      // Re-rendering drops focus; restore it so keyboard/screen-reader users can keep tapping.
      if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
    };

    root.querySelector('#tasbih-main-tap')?.addEventListener('click', handleTap);
    root.querySelector('#tasbih-center-tap')?.addEventListener('click', handleTap);

    root.querySelector('#tasbih-share-btn')?.addEventListener('click', () => {
      const phrase = activePhrase?.text || 'التسبيح';
      WIRD.UI.shareText({
        title: 'إنجازي في وِرد',
        text: `أتممت اليوم ${WIRD.Arabic.formatNumber(todayCount)} تسبيحة في وِرد، وآخر وردي: «${phrase}» ${WIRD.Arabic.formatNumber(count)} من ${WIRD.Arabic.formatNumber(target)}.`
      });
    });

    root.querySelector('#tasbih-undo-btn')?.addEventListener('click', () => {
      WIRD.Store.undoTasbih();
      WIRD.Notify.vibrate(8);
      render();
      document.getElementById('tasbih-main-tap')?.focus({ preventScroll: true });
    });

    root.querySelector('#tasbih-reset-btn')?.addEventListener('click', () => {
      WIRD.UI.confirmModal({
        title: 'تأكيد إعادة التصفير',
        message: 'هل تريد إعادة عداد الجلسة الحالية إلى الصفر؟ لن تتأثر إحصائياتك الإجمالية المحفوظة.',
        confirmLabel: 'تصفير العداد',
        danger: true,
        onConfirm: () => {
          WIRD.Store.resetCurrentTasbih();
          WIRD.Notify.toast('تم تصفير عداد الجلسة الحالية');
          render();
        }
      });
    });

    root.querySelector('#tasbih-new-session-btn')?.addEventListener('click', () => {
      if (count === 0) {
        WIRD.Notify.toast('الجلسة الحالية جاهزة بالفعل للبدء');
        return;
      }
      WIRD.Store.startNewTasbihSession();
      WIRD.Notify.toast('تم حفظ الجلسة السابقة وبدء جلسة جديدة', 'success');
      render();
    });

    root.querySelectorAll('[data-preset-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.getAttribute('data-preset-target'));
        WIRD.Store.setTasbihTarget(val);
        WIRD.Notify.toast(`تم ضبط الهدف على ${WIRD.Arabic.formatNumber(val)}`);
        render();
      });
    });

    root.querySelector('#tasbih-custom-target-btn')?.addEventListener('click', () => {
      WIRD.UI.openModal({
        title: 'تحديد هدف مخصص',
        bodyHtml: `
          <div class="input-group">
            <label class="input-label" for="custom-target-input">أدخل عدد التسبيحات المطلوب</label>
            <input type="number" min="1" max="100000" id="custom-target-input" class="input-field" value="${target}" placeholder="مثال: 500" />
          </div>
        `,
        actionsHtml: `
          <button type="button" class="btn btn-secondary" id="modal-cancel">إلغاء</button>
          <button type="button" class="btn btn-primary" id="modal-save-target">حفظ الهدف</button>
        `,
        onMount: () => {
          const input = document.getElementById('custom-target-input');
          input?.focus();
          document.getElementById('modal-cancel')?.addEventListener('click', WIRD.UI.closeModal);
          document.getElementById('modal-save-target')?.addEventListener('click', () => {
            const val = parseInt(input?.value, 10);
            if (!val || val < 1) {
              WIRD.Notify.toast('يرجى إدخال رقم صحيح أكبر من صفر');
              return;
            }
            WIRD.Store.setTasbihTarget(val);
            WIRD.UI.closeModal();
            WIRD.Notify.toast(`تم تعيين الهدف إلى ${WIRD.Arabic.formatNumber(val)}`, 'success');
            render();
          });
        }
      });
    });

    root.querySelector('#tasbih-phrase-btn')?.addEventListener('click', () => {
      WIRD.UI.openModal({
        title: 'اختر التسبيحة',
        bodyHtml: `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${phrases.map((p) => `
              <div style="display:flex;align-items:center;gap:8px;">
                <button type="button" class="btn ${p.id === tasbih.activePhraseId ? 'btn-primary' : 'btn-secondary'}" style="flex:1;justify-content:space-between;" data-pick-phrase="${WIRD.Arabic.escapeHtml(p.id)}">
                  <span>${WIRD.Arabic.escapeHtml(p.text)}</span>
                  <span style="font-size:0.76rem;opacity:0.85;">${p.isCustom ? 'مخصص' : 'مأثور'}</span>
                </button>
                ${p.isCustom ? `
                  <button type="button" class="icon-btn" data-delete-phrase="${WIRD.Arabic.escapeHtml(p.id)}" title="حذف التسبيحة" aria-label="حذف التسبيحة">
                    ${WIRD.UI.icon('trash')}
                  </button>
                ` : ''}
              </div>
            `).join('')}
          </div>
        `,
        actionsHtml: `<button type="button" class="btn btn-secondary" id="close-phrase-picker">إغلاق</button>`,
        onMount: () => {
          document.getElementById('close-phrase-picker')?.addEventListener('click', WIRD.UI.closeModal);
          document.querySelectorAll('[data-pick-phrase]').forEach((el) => {
            el.addEventListener('click', () => {
              WIRD.Store.setTasbihPhrase(el.getAttribute('data-pick-phrase'));
              WIRD.UI.closeModal();
              render();
            });
          });
          document.querySelectorAll('[data-delete-phrase]').forEach((el) => {
            el.addEventListener('click', () => {
              WIRD.Store.deleteCustomTasbihPhrase(el.getAttribute('data-delete-phrase'));
              WIRD.UI.closeModal();
              WIRD.Notify.toast('تم حذف التسبيحة المخصصة');
              render();
            });
          });
        }
      });
    });

    root.querySelector('#tasbih-add-phrase-btn')?.addEventListener('click', () => {
      WIRD.UI.openModal({
        title: 'إضافة تسبيحة مخصصة',
        bodyHtml: `
          <div class="input-group">
            <label class="input-label" for="custom-phrase-text">نص التسبيحة أو الذكر</label>
            <input type="text" id="custom-phrase-text" class="input-field" maxlength="120" placeholder="مثال: اللهم اغفر لي ولوالدي" />
          </div>
          <div class="input-group">
            <label class="input-label" for="custom-phrase-target">الهدف الافتراضي</label>
            <input type="number" id="custom-phrase-target" class="input-field" min="1" max="10000" value="33" />
          </div>
        `,
        actionsHtml: `
          <button type="button" class="btn btn-secondary" id="cancel-custom-phrase">إلغاء</button>
          <button type="button" class="btn btn-primary" id="save-custom-phrase">إضافة وتفعيل</button>
        `,
        onMount: () => {
          const textInput = document.getElementById('custom-phrase-text');
          const targetInput = document.getElementById('custom-phrase-target');
          textInput?.focus();
          document.getElementById('cancel-custom-phrase')?.addEventListener('click', WIRD.UI.closeModal);
          document.getElementById('save-custom-phrase')?.addEventListener('click', () => {
            const txt = (textInput?.value || '').trim();
            if (!txt) {
              WIRD.Notify.toast('يرجى كتابة نص التسبيحة أولاً');
              return;
            }
            const tgt = parseInt(targetInput?.value, 10) || 33;
            WIRD.Store.addCustomTasbihPhrase(txt, tgt);
            WIRD.UI.closeModal();
            WIRD.Notify.toast('تمت إضافة التسبيحة المخصصة بنجاح', 'success');
            render();
          });
        }
      });
    });

    if (!keyListenerAttached) {
      keyListenerAttached = true;
      document.addEventListener('keydown', (e) => {
        if (WIRD.Router.getCurrentRoute() !== 'tasbih') return;
        const modalOpen = document.getElementById('modal-backdrop')?.classList.contains('open');
        if (modalOpen) return;
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
        if (e.repeat && e.code !== 'Space') return;
        if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === '+') {
          e.preventDefault();
          document.getElementById('tasbih-main-tap')?.click();
        } else if (e.key === 'Backspace' || e.key === 'ArrowDown') {
          e.preventDefault();
          document.getElementById('tasbih-undo-btn')?.click();
        }
      });
    }
  }

  WIRD.Pages.Tasbih = { render };
})(window);

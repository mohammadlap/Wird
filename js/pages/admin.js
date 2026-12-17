/* ==========================================================================
   WIRD | وِرد — Admin & Super Admin Dashboard (`#admin`)
   All sensitive actions execute server-side via Edge Function & strict RLS.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  const state = {
    tab: 'overview',
    loading: false,
    error: '',
    overview: null,
    users: [],
    usersTotal: 0,
    usersPage: 1,
    usersPageSize: 15,
    usersQuery: '',
    usersRoleFilter: 'all',
    usersStatusFilter: 'all',
    announcements: [],
    feedback: [],
    feedbackStatusFilter: 'all',
    auditLogs: [],
    config: {
      maintenance_mode: { enabled: false, message: '' },
      min_supported_version: { web: '1.3.0', android: '1.3.0' }
    }
  };

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
    } catch (_) {
      return String(iso);
    }
  }

  function formatNum(n) {
    return Number(n || 0).toLocaleString('en-US');
  }

  function variantLabel(v) {
    if (v === 'warning') return 'تنبيه هام';
    if (v === 'maintenance') return 'صيانة';
    if (v === 'reminder') return 'تذكير إيماني';
    return 'إعلان عام';
  }

  function feedbackCategoryLabel(c) {
    const map = {
      suggestion: 'اقتراح',
      bug: 'مشكلة تقنية',
      content: 'محتوى شرعي',
      account: 'الحساب والمزامنة',
      other: 'أخرى'
    };
    return map[c] || 'أخرى';
  }

  function feedbackStatusLabel(s) {
    const map = {
      new: { label: 'جديد', cls: 'pill-rose' },
      in_review: { label: 'قيد المراجعة', cls: 'pill-gold' },
      resolved: { label: 'تم الحل', cls: 'pill-success' },
      closed: { label: 'مغلق', cls: 'pill-plum' }
    };
    return map[s] || { label: s, cls: 'pill-plum' };
  }

  async function loadTabData(tab = state.tab) {
    if (!WIRD.Auth?.isAdmin?.() || WIRD.Auth?.isOffline?.()) return;
    state.loading = true;
    state.error = '';
    renderViewOnly();

    try {
      if (tab === 'overview') {
        const res = await WIRD.AdminService.getOverview();
        state.overview = res.overview || null;
      } else if (tab === 'users') {
        const res = await WIRD.AdminService.listUsers({
          page: state.usersPage,
          pageSize: state.usersPageSize,
          query: state.usersQuery,
          role: state.usersRoleFilter,
          status: state.usersStatusFilter
        });
        state.users = res.users || [];
        state.usersTotal = Number(res.total || 0);
      } else if (tab === 'announcements') {
        state.announcements = await WIRD.AdminService.adminListAnnouncements();
      } else if (tab === 'feedback') {
        state.feedback = await WIRD.AdminService.adminListFeedback({
          status: state.feedbackStatusFilter
        });
      } else if (tab === 'system') {
        const [op, logs] = await Promise.all([
          WIRD.AdminService.refreshPublicOperationalData({ force: true }),
          WIRD.AdminService.listAuditLogs({ limit: 40 })
        ]);
        state.config = op.config || state.config;
        state.auditLogs = logs || [];
      }
    } catch (err) {
      state.error = err?.message || 'تعذر تحميل بيانات الإدارة';
    } finally {
      state.loading = false;
      renderViewOnly();
    }
  }

  function renderOverviewTab() {
    const ov = state.overview;
    if (!ov) {
      return `<div class="card"><p style="margin:0;color:var(--text-muted);">اضغط تحديث لعرض الإحصائيات العامة.</p></div>`;
    }
    return `
      <div class="admin-kpi-grid">
        <div class="admin-kpi-card">
          <div class="admin-kpi-label">إجمالي الحسابات</div>
          <div class="admin-kpi-value">${formatNum(ov.totalUsers)}</div>
        </div>
        <div class="admin-kpi-card">
          <div class="admin-kpi-label">حسابات نشطة</div>
          <div class="admin-kpi-value" style="color:var(--color-success);">${formatNum(ov.activeUsers)}</div>
        </div>
        <div class="admin-kpi-card">
          <div class="admin-kpi-label">حسابات معطّلة</div>
          <div class="admin-kpi-value" style="color:var(--color-danger);">${formatNum(ov.disabledUsers)}</div>
        </div>
        <div class="admin-kpi-card">
          <div class="admin-kpi-label">المشرفون</div>
          <div class="admin-kpi-value">${formatNum(Number(ov.adminsCount || 0) + Number(ov.superAdminsCount || 0))}</div>
        </div>
        <div class="admin-kpi-card">
          <div class="admin-kpi-label">بلاغات جديدة</div>
          <div class="admin-kpi-value">${formatNum(ov.openFeedbackCount)}</div>
        </div>
        <div class="admin-kpi-card">
          <div class="admin-kpi-label">الويب / Android</div>
          <div class="admin-kpi-value">${formatNum(ov.webUsers)} / ${formatNum(ov.androidUsers)}</div>
        </div>
        <div class="admin-kpi-card">
          <div class="admin-kpi-label">إجمالي التسبيحات</div>
          <div class="admin-kpi-value">${formatNum(ov.totalTasbih)}</div>
        </div>
        <div class="admin-kpi-card">
          <div class="admin-kpi-label">صفحات القرآن / الختمات</div>
          <div class="admin-kpi-value">${formatNum(ov.totalPagesRead)} / ${formatNum(ov.totalKhatmahs)}</div>
        </div>
      </div>
    `;
  }

  function renderUsersTab() {
    const myId = WIRD.Auth?.getState?.()?.user?.id || '';
    const isSuper = WIRD.Auth?.isSuperAdmin?.() || false;
    const totalPages = Math.max(1, Math.ceil(state.usersTotal / state.usersPageSize));

    return `
      <section class="card" style="margin-bottom:12px;">
        <div class="admin-filter-row">
          <input type="search" id="admin-user-search" class="input-field" placeholder="بحث بالاسم أو البريد الإلكتروني..." value="${WIRD.Arabic.escapeHtml(state.usersQuery)}" />
          <select id="admin-user-role-filter" class="select-field" aria-label="تصفية حسب الدور">
            <option value="all" ${state.usersRoleFilter === 'all' ? 'selected' : ''}>كل الأدوار</option>
            <option value="user" ${state.usersRoleFilter === 'user' ? 'selected' : ''}>مستخدم</option>
            <option value="admin" ${state.usersRoleFilter === 'admin' ? 'selected' : ''}>مشرف</option>
            <option value="super_admin" ${state.usersRoleFilter === 'super_admin' ? 'selected' : ''}>مشرف أعلى</option>
          </select>
          <select id="admin-user-status-filter" class="select-field" aria-label="تصفية حسب الحالة">
            <option value="all" ${state.usersStatusFilter === 'all' ? 'selected' : ''}>كل الحالات</option>
            <option value="active" ${state.usersStatusFilter === 'active' ? 'selected' : ''}>نشط</option>
            <option value="disabled" ${state.usersStatusFilter === 'disabled' ? 'selected' : ''}>معطّل</option>
          </select>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:0.82rem;color:var(--text-muted);">
          <span>العدد الإجمالي: <strong>${formatNum(state.usersTotal)}</strong></span>
          <button type="button" class="btn btn-primary btn-sm" id="admin-user-search-btn">تطبيق البحث</button>
        </div>
      </section>

      <div class="admin-list-stack">
        ${state.loading && !state.users.length
          ? `<div class="card"><p style="margin:0;color:var(--text-muted);">جاري تحميل قائمة المستخدمين...</p></div>`
          : !state.users.length
            ? `<div class="card"><p style="margin:0;color:var(--text-muted);">لا يوجد مستخدمون مطابقون لنتيجة البحث.</p></div>`
            : state.users.map((u) => {
              const isSelf = u.id === myId;
              const canManageTarget = !isSelf && (isSuper || u.role === 'user');
              const roleBadgeCls = u.role === 'super_admin' ? 'pill-rose' : u.role === 'admin' ? 'pill-plum' : 'pill-gold';
              const act = u.activity || {};
              const auth = u.auth || {};
              return `
                <article class="admin-item-card" data-user-id="${WIRD.Arabic.escapeHtml(u.id)}">
                  <div class="admin-item-head">
                    <div style="min-width:0;flex:1;">
                      <strong style="display:block;font-size:0.98rem;color:var(--text-primary);">
                        ${WIRD.Arabic.escapeHtml(u.display_name || 'بدون اسم')}
                        ${isSelf ? '<span style="font-size:0.76rem;color:var(--color-berry);">(أنت)</span>' : ''}
                      </strong>
                      <div style="font-size:0.82rem;color:var(--text-secondary);overflow-wrap:anywhere;" dir="ltr">
                        ${WIRD.Arabic.escapeHtml(u.email || '')}
                      </div>
                    </div>
                    <div class="admin-item-meta">
                      <span class="pill ${roleBadgeCls}">${WIRD.Arabic.escapeHtml(WIRD.Auth.getRoleLabel(u.role))}</span>
                      <span class="pill ${u.status === 'active' ? 'pill-success' : 'pill-rose'}">${u.status === 'active' ? 'نشط' : 'معطّل'}</span>
                      <span class="pill pill-plum">${auth.provider === 'google' ? 'Google' : 'Email'}</span>
                    </div>
                  </div>
                  <div style="font-size:0.79rem;color:var(--text-muted);line-height:1.7;">
                    التسجيل: ${WIRD.Arabic.escapeHtml(formatDate(u.created_at))} •
                    آخر دخول: ${WIRD.Arabic.escapeHtml(formatDate(auth.lastSignInAt || u.last_seen_at))} •
                    التسبيح: ${formatNum(act.total_tasbih)} •
                    صفحات القرآن: ${formatNum(act.total_pages_read)} •
                    المنصة: ${WIRD.Arabic.escapeHtml(act.platform || 'web')}
                    ${u.disabled_reason ? `<br><span style="color:var(--color-danger);">سبب التعطيل: ${WIRD.Arabic.escapeHtml(u.disabled_reason)}</span>` : ''}
                  </div>
                  ${canManageTarget ? `
                    <div class="admin-item-actions">
                      ${isSuper ? `
                        <select class="select-field select-compact" data-role-select="${WIRD.Arabic.escapeHtml(u.id)}" aria-label="تغيير الدور">
                          <option value="user" ${u.role === 'user' ? 'selected' : ''}>مستخدم</option>
                          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>مشرف</option>
                          <option value="super_admin" ${u.role === 'super_admin' ? 'selected' : ''}>مشرف أعلى</option>
                        </select>
                        <button type="button" class="btn btn-secondary btn-sm" data-save-role="${WIRD.Arabic.escapeHtml(u.id)}">حفظ الدور</button>
                      ` : ''}
                      <button type="button" class="btn btn-secondary btn-sm" data-toggle-status="${WIRD.Arabic.escapeHtml(u.id)}" data-current-status="${WIRD.Arabic.escapeHtml(u.status)}">
                        ${u.status === 'active' ? 'تعطيل الحساب' : 'تفعيل الحساب'}
                      </button>
                      <button type="button" class="btn btn-danger btn-sm" data-delete-user="${WIRD.Arabic.escapeHtml(u.id)}" data-user-email="${WIRD.Arabic.escapeHtml(u.email || '')}">
                        حذف نهائي
                      </button>
                    </div>
                  ` : ''}
                </article>
              `;
            }).join('')}
      </div>

      ${totalPages > 1 ? `
        <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-top:14px;">
          <button type="button" class="btn btn-secondary btn-sm" id="admin-users-prev" ${state.usersPage <= 1 ? 'disabled' : ''}>السابق</button>
          <span style="font-size:0.84rem;color:var(--text-secondary);">صفحة ${state.usersPage} من ${totalPages}</span>
          <button type="button" class="btn btn-secondary btn-sm" id="admin-users-next" ${state.usersPage >= totalPages ? 'disabled' : ''}>التالي</button>
        </div>
      ` : ''}
    `;
  }

  function renderAnnouncementsTab() {
    return `
      <section class="card" style="margin-bottom:14px;">
        <h3 style="margin:0 0 10px;font-size:1rem;">إنشاء إعلان أو تنبيه داخل التطبيق</h3>
        <form id="admin-ann-form" class="auth-form">
          <div class="input-group">
            <label class="input-label" for="ann-title">عنوان الإعلان</label>
            <input type="text" id="ann-title" class="input-field" maxlength="200" required placeholder="مثال: تحديث جديد في قسم المصحف" />
          </div>
          <div class="input-group">
            <label class="input-label" for="ann-body">نص الرسالة</label>
            <textarea id="ann-body" class="input-field" rows="3" maxlength="2000" required placeholder="اكتب نص الإعلان الذي سيظهر للمستخدمين..."></textarea>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
            <div class="input-group">
              <label class="input-label" for="ann-variant">النوع</label>
              <select id="ann-variant" class="select-field">
                <option value="info">إعلان عام</option>
                <option value="reminder">تذكير إيماني</option>
                <option value="warning">تنبيه هام</option>
                <option value="maintenance">تنويه صيانة</option>
              </select>
            </div>
            <div class="input-group">
              <label class="input-label" for="ann-route">مسار الانتقال (اختياري)</label>
              <select id="ann-route" class="select-field">
                <option value="">دون توجيه</option>
                <option value="quran">القرآن الكريم</option>
                <option value="prayer">مواقيت الصلاة</option>
                <option value="adhkar">الأذكار</option>
                <option value="account">الحساب الشخصي</option>
              </select>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm">نشر الإعلان</button>
          </div>
        </form>
      </section>

      <div class="admin-list-stack">
        ${!state.announcements.length
          ? `<div class="card"><p style="margin:0;color:var(--text-muted);">لا توجد إعلانات حالياً.</p></div>`
          : state.announcements.map((a) => `
              <article class="admin-item-card">
                <div class="admin-item-head">
                  <div>
                    <strong style="font-size:0.96rem;">${WIRD.Arabic.escapeHtml(a.title)}</strong>
                    <p style="margin:4px 0 0;font-size:0.84rem;color:var(--text-secondary);line-height:1.7;">${WIRD.Arabic.escapeHtml(a.body)}</p>
                  </div>
                  <div class="admin-item-meta">
                    <span class="pill pill-plum">${WIRD.Arabic.escapeHtml(variantLabel(a.variant))}</span>
                    <span class="pill ${a.is_active ? 'pill-success' : 'pill-gold'}">${a.is_active ? 'نشط' : 'متوقف'}</span>
                  </div>
                </div>
                <div class="admin-item-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-toggle-ann="${WIRD.Arabic.escapeHtml(a.id)}" data-ann-active="${a.is_active ? '1' : '0'}">
                    ${a.is_active ? 'إيقاف العرض' : 'إعادة التفعيل'}
                  </button>
                  <button type="button" class="btn btn-danger btn-sm" data-delete-ann="${WIRD.Arabic.escapeHtml(a.id)}">حذف</button>
                </div>
              </article>
            `).join('')}
      </div>
    `;
  }

  function renderFeedbackTab() {
    const isSuper = WIRD.Auth?.isSuperAdmin?.() || false;
    return `
      <section class="card" style="margin-bottom:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <strong style="font-size:0.95rem;">صندوق الملاحظات والبلاغات</strong>
          <select id="admin-fb-filter" class="select-field select-compact" aria-label="تصفية البلاغات">
            <option value="all" ${state.feedbackStatusFilter === 'all' ? 'selected' : ''}>كل الحالات</option>
            <option value="new" ${state.feedbackStatusFilter === 'new' ? 'selected' : ''}>جديد</option>
            <option value="in_review" ${state.feedbackStatusFilter === 'in_review' ? 'selected' : ''}>قيد المراجعة</option>
            <option value="resolved" ${state.feedbackStatusFilter === 'resolved' ? 'selected' : ''}>تم الحل</option>
            <option value="closed" ${state.feedbackStatusFilter === 'closed' ? 'selected' : ''}>مغلق</option>
          </select>
        </div>
      </section>

      <div class="admin-list-stack">
        ${!state.feedback.length
          ? `<div class="card"><p style="margin:0;color:var(--text-muted);">لا توجد بلاغات أو ملاحظات حالياً.</p></div>`
          : state.feedback.map((f) => {
              const stInfo = feedbackStatusLabel(f.status);
              const senderText = f.sender?.display_name
                ? `${f.sender.display_name} (${f.sender.email || ''})`
                : f.sender?.email || f.user_id;
              return `
                <article class="admin-item-card">
                  <div class="admin-item-head">
                    <div>
                      <strong style="font-size:0.96rem;">${WIRD.Arabic.escapeHtml(f.subject)}</strong>
                      <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">
                        المرسل: ${WIRD.Arabic.escapeHtml(senderText)} • ${WIRD.Arabic.escapeHtml(formatDate(f.created_at))}
                      </div>
                    </div>
                    <div class="admin-item-meta">
                      <span class="pill pill-plum">${WIRD.Arabic.escapeHtml(feedbackCategoryLabel(f.category))}</span>
                      <span class="pill ${stInfo.cls}">${WIRD.Arabic.escapeHtml(stInfo.label)}</span>
                    </div>
                  </div>
                  <p style="margin:0;font-size:0.86rem;color:var(--text-secondary);line-height:1.75;white-space:pre-wrap;">${WIRD.Arabic.escapeHtml(f.message)}</p>
                  <div class="admin-item-actions">
                    <select class="select-field select-compact" data-fb-status="${WIRD.Arabic.escapeHtml(f.id)}">
                      <option value="new" ${f.status === 'new' ? 'selected' : ''}>جديد</option>
                      <option value="in_review" ${f.status === 'in_review' ? 'selected' : ''}>قيد المراجعة</option>
                      <option value="resolved" ${f.status === 'resolved' ? 'selected' : ''}>تم الحل</option>
                      <option value="closed" ${f.status === 'closed' ? 'selected' : ''}>مغلق</option>
                    </select>
                    <input type="text" class="input-field" style="flex:1;min-width:180px;" data-fb-note="${WIRD.Arabic.escapeHtml(f.id)}" value="${WIRD.Arabic.escapeHtml(f.admin_note || '')}" placeholder="ملاحظة أو رد الإدارة..." />
                    <button type="button" class="btn btn-primary btn-sm" data-save-fb="${WIRD.Arabic.escapeHtml(f.id)}">حفظ</button>
                    ${isSuper ? `<button type="button" class="btn btn-danger btn-sm" data-delete-fb="${WIRD.Arabic.escapeHtml(f.id)}">حذف</button>` : ''}
                  </div>
                </article>
              `;
            }).join('')}
      </div>
    `;
  }

  function renderSystemTab() {
    const isSuper = WIRD.Auth?.isSuperAdmin?.() || false;
    const maint = state.config.maintenance_mode || { enabled: false, message: '' };
    const ver = state.config.min_supported_version || { web: '1.3.0', android: '1.3.0' };

    return `
      <section class="card" style="margin-bottom:14px;">
        <h3 style="margin:0 0 8px;font-size:1rem;">إعدادات التطبيق العامة</h3>
        ${!isSuper ? `<div class="auth-alert is-info">تعديل إعدادات النظام متاح للمشرف الأعلى فقط؛ يظهر لك هنا للعرض.</div>` : ''}
        <form id="admin-config-form" class="auth-form">
          <div class="setting-row" style="margin-bottom:8px;">
            <div class="setting-info">
              <h4>تفعيل تنويه وضع الصيانة</h4>
              <p>يعرض شريط تنبيه أعلى الرئيسية للمستخدمين عند إجراء صيانة مجدولة</p>
            </div>
            <label class="switch">
              <input type="checkbox" id="cfg-maint-enabled" ${maint.enabled ? 'checked' : ''} ${!isSuper ? 'disabled' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>
          <div class="input-group">
            <label class="input-label" for="cfg-maint-msg">رسالة الصيانة</label>
            <input type="text" id="cfg-maint-msg" class="input-field" value="${WIRD.Arabic.escapeHtml(maint.message || '')}" placeholder="مثال: نجري تحديثات سريعة لتحسين الخدمة..." ${!isSuper ? 'disabled' : ''} />
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
            <div class="input-group">
              <label class="input-label" for="cfg-ver-web">أدنى إصدار ويب مدعوم</label>
              <input type="text" id="cfg-ver-web" class="input-field" dir="ltr" value="${WIRD.Arabic.escapeHtml(ver.web || '1.3.0')}" ${!isSuper ? 'disabled' : ''} />
            </div>
            <div class="input-group">
              <label class="input-label" for="cfg-ver-android">أدنى إصدار Android مدعوم</label>
              <input type="text" id="cfg-ver-android" class="input-field" dir="ltr" value="${WIRD.Arabic.escapeHtml(ver.android || '1.3.0')}" ${!isSuper ? 'disabled' : ''} />
            </div>
          </div>
          ${isSuper ? `
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary btn-sm">حفظ إعدادات النظام</button>
            </div>
          ` : ''}
        </form>
      </section>

      <section class="card">
        <h3 style="margin:0 0 10px;font-size:1rem;">سجل الرقابة الإدارية (Audit Log)</h3>
        <div class="admin-list-stack">
          ${!state.auditLogs.length
            ? `<p style="margin:0;color:var(--text-muted);font-size:0.85rem;">لا توجد عمليات مسجلة بعد.</p>`
            : state.auditLogs.map((log) => `
                <div style="padding:10px 12px;border-radius:var(--radius-md);background:var(--bg-surface-muted);font-size:0.8rem;line-height:1.65;">
                  <strong>${WIRD.Arabic.escapeHtml(log.action)}</strong> •
                  بواسطة: <span dir="ltr">${WIRD.Arabic.escapeHtml(log.actor_email || log.actor_id || 'system')}</span>
                  (${WIRD.Arabic.escapeHtml(WIRD.Auth.getRoleLabel(log.actor_role))})
                  ${log.target_email ? ` ← المستهدف: <span dir="ltr">${WIRD.Arabic.escapeHtml(log.target_email)}</span>` : ''}
                  <div style="color:var(--text-muted);font-size:0.75rem;">${WIRD.Arabic.escapeHtml(formatDate(log.created_at))}</div>
                </div>
              `).join('')}
        </div>
      </section>
    `;
  }

  function renderViewOnly() {
    const root = document.getElementById('page-admin');
    if (!root) return;

    if (!WIRD.Auth?.isAdmin?.()) {
      root.innerHTML = `
        <section class="card">
          <h2 style="margin:0 0 8px;">غير مصرح بالوصول</h2>
          <p style="margin:0 0 12px;color:var(--text-secondary);">هذه الصفحة مخصصة للمشرفين والمشرفين الأعلين فقط.</p>
          <button type="button" class="btn btn-primary btn-sm" id="admin-back-home-btn">العودة إلى الرئيسية</button>
        </section>
      `;
      root.querySelector('#admin-back-home-btn')?.addEventListener('click', () => WIRD.Router.navigate('home'));
      return;
    }

    const offline = WIRD.Auth?.isOffline?.() || false;
    const roleLabel = WIRD.Auth.getRoleLabel();

    let tabHtml = '';
    if (state.tab === 'overview') tabHtml = renderOverviewTab();
    else if (state.tab === 'users') tabHtml = renderUsersTab();
    else if (state.tab === 'announcements') tabHtml = renderAnnouncementsTab();
    else if (state.tab === 'feedback') tabHtml = renderFeedbackTab();
    else tabHtml = renderSystemTab();

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('settings')} <span>لوحة الإدارة</span></h1>
          <p class="section-subtitle">صلاحيتك الحالية: ${WIRD.Arabic.escapeHtml(roleLabel)} — جميع العمليات الحساسة محمية عبر الخادم</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="admin-refresh-btn" ${offline || state.loading ? 'disabled' : ''}>
          ${state.loading ? 'جاري التحديث...' : 'تحديث'}
        </button>
      </section>

      ${offline ? `<div class="auth-alert is-info">أنت حالياً دون اتصال بالإنترنت؛ تتطلب إدارة المستخدمين والإعلانات اتصالاً نشطاً.</div>` : ''}
      ${state.error ? `<div class="auth-alert is-error">${WIRD.Arabic.escapeHtml(state.error)}</div>` : ''}

      <nav class="admin-tabs-bar" aria-label="تبويبات الإدارة">
        <button type="button" class="admin-tab-btn ${state.tab === 'overview' ? 'is-active' : ''}" data-admin-tab="overview">نظرة عامة</button>
        <button type="button" class="admin-tab-btn ${state.tab === 'users' ? 'is-active' : ''}" data-admin-tab="users">المستخدمون</button>
        <button type="button" class="admin-tab-btn ${state.tab === 'announcements' ? 'is-active' : ''}" data-admin-tab="announcements">الإعلانات</button>
        <button type="button" class="admin-tab-btn ${state.tab === 'feedback' ? 'is-active' : ''}" data-admin-tab="feedback">البلاغات</button>
        <button type="button" class="admin-tab-btn ${state.tab === 'system' ? 'is-active' : ''}" data-admin-tab="system">النظام والسجل</button>
      </nav>

      ${tabHtml}
    `;

    bindEvents(root);
  }

  function bindEvents(root) {
    root.querySelector('#admin-refresh-btn')?.addEventListener('click', () => loadTabData(state.tab));

    root.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.getAttribute('data-admin-tab') || 'overview';
        loadTabData(state.tab);
      });
    });

    // Users tab events
    const runSearch = () => {
      state.usersQuery = document.getElementById('admin-user-search')?.value || '';
      state.usersRoleFilter = document.getElementById('admin-user-role-filter')?.value || 'all';
      state.usersStatusFilter = document.getElementById('admin-user-status-filter')?.value || 'all';
      state.usersPage = 1;
      loadTabData('users');
    };
    root.querySelector('#admin-user-search-btn')?.addEventListener('click', runSearch);
    root.querySelector('#admin-user-search')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runSearch();
    });
    root.querySelector('#admin-user-role-filter')?.addEventListener('change', runSearch);
    root.querySelector('#admin-user-status-filter')?.addEventListener('change', runSearch);

    root.querySelector('#admin-users-prev')?.addEventListener('click', () => {
      if (state.usersPage > 1) {
        state.usersPage -= 1;
        loadTabData('users');
      }
    });
    root.querySelector('#admin-users-next')?.addEventListener('click', () => {
      state.usersPage += 1;
      loadTabData('users');
    });

    root.querySelectorAll('[data-save-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-save-role');
        const nextRole = root.querySelector(`[data-role-select="${uid}"]`)?.value;
        if (!uid || !nextRole) return;
        WIRD.UI.confirmModal({
          title: 'تأكيد تغيير الدور',
          message: `هل تريد تغيير دور هذا الحساب إلى «${WIRD.Auth.getRoleLabel(nextRole)}»؟`,
          confirmLabel: 'تأكيد التغيير',
          onConfirm: async () => {
            try {
              await WIRD.AdminService.updateUserRole(uid, nextRole);
              WIRD.Notify.toast('تم تحديث الدور بنجاح', 'success');
              loadTabData('users');
            } catch (err) {
              WIRD.Notify.toast(err.message, 'warning');
            }
          }
        });
      });
    });

    root.querySelectorAll('[data-toggle-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-toggle-status');
        const cur = btn.getAttribute('data-current-status');
        const nextStatus = cur === 'active' ? 'disabled' : 'active';
        if (nextStatus === 'active') {
          WIRD.UI.confirmModal({
            title: 'إعادة تفعيل الحساب',
            message: 'سيتمكن المستخدم من تسجيل الدخول والمزامنة مجدداً.',
            confirmLabel: 'تفعيل الحساب',
            onConfirm: async () => {
              try {
                await WIRD.AdminService.setUserStatus(uid, 'active', '');
                WIRD.Notify.toast('تم تفعيل الحساب بنجاح', 'success');
                loadTabData('users');
              } catch (err) {
                WIRD.Notify.toast(err.message, 'warning');
              }
            }
          });
        } else {
          WIRD.UI.openModal({
            title: 'تعطيل الحساب',
            bodyHtml: `
              <p style="margin:0 0 10px;font-size:0.86rem;color:var(--text-secondary);">لن يتمكن صاحب الحساب من دخول التطبيق أو مزامنة البيانات حتى يتم تفعيله مجدداً.</p>
              <div class="input-group">
                <label class="input-label" for="disable-reason-input">سبب التعطيل (اختياري)</label>
                <input type="text" id="disable-reason-input" class="input-field" maxlength="300" placeholder="مثال: مخالفة شروط الاستخدام" />
              </div>
            `,
            actionsHtml: `
              <button type="button" class="btn btn-secondary btn-sm" id="disable-cancel-btn">إلغاء</button>
              <button type="button" class="btn btn-danger btn-sm" id="disable-confirm-btn">تعطيل الحساب</button>
            `,
            onMount: () => {
              document.getElementById('disable-cancel-btn')?.addEventListener('click', WIRD.UI.closeModal);
              document.getElementById('disable-confirm-btn')?.addEventListener('click', async () => {
                const reason = document.getElementById('disable-reason-input')?.value || '';
                WIRD.UI.closeModal();
                try {
                  await WIRD.AdminService.setUserStatus(uid, 'disabled', reason);
                  WIRD.Notify.toast('تم تعطيل الحساب', 'success');
                  loadTabData('users');
                } catch (err) {
                  WIRD.Notify.toast(err.message, 'warning');
                }
              });
            }
          });
        }
      });
    });

    root.querySelectorAll('[data-delete-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-delete-user');
        const email = btn.getAttribute('data-user-email') || uid;
        WIRD.UI.confirmModal({
          title: 'حذف الحساب نهائياً',
          message: `تحذير: سيتم حذف الحساب (${email}) وجميع بياناته السحابية نهائياً ولا يمكن التراجع عن هذا الإجراء.`,
          confirmLabel: 'حذف نهائي',
          danger: true,
          onConfirm: async () => {
            try {
              await WIRD.AdminService.deleteUser(uid);
              WIRD.Notify.toast('تم حذف الحساب نهائياً', 'success');
              loadTabData('users');
            } catch (err) {
              WIRD.Notify.toast(err.message, 'warning');
            }
          }
        });
      });
    });

    // Announcements tab events
    root.querySelector('#admin-ann-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await WIRD.AdminService.createAnnouncement({
          title: document.getElementById('ann-title')?.value,
          body: document.getElementById('ann-body')?.value,
          variant: document.getElementById('ann-variant')?.value,
          targetRoute: document.getElementById('ann-route')?.value,
          isActive: true
        });
        WIRD.Notify.toast('تم نشر الإعلان بنجاح', 'success');
        loadTabData('announcements');
      } catch (err) {
        WIRD.Notify.toast(err.message, 'warning');
      }
    });

    root.querySelectorAll('[data-toggle-ann]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-ann');
        const isActive = btn.getAttribute('data-ann-active') === '1';
        try {
          await WIRD.AdminService.updateAnnouncement(id, { is_active: !isActive });
          WIRD.Notify.toast(!isActive ? 'تم تفعيل الإعلان' : 'تم إيقاف الإعلان', 'success');
          loadTabData('announcements');
        } catch (err) {
          WIRD.Notify.toast(err.message, 'warning');
        }
      });
    });

    root.querySelectorAll('[data-delete-ann]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-delete-ann');
        WIRD.UI.confirmModal({
          title: 'حذف الإعلان',
          message: 'هل تريد حذف هذا الإعلان نهائياً؟',
          confirmLabel: 'حذف',
          danger: true,
          onConfirm: async () => {
            try {
              await WIRD.AdminService.deleteAnnouncement(id);
              WIRD.Notify.toast('تم حذف الإعلان', 'success');
              loadTabData('announcements');
            } catch (err) {
              WIRD.Notify.toast(err.message, 'warning');
            }
          }
        });
      });
    });

    // Feedback tab events
    root.querySelector('#admin-fb-filter')?.addEventListener('change', (e) => {
      state.feedbackStatusFilter = e.target.value || 'all';
      loadTabData('feedback');
    });

    root.querySelectorAll('[data-save-fb]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-save-fb');
        const status = root.querySelector(`[data-fb-status="${id}"]`)?.value || 'in_review';
        const adminNote = root.querySelector(`[data-fb-note="${id}"]`)?.value || '';
        try {
          await WIRD.AdminService.updateFeedback(id, { status, adminNote });
          WIRD.Notify.toast('تم تحديث حالة البلاغ وحفظ الرد', 'success');
          loadTabData('feedback');
        } catch (err) {
          WIRD.Notify.toast(err.message, 'warning');
        }
      });
    });

    root.querySelectorAll('[data-delete-fb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-delete-fb');
        WIRD.UI.confirmModal({
          title: 'حذف البلاغ',
          message: 'هل تريد حذف هذه الرسالة نهائياً؟',
          confirmLabel: 'حذف',
          danger: true,
          onConfirm: async () => {
            try {
              await WIRD.AdminService.deleteFeedback(id);
              WIRD.Notify.toast('تم حذف الرسالة', 'success');
              loadTabData('feedback');
            } catch (err) {
              WIRD.Notify.toast(err.message, 'warning');
            }
          }
        });
      });
    });

    // System config form
    root.querySelector('#admin-config-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const enabled = Boolean(document.getElementById('cfg-maint-enabled')?.checked);
        const message = String(document.getElementById('cfg-maint-msg')?.value || '').trim();
        const web = String(document.getElementById('cfg-ver-web')?.value || '1.3.0').trim();
        const android = String(document.getElementById('cfg-ver-android')?.value || '1.3.0').trim();

        await Promise.all([
          WIRD.AdminService.updateAppConfig('maintenance_mode', { enabled, message }),
          WIRD.AdminService.updateAppConfig('min_supported_version', { web, android })
        ]);
        WIRD.Notify.toast('تم حفظ إعدادات النظام العامة بنجاح', 'success');
        loadTabData('system');
      } catch (err) {
        WIRD.Notify.toast(err.message, 'warning');
      }
    });
  }

  function render() {
    renderViewOnly();
    if (WIRD.Auth?.isAdmin?.() && !WIRD.Auth?.isOffline?.()) {
      loadTabData(state.tab);
    }
  }

  WIRD.Pages.Admin = { render };
})(window);

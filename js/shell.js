'use strict';
/* App shell (sidebar + top bar), notifications, dashboard, portal. */
(function () {
  const { esc, $, $$ } = M;
  const ADMIN_NAV = [
    ['home', 'الرئيسية', 'home', 'm'], ['news', 'إدارة الأخبار', 'news', 'm'], ['announcements', 'الإعلانات والقرارات', 'megaphone', 'm'],
    ['calendar', 'التقويم المدرسي', 'cal', 'm'], ['exams', 'الامتحانات والتقييمات', 'exam', 'm'], ['seats', 'أرقام الجلوس', 'student', 'm'], ['trips', 'الرحلات والفعاليات', 'trip', 'm'],
    ['desk', 'مركز شؤون الطلبة', 'mail', 'm'], ['chats', 'المحادثات', 'chat', 'm'], ['codes', 'أكواد ربط الأولياء', 'link', 'm'], ['staff', 'إدارة الموظفين', 'users', 'a'], ['import', 'استيراد الطلاب والأولياء', 'users', 'a'], ['classes', 'إدارة الفصول', 'class', 'm'], ['students', 'إدارة الطلاب', 'student', 'm'],
    ['parents', 'إدارة أولياء الأمور', 'parent', 'm'], ['permissions', 'الصلاحيات', 'lock', 'a'], ['logs', 'سجل النشاطات', 'log', 'a'], ['settings', 'إعدادات المدرسة', 'gear', 'a'],
    ['tasks', 'المهام الداخلية', 'log', 'g'], ['dept', 'متابعة الإدارات', 'home', 'g'], ['reports', 'التقارير', 'exam', 'g'], ['casepolicy', 'سياسة السجلات الحساسة', 'lock', 'a'], ['appts', 'المواعيد', 'cal', 'm'], ['search', 'بحث موحد', 'news', 'm'], ['profile', 'حسابي', 'gear', 'm']
  ];
  M.canAccess = (need, role) => need === 'm' ? M.isManager(role) : need === 'g' ? M.isMgmt(role) : M.isAdmin(role);

  M.shell = function (root, { base, items, active, title }) {
    const r = M.role(), name = M.state.profile?.full_name || M.state.user?.email || '';
    root.innerHTML = `<div class="shell"><aside class="side" id="side">
      <a class="brand" href="#/">${M.logoHtml()}<span>${esc(M.state.school?.name || 'مدرستي')}</span></a>
      <nav class="nav">${items.map(([k, l, ic]) => `<a href="#/${base}/${k}" class="${k === active ? 'on' : ''}">${M.icon(ic)}<span>${l}</span></a>`).join('')}</nav>
      <div style="margin-top:18px;padding:10px;border-top:1px solid var(--bd);font-size:13px"><b>${esc(name)}</b><div class="muted">${esc(M.ROLES[r] || '')}</div>
        <button class="btn sec sm" id="logout" style="margin-top:8px">${M.icon('out')} تسجيل الخروج</button></div></aside>
      <div class="main"><div class="topbar"><button class="ibtn burger" id="burger" aria-label="القائمة">${M.icon('menu')}</button><h1>${esc(title)}</h1><span class="sp"></span>
        <a class="btn sec sm" href="#/">الموقع العام</a>
        <button class="ibtn nb" id="nbtn" aria-label="الإشعارات">${M.icon('bell')}<i class="hidden" id="ncount">0</i></button></div>
      <div class="content" id="content">${M.skeleton(4)}</div></div></div>`;
    $('#logout').onclick = async () => { await M.sb.auth.signOut(); await M.loadContext(); location.hash = '#/'; };
    $('#burger').onclick = () => $('#side').classList.toggle('open');
    $$('.nav a').forEach(a => a.addEventListener('click', () => $('#side').classList.remove('open')));
    M.initNotifications();
    return $('#content');
  };

  M.initNotifications = async function () {
    const btn = $('#nbtn'); if (!btn) return;
    let list = [];
    const refresh = async () => {
      const { data } = await M.sb.from('notifications').select('*').eq('user_id', M.state.user.id).order('created_at', { ascending: false }).limit(30);
      list = data || []; const n = list.filter(x => !x.read_at).length; const c = $('#ncount');
      if (c) { c.textContent = n > 9 ? '9+' : n; c.classList.toggle('hidden', !n); }
    };
    await refresh();
    if (M._nch) M.sb.removeChannel(M._nch);
    M._nch = M.sb.channel('notif-' + M.state.user.id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + M.state.user.id }, async pl => {
      await refresh(); M.toast(pl.new.title);
      if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') { try { new Notification(pl.new.title, { body: pl.new.body }); } catch (e) {} }
    }).subscribe();
    btn.onclick = () => {
      const old = $('.npanel'); if (old) return old.remove();
      const p = document.createElement('div'); p.className = 'npanel';
      p.innerHTML = `<div class="bar" style="padding:4px 8px;margin:0"><b>الإشعارات</b><span class="sp"></span><button class="btn sec sm" id="readall">تحديد الكل كمقروء</button></div>` +
        (list.length ? list.map(n => `<div class="nit ${n.read_at ? '' : 'un'}" data-nl="${esc(n.link || '')}" data-nid="${n.id}" style="cursor:pointer">${n.read_at ? '' : '<span class="dot"></span>'}<div><b>${esc(n.title)}</b><div class="muted" style="font-size:13px">${esc(n.body)}</div><div class="muted" style="font-size:11px">${esc(M.fmtDT(n.created_at))}</div></div></div>`).join('') : M.empty('🔔', 'لا توجد إشعارات'));
      document.body.appendChild(p);
      $$('.nit', p).forEach(el => el.onclick = async () => { await M.sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', el.dataset.nid); p.remove(); await refresh(); if (el.dataset.nl) location.hash = el.dataset.nl; });
      const ra = $('#readall', p); ra.onclick = async () => {
        const { error } = await M.sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', M.state.user.id).is('read_at', null);
        if (error) return M.toast(error.message, 'er'); await refresh(); p.remove(); M.toast('تم التحديد كمقروء');
      };
      setTimeout(() => document.addEventListener('click', function f(e) { if (!p.contains(e.target) && !btn.contains(e.target)) { p.remove(); document.removeEventListener('click', f); } }), 0);
    };
  };

  /* ---------- Dashboard ---------- */
  M.dashboardPage = async function (c, token) {
    const sid = M.sid(), r = M.role();
    const reqs = [
      M.sb.rpc('dashboard_stats', { p_school: sid }),
      M.sb.from('calendar_events').select('id,title,category,starts_at,ends_at,all_day').eq('school_id', sid).gte('starts_at', new Date().toISOString()).order('starts_at').limit(5),
      M.sb.from('announcements').select('id,title,category,audience,status,created_at').eq('school_id', sid).order('created_at', { ascending: false }).limit(5),
      M.isAdmin(r) ? M.sb.from('activity_logs').select('*').eq('school_id', sid).order('created_at', { ascending: false }).limit(6) : Promise.resolve({ data: [] })
    ];
    const [st, ev, an, lg] = await Promise.all(reqs);
    const rs = (await M.sb.rpc('request_stats', { p_school: sid })).data || {};
    const rsHtml = await M.requestStatsHtml();
    if (token !== M.routeToken) return;
    if (st.error) { c.innerHTML = M.errBox(st.error); return; }
    const s = st.data;
    const card = (cls, n, l) => `<div class="stat ${cls}"><b>${n}</b><small>${l}</small></div>`;
    c.innerHTML = `
      <div class="stats">${card('s1', s.students, 'إجمالي الطلاب المسجلين')}${card('s2', s.parents, 'إجمالي أولياء الأمور')}${card('s3', s.staff, 'عدد الموظفين')}
        ${card('s4', s.announcements, 'الإعلانات المنشورة')}${card('s5', rs.new ?? 0, 'الطلبات الجديدة')}${card('s6', s.upcoming_events, 'أحداث الـ 30 يومًا القادمة')}</div>
      ${rsHtml}
      <div class="card" style="margin-bottom:16px"><h3 style="margin-bottom:12px">إجراءات سريعة</h3><div class="qa">
        <a href="#/admin/news?new=1"><span class="ic">${M.icon('news')}</span>خبر جديد</a><a href="#/admin/announcements?new=1"><span class="ic">${M.icon('megaphone')}</span>إعلان أو قرار</a>
        <a href="#/admin/calendar?new=1"><span class="ic">${M.icon('cal')}</span>حدث في التقويم</a><a href="#/admin/students?new=1"><span class="ic">${M.icon('student')}</span>إضافة طالب</a>
        <a href="#/admin/parents?new=1"><span class="ic">${M.icon('parent')}</span>إضافة ولي أمر</a><a href="#/admin/classes?new=1"><span class="ic">${M.icon('class')}</span>إضافة فصل</a></div></div>
      <div class="cols"><div class="card"><h3 style="margin-bottom:10px">آخر الإعلانات والأخبار</h3>
        ${an.data?.length ? `<div class="tw"><table><tr><th>العنوان</th><th>النوع</th><th>الجمهور</th><th>الحالة</th></tr>${an.data.map(a => `<tr><td>${esc(a.title)}</td><td>${esc(M.ACAT[a.category])}</td><td>${esc(M.AUD[a.audience])}</td><td><span class="badge ${a.status === 'published' ? 'ok' : 'wa'}">${a.status === 'published' ? 'منشور' : 'مسودة'}</span></td></tr>`).join('')}</table></div>` : M.empty('📰', 'لا توجد إعلانات بعد', 'ابدأ بنشر أول خبر')}</div>
      <div><div class="card" style="margin-bottom:16px"><h3 style="margin-bottom:10px">الأحداث القادمة</h3>${ev.data?.length ? ev.data.map(e => { const d = new Date(e.starts_at); return `<div class="evrow"><div class="evdate"><b>${d.getDate()}</b><small>${d.toLocaleDateString('ar-EG', { month: 'short' })}</small></div><div><b>${esc(e.title)}</b><div class="muted" style="font-size:13px">${esc(M.ECAT[e.category])}</div></div></div>`; }).join('') : M.empty('🗓', 'لا توجد أحداث قادمة')}</div>
      ${M.isAdmin(r) ? `<div class="card"><h3 style="margin-bottom:10px">آخر النشاطات الإدارية</h3>${lg.data?.length ? lg.data.map(l => `<div style="padding:6px 0;border-bottom:1px solid #eff1f7;font-size:13px"><b>${esc(M.ACTIONS[l.action] || l.action)}</b> ${esc(M.ENT[l.entity] || l.entity)}: ${esc(l.details?.label || '')}<div class="muted" style="font-size:11px">${esc(M.fmtDT(l.created_at))}</div></div>`).join('') : M.empty('📝', 'لا توجد نشاطات')}</div>` : ''}</div></div>`;
  };

  /* ---------- Portal (parents and non-manager staff) ---------- */
  M.portalPage = async function (root, sub, token) {
    const r = M.role(), parent = r === 'parent';
    const items = [['home', 'الرئيسية', 'home'], ['calendar', 'التقويم', 'cal'], [parent ? 'children' : 'students', parent ? 'أبنائي' : 'الطلاب', 'student'], ['chats', 'المحادثات', 'chat'], ['notifs', 'الإشعارات', 'bell'], ...(parent ? [] : M.extraStaffItems())];
    const key = sub || 'home';
    const titles = { home: parent ? 'بوابة ولي الأمر' : 'بوابة الموظفين', calendar: 'التقويم المدرسي', children: 'أبنائي', students: 'الطلاب' };
    const c = M.shell(root, { base: 'portal', items, active: key, title: titles[key] || titles.home });
    const sid = M.sid();
    if (key === 'calendar') return M.calendarPage(c, { cats: null, canEdit: false, publicOnly: false });
    if (key === 'children' || key === 'students') {
      let q = M.sb.from('students').select('id,full_name,student_code,class_id,status').eq('school_id', sid).order('full_name');
      const [s, cl] = await Promise.all([q, M.sb.from('classes').select('id,name,grade').eq('school_id', sid)]);
      if (token !== M.routeToken) return;
      if (s.error) return c.innerHTML = M.errBox(s.error);
      const cm = Object.fromEntries((cl.data || []).map(x => [x.id, x.name]));
      c.innerHTML = s.data.length ? `<div class="tw"><table><tr><th>الاسم</th><th>الكود</th><th>الفصل</th></tr>${s.data.map(x => `<tr><td>${esc(x.full_name)}</td><td>${esc(x.student_code || '')}</td><td>${esc(cm[x.class_id] || '')}</td></tr>`).join('')}</table></div>` : M.empty('🎓', parent ? 'لا يوجد أبناء مرتبطون بحسابك' : 'لا يوجد طلاب', parent ? 'تواصل مع المدرسة لربط الحساب' : '');
      return;
    }
    const [a, e] = await Promise.all([
      M.sb.from('announcements').select('*').eq('school_id', sid).eq('status', 'published').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(40),
      M.sb.from('calendar_events').select('*').eq('school_id', sid).gte('starts_at', new Date(Date.now() - 864e5).toISOString()).order('starts_at').limit(8)
    ]);
    if (token !== M.routeToken) return;
    if (a.error) return c.innerHTML = M.errBox(a.error);
    const ann = a.data.filter(M.visibleNow);
    c.innerHTML = `<div class="cols"><div><div class="sec-h" style="margin-top:0"><h2>الإعلانات والأخبار</h2></div>${ann.length ? `<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${ann.map(x => `<article class="news">${x.image_url ? `<img src="${esc(x.image_url)}" alt="" loading="lazy">` : ''}<div class="b"><div class="muted" style="font-size:12px">${esc(M.fmtDate(x.publish_at || x.created_at))} • ${esc(M.ACAT[x.category])} • ${esc(M.AUD[x.audience])}</div><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p></div></article>`).join('')}</div>` : M.empty('📰', 'لا توجد إعلانات لك حاليًا')}</div>
      <div><div class="card"><h3 style="margin-bottom:10px">الأحداث القادمة</h3>${(e.data || []).length ? e.data.map(x => { const d = new Date(x.starts_at); return `<div class="evrow"><div class="evdate"><b>${d.getDate()}</b><small>${d.toLocaleDateString('ar-EG', { month: 'short' })}</small></div><div><b>${esc(x.title)}</b><div class="muted" style="font-size:13px">${esc(M.ECAT[x.category])}</div></div></div>`; }).join('') : M.empty('🗓', 'لا توجد أحداث قادمة')}</div></div></div>`;
  };
  M.ADMIN_NAV = ADMIN_NAV;
})();

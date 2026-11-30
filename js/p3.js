/* MADRASA OS phase 3: tasks, departments, reports, appointments, restricted case records, profile, search. */
(function () {
  const { esc, $, $$ } = M;
  const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
  const rpc = async (f, a) => { const { data, error } = await M.sb.rpc(f, a); if (error) throw new Error(error.message); if (data && data.error) throw new Error(data.error === 'forbidden' ? 'غير مصرح لك بهذا الإجراء' : data.error); return data; };
  const when = d => M.fmtDT(d);
  const TS = { new: ['جديدة', 'gr'], in_progress: ['قيد التنفيذ', ''], paused: ['متوقفة', 'wa'], done: ['مكتملة', 'ok'], cancelled: ['ملغاة', 'er'] };
  const PR = { low: 'منخفضة', normal: 'عادية', high: 'عالية', urgent: 'عاجلة' };
  const AS = { requested: ['مطلوب', 'wa'], confirmed: ['مؤكد', 'ok'], done: ['تم', 'gr'], cancelled: ['ملغي', 'er'] };
  const AK = { social: 'الأخصائي الاجتماعي', psych: 'الأخصائي النفسي', affairs: 'شؤون الطلبة', principal: 'مكتب المدير' };
  const CS = { open: 'مفتوحة', in_progress: 'قيد المتابعة', monitoring: 'مراقبة', closed: 'مغلقة' };
  const badge = (m, k) => `<span class="badge ${m[k][1]}">${m[k][0]}</span>`;
  const iso = d => d.toISOString().slice(0, 10);
  const safe = fn => async (...a) => { try { return await fn(...a); } catch (e) { M.toast(e.message, 'er'); } };

  M.sessionHooks = function () {
    const u = M.state.user; if (!u || M.role() === 'parent') return;
    const key = 'p3s:' + u.id + ':' + (u.last_sign_in_at || ''); if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1');
    M.sb.rpc('consume_my_invites').then(() => M.sb.rpc('log_login')).catch(() => {});
  };
  M.extraStaffItems = () => { const r = M.role(); return [['appts', 'المواعيد', 'cal'], ['tasks', 'المهام', 'log'], ...(['social_specialist', 'psychological_specialist'].includes(r) ? [['cases', 'السجلات المهنية', 'lock']] : []), ['search', 'بحث', 'news'], ['profile', 'حسابي', 'gear']]; };

  M.staffExtra = async function (root, key, token, q) {
    const items = [['home', 'الرئيسية', 'home'], ['calendar', 'التقويم', 'cal'], ['students', 'الطلاب', 'student'], ['chats', 'المحادثات', 'chat'], ['notifs', 'الإشعارات', 'bell'], ...M.extraStaffItems()];
    const titles = { cases: 'السجلات المهنية (مقيدة)', appts: 'المواعيد', tasks: 'مهامي', profile: 'حسابي', search: 'بحث' };
    const c = M.shell(root, { base: 'portal', items, active: key, title: titles[key] });
    if (key === 'cases') return M.casesPage(c, token);
    if (key === 'appts') return M.apptsPage(c, token);
    if (key === 'tasks') return M.tasksPage(c, token);
    if (key === 'search') return M.searchPage(c, q, 'portal');
    return M.profilePage(c);
  };
  M.parentExtra = async function (root, key, token, q) {
    const items = [['home', 'الرئيسية', 'home'], ['news', 'الأخبار والإعلانات', 'news'], ['calendar', 'التقويم والمواعيد', 'cal'], ['requests', 'طلباتي', 'mail'], ['chats', 'المحادثات', 'chat'], ['children', 'أبنائي', 'student'], ['notifs', 'الإشعارات', 'bell'], ['appts', 'مواعيدي', 'cal'], ['profile', 'حسابي', 'gear']];
    const c = M.shell(root, { base: 'portal', items, active: key, title: key === 'appts' ? 'مواعيدي' : 'حسابي' });
    if (key === 'appts') return M.parentApptsPage(c, token);
    return M.profilePage(c);
  };

  /* ---------- Tasks ---------- */
  M.tasksPage = async function (c, token) {
    const sid = M.sid(), canManage = M.isMgmt(M.role());
    let dir = []; if (canManage) dir = (await rpc('staff_directory', { p_school: sid })) || [];
    const draw = async () => {
      const t = await M.sb.from('tasks').select('*').eq('school_id', sid).order('created_at', { ascending: false }).limit(200); if (token !== M.routeToken) return;
      try { must(t); } catch (e) { c.innerHTML = M.errBox(e); return; }
      const fs = $('#tf', c)?.value || '';
      const nm = Object.fromEntries(dir.map(x => [x.user_id, x.name]));
      const rows = t.data.filter(x => !fs || x.status === fs);
      const late = x => x.due_at && !['done', 'cancelled'].includes(x.status) && new Date(x.due_at) < new Date();
      c.innerHTML = `<div class="bar"><h2>المهام الداخلية</h2><span class="sp"></span><select class="i" id="tf" style="width:150px"><option value="">كل الحالات</option>${Object.entries(TS).map(([k, v]) => M.opt(k, v[0], k === fs)).join('')}</select>${canManage ? '<button class="btn" id="tnew">+ مهمة جديدة</button>' : ''}</div>` +
        (rows.length ? `<div class="tw"><table><tr><th>المهمة</th><th>المسند إليه</th><th>الأولوية</th><th>الموعد</th><th>الحالة</th><th></th></tr>${rows.map(x => `<tr><td><b>${esc(x.title)}</b><div class="muted" style="font-size:12px">${esc(x.description).slice(0, 90)}</div>${x.reviewed_at ? '<span class="badge ok">تمت المراجعة</span>' : ''}</td>
          <td>${esc(x.assigned_user ? (nm[x.assigned_user] || 'موظف') : (M.ROLES[x.assigned_role] || 'قسم'))}</td><td>${esc(PR[x.priority])}</td><td>${x.due_at ? when(x.due_at) : '-'}${late(x) ? ' <span class="badge er">متأخرة</span>' : ''}</td>
          <td><select class="i" data-st="${x.id}" style="width:130px">${Object.entries(TS).map(([k, v]) => M.opt(k, v[0], k === x.status)).join('')}</select></td>
          <td>${canManage ? `${x.status === 'done' && !x.reviewed_at ? `<button class="btn sm" data-rv="${x.id}">مراجعة</button> ` : ''}<button class="btn sm dan" data-del="${x.id}">حذف</button>` : ''}</td></tr>`).join('')}</table></div>` : M.empty('✅', 'لا توجد مهام', canManage ? 'أنشئ مهمة وعيّنها لموظف أو قسم' : 'لا توجد مهام مسندة إليك'));
      $('#tf', c).onchange = draw;
      $$('[data-st]', c).forEach(s => s.onchange = async () => { const { error } = await M.sb.from('tasks').update({ status: s.value }).eq('id', s.dataset.st); if (error) M.toast(error.message, 'er'); else M.toast('تم التحديث'); draw(); });
      $$('[data-del]', c).forEach(b => b.onclick = async () => { if (!await M.confirm('حذف هذه المهمة نهائيًا؟')) return; const { error } = await M.sb.from('tasks').delete().eq('id', b.dataset.del); if (error) M.toast(error.message, 'er'); draw(); });
      $$('[data-rv]', c).forEach(b => b.onclick = () => M.modal('مراجعة الإنجاز', M.field('ملاحظة المراجعة', '<textarea class="i" name="note" maxlength="500"></textarea>'), { submit: 'اعتماد الإنجاز', onSubmit: async (fd, api) => { must(await M.sb.from('tasks').update({ reviewed_at: new Date().toISOString(), review_note: fd.get('note') }).eq('id', b.dataset.rv)); api.close(); draw(); } }));
      const nb = $('#tnew', c); if (nb) nb.onclick = () => M.modal('مهمة جديدة', `${M.field('العنوان *', '<input class="i" name="title" maxlength="150">')}${M.field('الوصف', '<textarea class="i" name="description" maxlength="2000"></textarea>')}
        ${M.field('إسناد إلى', `<select class="i" name="to"><optgroup label="موظف">${dir.filter(x => x.active).map(x => M.opt('u:' + x.user_id, x.name + ' (' + (M.ROLES[x.role] || '') + ')')).join('')}</optgroup><optgroup label="قسم">${['student_affairs', 'social_specialist', 'psychological_specialist', 'admin_staff', 'deputy_principal'].map(r => M.opt('r:' + r, M.ROLES[r])).join('')}</optgroup></select>`)}
        ${M.field('الأولوية', `<select class="i" name="priority">${Object.entries(PR).map(([k, v]) => M.opt(k, v, k === 'normal')).join('')}</select>`)}${M.field('الموعد النهائي', '<input class="i" type="datetime-local" name="due">')}`,
        { submit: 'إنشاء وإرسال إشعار', onSubmit: async (fd, api) => {
          const title = fd.get('title').trim(); if (title.length < 3) throw new Error('اكتب عنوانًا واضحًا'); const to = fd.get('to');
          must(await M.sb.from('tasks').insert({ school_id: sid, title, description: fd.get('description') || '', priority: fd.get('priority'), due_at: fd.get('due') ? new Date(fd.get('due')).toISOString() : null, assigned_user: to.startsWith('u:') ? to.slice(2) : null, assigned_role: to.startsWith('r:') ? to.slice(2) : null, created_by: M.state.user.id }));
          api.close(); M.toast('تم إنشاء المهمة'); draw(); } });
    };
    await draw();
  };

  /* ---------- Department follow-up ---------- */
  const DN = { student_affairs: 'شؤون الطلبة', principal: 'مكتب المدير', social: 'الأخصائي الاجتماعي', psych: 'الأخصائي النفسي' };
  M.deptPage = async function (c, token) {
    const sid = M.sid(); const to = new Date(), from = new Date(Date.now() - 30 * 864e5);
    const draw = async (f, t) => {
      const { data, error } = await M.sb.rpc('dept_overview', { p_school: sid, p_from: f, p_to: t }); if (token !== M.routeToken) return;
      if (error) { c.innerHTML = M.errBox(error); return; }
      c.innerHTML = `<div class="bar"><h2>متابعة الإدارات</h2><span class="sp"></span><input class="i" type="date" id="df" value="${f}" style="width:150px"><input class="i" type="date" id="dt" value="${t}" style="width:150px"><button class="btn sec" id="dgo">تطبيق</button></div>
      <div class="cards4" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:14px">${[['إعلانات منشورة', data.announcements_published], ['أحداث قادمة (30 يوم)', data.upcoming_events], ['مواعيد قادمة', data.upcoming_appointments], ['مهام متأخرة', data.tasks_overdue]].map(([l, v]) => `<div class="card"><div class="muted">${l}</div><b style="font-size:26px">${v}</b></div>`).join('')}</div>
      <div class="tw"><table><tr><th>القسم</th><th>طلبات</th><th>مكتملة</th><th>متأخرة</th><th>متوسط الرد (ساعة)</th><th>محادثات مفتوحة</th><th>تنتظر رد</th><th>مهام منجزة</th><th>مهام متأخرة</th><th>مؤشر</th></tr>${data.departments.map(d => `<tr><td><b>${DN[d.dept]}</b></td><td>${d.req_total}</td><td>${d.req_done}</td><td>${d.req_overdue}</td><td>${d.avg_h ?? '-'}</td><td>${d.chats_open}</td><td>${d.chats_waiting}</td><td>${d.tasks_done}</td><td>${d.tasks_late}</td><td>${d.needs_followup ? '<span class="badge wa">يحتاج متابعة</span>' : '<span class="badge ok">مستقر</span>'}</td></tr>`).join('')}</table></div>
      <p class="muted" style="margin-top:10px;font-size:13px">المؤشرات تعكس عبء العمل على مستوى القسم فقط (الحد: 3 طلبات أو مهام متأخرة، أو 5 محادثات تنتظر رد). ليست تقييمًا للأفراد، ولا تتضمن أي بيانات من السجلات المهنية.</p>`;
      $('#dgo', c).onclick = () => draw($('#df', c).value, $('#dt', c).value);
    };
    await draw(iso(from), iso(to));
  };

  /* ---------- Reports ---------- */
  const RL = { requests_by_status: 'الطلبات حسب الحالة', requests_by_type: 'الطلبات حسب النوع', chats_by_dept: 'المحادثات حسب القسم', chats_by_status: 'المحادثات حسب الحالة', admin_activity: 'النشاط الإداري (عدد العمليات)' };
  M.reportsPage = async function (c, token) {
    const sid = M.sid();
    const draw = async (f, t) => {
      const { data, error } = await M.sb.rpc('report_summary', { p_school: sid, p_from: f, p_to: t }); if (token !== M.routeToken) return;
      if (error) { c.innerHTML = M.errBox(error); return; }
      const sec = k => `<div class="card"><h3 style="margin-bottom:8px">${RL[k]}</h3>${Object.keys(data[k]).length ? Object.entries(data[k]).map(([a, n]) => `<div style="display:flex;justify-content:space-between;padding:3px 0"><span>${esc(a)}</span><b>${n}</b></div>`).join('') : '<span class="muted">لا بيانات في هذه الفترة</span>'}</div>`;
      c.innerHTML = `<div class="bar"><h2>مركز التقارير</h2><span class="sp"></span><input class="i" type="date" id="rf" value="${f}" style="width:150px"><input class="i" type="date" id="rt" value="${t}" style="width:150px"><button class="btn sec" id="rgo">تطبيق</button><button class="btn" id="rcsv">تصدير CSV</button></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:14px">${[['إعلانات منشورة', data.announcements], ['أحداث قادمة', data.upcoming_events], ['مهام مكتملة', data.tasks_done], ['مهام متأخرة', data.tasks_overdue], ['متوسط الرد (ساعة)', data.avg_response_hours ?? '-']].map(([l, v]) => `<div class="card"><div class="muted">${l}</div><b style="font-size:24px">${v}</b></div>`).join('')}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">${Object.keys(RL).map(sec).join('')}</div><p class="muted" style="margin-top:10px;font-size:13px">التقارير مجمعة فقط، ولا تتضمن أسماء طلاب أو سجلات مهنية.</p>`;
      $('#rgo', c).onclick = () => draw($('#rf', c).value, $('#rt', c).value);
      $('#rcsv', c).onclick = () => {
        const rows = [['القسم', 'البند', 'القيمة']]; for (const k of Object.keys(RL)) for (const [a, n] of Object.entries(data[k])) rows.push([RL[k], a, n]);
        for (const [l, k] of [['إعلانات منشورة', 'announcements'], ['أحداث قادمة', 'upcoming_events'], ['مهام مكتملة', 'tasks_done'], ['مهام متأخرة', 'tasks_overdue'], ['متوسط الرد بالساعة', 'avg_response_hours']]) rows.push(['ملخص', l, data[k] ?? '']);
        const csv = '\ufeff' + rows.map(r => r.map(x => '"' + String(x).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"').join(',')).join('\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `report_${f}_${t}.csv`; a.click(); M.toast('تم تصدير التقرير');
      };
    };
    await draw(iso(new Date(Date.now() - 30 * 864e5)), iso(new Date()));
  };

  /* ---------- Appointments ---------- */
  M.apptsPage = async function (c, token) {
    const sid = M.sid();
    const { data, error } = await M.sb.from('appointments').select('*').eq('school_id', sid).order('starts_at', { ascending: false }).limit(150); if (token !== M.routeToken) return;
    if (error) { c.innerHTML = M.errBox(error); return; }
    const pm = {}; const ids = [...new Set(data.map(x => x.parent_id).filter(Boolean))];
    if (ids.length) ((await M.sb.from('parents').select('id,full_name').in('id', ids)).data || []).forEach(p => pm[p.id] = p.full_name);
    const loc = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
    c.innerHTML = `<div class="bar"><h2>المواعيد والمقابلات</h2></div>` + (data.length ? `<div class="tw"><table><tr><th>الجهة</th><th>ولي الأمر</th><th>الموضوع</th><th>الموعد</th><th>الحالة</th><th></th></tr>${data.map(x => `<tr><td>${esc(AK[x.kind])}</td><td>${esc(pm[x.parent_id] || '')}</td><td>${esc(x.topic)}</td><td><input class="i" type="datetime-local" data-at="${x.id}" value="${loc(x.starts_at)}" style="width:210px"></td><td>${badge(AS, x.status)}</td>
      <td><select class="i" data-as="${x.id}" style="width:120px">${Object.entries(AS).map(([k, v]) => M.opt(k, v[0], k === x.status)).join('')}</select></td></tr>`).join('')}</table></div>` : M.empty('📅', 'لا توجد مواعيد', 'ستظهر هنا طلبات المواعيد الموجهة إليك'));
    $$('[data-as]', c).forEach(s => s.onchange = async () => { const at = $(`[data-at="${s.dataset.as}"]`, c).value; const { error } = await M.sb.from('appointments').update({ status: s.value, starts_at: new Date(at).toISOString() }).eq('id', s.dataset.as); if (error) M.toast(error.message, 'er'); else { M.toast('تم الحفظ وإشعار ولي الأمر'); M.apptsPage(c, M.routeToken); } });
    $$('[data-at]', c).forEach(s => s.onchange = async () => { const { error } = await M.sb.from('appointments').update({ starts_at: new Date(s.value).toISOString() }).eq('id', s.dataset.at); if (error) M.toast(error.message, 'er'); else M.toast('تم تعديل الموعد'); });
  };
  M.parentApptsPage = async function (c, token) {
    const sid = M.sid();
    const [a, me] = await Promise.all([M.sb.from('appointments').select('*').eq('school_id', sid).order('starts_at', { ascending: false }), M.sb.from('parents').select('id').eq('user_id', M.state.user.id).eq('school_id', sid).limit(1)]); if (token !== M.routeToken) return;
    if (a.error) { c.innerHTML = M.errBox(a.error); return; }
    c.innerHTML = `<div class="bar"><h2>مواعيدي</h2><span class="sp"></span><button class="btn" id="anew">+ طلب موعد</button></div>` + (a.data.length ? a.data.map(x => `<div class="card" style="margin-bottom:10px"><b>${esc(AK[x.kind])}</b> ${badge(AS, x.status)}<div class="muted">${when(x.starts_at)} ${x.topic ? '• ' + esc(x.topic) : ''}</div></div>`).join('') : M.empty('📅', 'لا توجد مواعيد', 'اطلب موعدًا مع الأخصائي أو شؤون الطلبة'));
    $('#anew', c).onclick = () => M.modal('طلب موعد', `${M.field('الجهة', `<select class="i" name="kind">${Object.entries(AK).map(([k, v]) => M.opt(k, v)).join('')}</select>`)}${M.field('الوقت المفضل', '<input class="i" type="datetime-local" name="at">')}${M.field('الموضوع (عام، بدون تفاصيل حساسة)', '<input class="i" name="topic" maxlength="100">')}`, { submit: 'إرسال الطلب', onSubmit: async (fd, api) => {
      if (!me.data?.length) throw new Error('حسابك غير مسجل كولي أمر'); if (!fd.get('at')) throw new Error('اختر وقتًا مناسبًا'); const at = new Date(fd.get('at')); if (at < new Date()) throw new Error('اختر وقتًا في المستقبل');
      must(await M.sb.from('appointments').insert({ school_id: sid, kind: fd.get('kind'), parent_id: me.data[0].id, starts_at: at.toISOString(), topic: fd.get('topic') || '', created_by: M.state.user.id })); api.close(); M.toast('تم إرسال طلب الموعد'); M.parentApptsPage(c, M.routeToken); } });
  };

  /* ---------- Restricted case records ---------- */
  M.casesPage = async function (c, token) {
    const sid = M.sid(), kind = M.role() === 'psychological_specialist' ? 'psych' : 'social';
    const [l, st, stu] = await Promise.all([rpc('case_list', { p_school: sid, p_kind: kind }), rpc('case_stats', { p_school: sid, p_kind: kind }), M.sb.from('students').select('id,full_name').eq('school_id', sid).order('full_name')]); if (token !== M.routeToken) return;
    c.innerHTML = `${l.policy_approved ? '' : '<div class="card" style="border-color:#f3d28b;background:#fffbeb;margin-bottom:12px"><b>قسم تجريبي</b><div>لم تعتمد المدرسة سياسة التعامل مع هذه البيانات بعد. لا تُدخل بيانات حقيقية. كل السجلات الحالية تُعلّم كتجريبية.</div></div>'}
      <div class="card" style="margin-bottom:12px"><b>سجلات مقيدة:</b> لا يراها المدير ولا أي موظف آخر ولا ولي الأمر، وكل قراءة أو تعديل يُسجَّل في سجل الوصول. إحصائيات غير تعريفية: الإجمالي ${st.total}${Object.keys(st.by_status).length ? ' • ' + Object.entries(st.by_status).map(([k, v]) => CS[k] + ': ' + v).join(' • ') : ''}</div>
      <div class="bar"><h2>السجلات المهنية</h2><span class="sp"></span><button class="btn" id="cnew">+ سجل جديد</button></div>` +
      (l.rows.length ? `<div class="tw"><table><tr><th>الطالب</th><th>الحالة</th><th>المتابعة القادمة</th><th></th><th></th></tr>${l.rows.map(x => `<tr><td>${esc(x.student)}${x.is_demo ? ' <span class="badge wa">تجريبي</span>' : ''}</td><td>${CS[x.status]}</td><td>${x.follow_up_at || '-'}</td><td><button class="btn sm" data-open="${x.id}">فتح</button></td><td><button class="btn sm dan" data-del="${x.id}">حذف</button></td></tr>`).join('')}</table></div>` : M.empty('🔒', 'لا توجد سجلات'));
    const form = (r = {}) => `${r.id ? '' : M.field('الطالب', `<select class="i" name="student">${(stu.data || []).map(s => M.opt(s.id, s.full_name)).join('')}</select>`)}
      ${M.field('مرجع الموافقة / الإجراء المعتمد *', `<input class="i" name="consent" maxlength="200" value="${esc(r.consent_ref || '')}">`)}${M.field('الملاحظات المهنية', `<textarea class="i" name="note" maxlength="8000" style="min-height:140px">${esc(r.note || '')}</textarea>`)}
      ${M.field('حالة المتابعة', `<select class="i" name="status">${Object.entries(CS).map(([k, v]) => M.opt(k, v, k === (r.status || 'open'))).join('')}</select>`)}${M.field('موعد المتابعة', `<input class="i" type="date" name="follow" value="${r.follow_up_at || ''}">`)}`;
    const save = (id) => async (fd, api) => { if (!fd.get('consent').trim() || fd.get('consent').trim().length < 3) throw new Error('مرجع الموافقة مطلوب'); await rpc('case_save', { p_school: sid, p_id: id || null, p_kind: kind, p_student: id ? null : fd.get('student'), p_consent: fd.get('consent').trim(), p_note: fd.get('note') || '', p_status: fd.get('status'), p_follow: fd.get('follow') || null }); api.close(); M.toast('تم الحفظ'); M.casesPage(c, M.routeToken); };
    $('#cnew', c).onclick = () => M.modal('سجل جديد', form(), { submit: 'حفظ', onSubmit: save(null) });
    $$('[data-open]', c).forEach(b => b.onclick = safe(async () => { const r = await rpc('case_get', { p_id: b.dataset.open }); M.modal('سجل الحالة', form(r), { submit: 'حفظ التعديل', onSubmit: save(r.id) }); }));
    $$('[data-del]', c).forEach(b => b.onclick = safe(async () => { if (!await M.confirm('حذف هذا السجل نهائيًا؟ لا يمكن التراجع.')) return; await rpc('case_delete', { p_id: b.dataset.del }); M.toast('تم الحذف'); M.casesPage(c, M.routeToken); }));
  };
  M.casePolicyPage = async function (c, token) {
    const sid = M.sid(); const s = (await M.sb.from('schools').select('case_policy_approved,case_retention_days').eq('id', sid).single()).data || {}; let log = []; try { log = await rpc('case_access_log_list', { p_school: sid }); } catch (e) { }
    if (token !== M.routeToken) return;
    c.innerHTML = `<div class="card" style="max-width:760px;margin-bottom:14px"><h3>سياسة السجلات الحساسة (اجتماعي ونفسي)</h3>
      <p class="muted">المدير لا يرى محتوى السجلات إطلاقًا. هنا يُحدَّد فقط هل اعتمدت المدرسة سياسة رسمية ومدة الاحتفاظ. قبل الاعتماد يعمل القسم في الوضع التجريبي.</p>
      <label class="f"><input type="checkbox" id="pa" ${s.case_policy_approved ? 'checked' : ''}> المدرسة اعتمدت سياسة التعامل مع هذه البيانات وأخذت الموافقات اللازمة</label>
      ${M.field('مدة الاحتفاظ (يوم)', `<input class="i" type="number" min="30" max="3650" id="pd" value="${s.case_retention_days || 365}" style="max-width:160px">`)}
      <div style="margin-top:10px;display:flex;gap:8px"><button class="btn" id="psave">حفظ</button><button class="btn sec" id="ppurge">حذف السجلات المنتهية مدة احتفاظها</button></div></div>
      <div class="bar"><h2>سجل الوصول (بدون محتوى)</h2></div>${log.length ? `<div class="tw"><table><tr><th>النوع</th><th>العملية</th><th>الوقت</th></tr>${log.map(x => `<tr><td>${x.kind === 'psych' ? 'نفسي' : 'اجتماعي'}</td><td>${esc(x.action)}</td><td>${when(x.created_at)}</td></tr>`).join('')}</table></div>` : M.empty('🔒', 'لا عمليات وصول مسجلة')}`;
    $('#psave', c).onclick = safe(async () => { if (!await M.confirm('تغيير سياسة السجلات الحساسة؟ سيُسجَّل هذا في سجل النشاطات.')) return; await rpc('set_case_policy', { p_school: sid, p_approved: $('#pa', c).checked, p_days: +$('#pd', c).value }); M.toast('تم الحفظ'); });
    $('#ppurge', c).onclick = safe(async () => { if (!await M.confirm('حذف نهائي لكل السجلات المنتهية مدة احتفاظها؟')) return; const r = await rpc('case_purge_expired', { p_school: sid }); M.toast('تم حذف ' + r.deleted + ' سجل'); });
  };

  /* ---------- Profile / settings ---------- */
  M.profilePage = async function (c) {
    const u = M.state.user, p = M.state.profile || {};
    c.innerHTML = `<div class="card" style="max-width:560px;margin-bottom:14px"><h3>الملف الشخصي</h3><p class="muted">${esc(u.email)} • ${esc(M.ROLES[M.role()] || '')}</p><form id="pf" novalidate>${M.field('الاسم الكامل', `<input class="i" name="full_name" maxlength="120" value="${esc(p.full_name || '')}">`)}${M.field('الهاتف', `<input class="i" name="phone" dir="ltr" value="${esc(p.phone || '')}">`)}<div class="err" id="pe"></div><button class="btn" style="margin-top:10px">حفظ</button></form></div>
      <div class="card" style="max-width:560px"><h3>تغيير كلمة المرور</h3><form id="pw" novalidate>${M.field('كلمة المرور الجديدة (8 أحرف على الأقل)', '<input class="i" type="password" name="a" autocomplete="new-password">')}${M.field('تأكيد كلمة المرور', '<input class="i" type="password" name="b" autocomplete="new-password">')}<div class="err" id="we"></div><button class="btn" style="margin-top:10px">تغيير</button></form></div>`;
    $('#pf', c).onsubmit = async e => { e.preventDefault(); const f = e.target; const { error } = await M.sb.from('profiles').update({ full_name: f.full_name.value.trim(), phone: f.phone.value.trim() || null }).eq('id', u.id); if (error) $('#pe', c).textContent = error.message.includes('check') ? 'رقم الهاتف غير صالح' : error.message; else { $('#pe', c).textContent = ''; M.toast('تم حفظ الملف الشخصي'); if (M.state.profile) { M.state.profile.full_name = f.full_name.value.trim(); } } };
    $('#pw', c).onsubmit = async e => { e.preventDefault(); const f = e.target, er = $('#we', c); er.textContent = ''; if (f.a.value.length < 8) return er.textContent = 'كلمة المرور أقل من 8 أحرف'; if (f.a.value !== f.b.value) return er.textContent = 'كلمتا المرور غير متطابقتين'; const { error } = await M.sb.auth.updateUser({ password: f.a.value }); if (error) er.textContent = error.message; else { f.reset(); M.toast('تم تغيير كلمة المرور'); } };
    if (M.isAdmin(M.role())) {
      M.sb.auth.mfa.listFactors().then(({ data }) => {
        const ok = (data?.totp || []).some(x => x.status === 'verified');
        const el = document.createElement('div'); el.className = 'card'; el.style.maxWidth = '560px'; el.style.marginTop = '14px';
        el.innerHTML = `<h3>التحقق بخطوتين</h3><p class="muted">${ok ? 'مفعّل: حسابك محمي بتطبيق المصادقة.' : 'غير مفعّل بعد. سيُطلب منك تفعيله عند الدخول.'}</p>`;
        c.appendChild(el);
      }).catch(() => {});
    }
  };

  /* ---------- Unified search (respects RLS) ---------- */
  M.searchPage = async function (c, q, base) {
    const term = q?.get('q') || '';
    c.innerHTML = `<form id="sf" class="bar"><input class="i" name="q" placeholder="ابحث برقم التذكرة أو اسم طالب أو عنوان خبر..." value="${esc(term)}" style="flex:1"><button class="btn">بحث</button></form><div id="sr"></div>`;
    $('#sf', c).onsubmit = e => { e.preventDefault(); location.hash = `#/${base}/search?q=` + encodeURIComponent(e.target.q.value); };
    if (term.trim().length < 2) { $('#sr', c).innerHTML = M.empty('🔎', 'اكتب كلمتين على الأقل', 'النتائج تعرض فقط ما يسمح لك بالاطلاع عليه'); return; }
    try {
      const r = await rpc('global_search', { p_q: term }); const total = r.requests.length + r.announcements.length + r.events.length + r.students.length;
      const sec = (t, a, f) => a.length ? `<div class="card" style="margin-bottom:10px"><h3 style="margin-bottom:6px">${t}</h3>${a.map(f).join('')}</div>` : '';
      const rb = base === 'admin' ? '#/admin/desk?q=' : '#/portal/requests?t=';
      $('#sr', c).innerHTML = total ? sec('الطلبات', r.requests, x => `<a class="evrow" href="${rb}${esc(x.ticket)}"><b>${esc(x.ticket)}</b> • ${esc(x.title)}</a>`) + sec('الطلاب', r.students, x => `<div class="evrow">${esc(x.name)}</div>`) + sec('الأخبار والإعلانات', r.announcements, x => `<div class="evrow">${esc(x.title)}</div>`) + sec('الأحداث', r.events, x => `<div class="evrow">${esc(x.title)}</div>`) : M.empty('🔎', 'لا نتائج مطابقة', 'جرّب كلمة أخرى');
    } catch (e) { $('#sr', c).innerHTML = M.errBox(e); }
  };

  /* ---------- Accessibility helpers ---------- */
  let n = 0;
  const fixA11y = () => {
    document.querySelectorAll('label.f:not([data-a])').forEach(l => {
      l.dataset.a = 1; let el = l.nextElementSibling; while (el && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.nextElementSibling && el.tagName !== 'LABEL') el = el.nextElementSibling;
      if (el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) { if (!el.id) el.id = 'a11y' + (++n); l.htmlFor = el.id; }
    });
    document.querySelectorAll('input.i:not([id]):not([aria-label]),select.i:not([aria-label]),textarea.i:not([aria-label])').forEach(el => { const ph = el.getAttribute('placeholder') || el.getAttribute('name'); if (ph && !document.querySelector(`label[for="${el.id}"]`)) el.setAttribute('aria-label', ph); });
    document.querySelectorAll('button:not([aria-label])').forEach(b => { if (!b.innerText.trim() && b.title) b.setAttribute('aria-label', b.title); });
    document.querySelectorAll('.main:not([role])').forEach(m => m.setAttribute('role', 'main'));
    document.querySelectorAll('.toast:not([role]),#toasts:not([role])').forEach(t => { t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); });
    document.querySelectorAll('.md:not([aria-labelledby])').forEach(m => { const h = m.querySelector('h2'); if (h) { h.id = h.id || 'mt' + (++n); m.setAttribute('aria-labelledby', h.id); } });
  };
  new MutationObserver(() => { clearTimeout(fixA11y.t); fixA11y.t = setTimeout(fixA11y, 50); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelector('.ov [data-close]')?.click(); });
})();

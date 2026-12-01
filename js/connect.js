'use strict';
/* Phase 2 - Parent Connect: parent portal, student affairs desk, chats, link codes, attachments, notifications. */
(function () {
  const { esc, $, $$ } = M;
  const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
  const RT = { documents_inquiry: 'الاستفسار عن الأوراق المطلوبة', document_request: 'طلب إفادة أو مستند', file_status: 'حالة ملف الطالب', tablet: 'الاستفسار عن التابلت', absence: 'الاستفسار عن الغياب', complaint: 'شكوى أو طلب مراجعة', meeting: 'طلب مقابلة الإدارة', general: 'استفسار عام' };
  const RS = { new: 'جديد', under_review: 'قيد المراجعة', needs_info: 'يحتاج معلومات إضافية', answered: 'تم الرد', completed: 'مكتمل', closed: 'مغلق' };
  const RSB = { new: 'er', under_review: 'wa', needs_info: 'wa', answered: 'ok', completed: 'ok', closed: 'gr' };
  const DEPT = { student_affairs: 'شؤون الطلبة', principal: 'المدير أو المفوض', social: 'الأخصائية الاجتماعية', psychological: 'الأخصائية النفسية' };
  const CS = { open: 'مفتوحة', waiting_staff: 'تنتظر رد المدرسة', waiting_parent: 'تنتظر رد ولي الأمر', closed: 'مغلقة' };
  const CSB = { open: 'ok', waiting_staff: 'er', waiting_parent: 'wa', closed: 'gr' };
  const sbadge = s => `<span class="badge ${RSB[s]}">${RS[s]}</span>`;
  const cbadge = s => `<span class="badge ${CSB[s]}">${CS[s]}</span>`;
  const q = () => new URLSearchParams((location.hash.split('?')[1]) || '');
  const OKMIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
  const BLOCKED = /\.(exe|bat|cmd|com|msi|sh|js|jar|vbs|ps1|scr|dll|apk|html?|svg)$/i;
  const msgBox = (c, t, txt) => { c.insertAdjacentHTML('afterbegin', `<div class="card" style="margin-bottom:10px">${esc(txt)}</div>`); };

  /* ---------- attachments ---------- */
  const fileField = () => `<label class="f">مرفق (اختياري: PDF أو صورة أو Word، حتى 5 ميجا)</label><input class="i" type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx">`;
  const uploadFile = async (file, kind, ctxId) => {
    if (!file || !file.size) return null;
    if (BLOCKED.test(file.name) || !OKMIME.includes(file.type)) throw new Error('نوع الملف غير مسموح. المسموح: PDF أو صورة أو Word');
    if (file.size > 5 * 1024 * 1024) throw new Error('حجم الملف أكبر من 5 ميجا');
    const safe = file.name.replace(/[^\w.\-\u0600-\u06FF]+/g, '_').slice(-80);
    const path = `${M.sid()}/${kind === 'req' ? 'req' : 'chat'}/${ctxId}/${crypto.randomUUID()}-${safe.replace(/[\u0600-\u06FF]/g, '_')}`;
    must(await M.sb.storage.from('private-files').upload(path, file, { contentType: file.type, upsert: false }));
    const row = { school_id: M.sid(), storage_path: path, file_name: file.name.slice(0, 200), mime_type: file.type, size_bytes: file.size, uploaded_by: M.state.user.id };
    row[kind === 'req' ? 'request_id' : 'conversation_id'] = ctxId;
    must(await M.sb.from('attachments').insert(row));
    return path;
  };
  const attList = async (kind, ctxId) => {
    const { data } = await M.sb.from('attachments').select('id,file_name,size_bytes,created_at').eq(kind === 'req' ? 'request_id' : 'conversation_id', ctxId).order('created_at');
    return (data || []).length ? `<div style="margin-top:8px">${data.map(a => `<a href="#" class="btn sec sm" data-att="${a.id}" style="margin:2px">📎 ${esc(a.file_name)}</a>`).join('')}</div>` : '';
  };
  const wireAtt = root => $$('[data-att]', root).forEach(a => a.onclick = async e => {
    e.preventDefault();
    const { data: row } = await M.sb.from('attachments').select('storage_path').eq('id', a.dataset.att).single();
    const { data, error } = await M.sb.storage.from('private-files').createSignedUrl(row.storage_path, 90);
    if (error) return M.toast('لا تملك صلاحية فتح هذا الملف', 'er'); window.open(data.signedUrl, '_blank', 'noopener');
  });

  /* ---------- people maps ---------- */
  const staffMap = async () => {
    const sid = M.sid(); const { data: ms } = await M.sb.from('school_members').select('user_id,role').eq('school_id', sid).neq('role', 'parent');
    const ids = (ms || []).map(x => x.user_id); const { data: pr } = ids.length ? await M.sb.from('profiles').select('id,full_name').in('id', ids) : { data: [] };
    const nm = Object.fromEntries((pr || []).map(p => [p.id, p.full_name])); return (ms || []).map(x => ({ id: x.user_id, role: x.role, name: nm[x.user_id] || M.ROLES[x.role] }));
  };

  /* ---------- request + chat shared thread renderers ---------- */
  const when = t => esc(M.fmtDT(t));
  const bubble = (mine, who, body, t) => `<div class="bub ${mine ? 'me' : ''}"><div class="who">${esc(who)} • ${when(t)}</div><div>${esc(body).replace(/\n/g, '<br>')}</div></div>`;

  /* ====================== PARENT PORTAL ====================== */
  M.parentPortal = async function (root, sub, token) {
    const key = sub || 'home';
    const items = [['home', 'الرئيسية', 'home'], ['news', 'الأخبار والإعلانات', 'news'], ['calendar', 'التقويم والمواعيد', 'cal'], ['requests', 'طلباتي', 'mail'], ['chats', 'المحادثات', 'chat'], ['children', 'أبنائي', 'student'], ['notifs', 'الإشعارات', 'bell'], ['appts', 'مواعيدي', 'cal'], ['profile', 'حسابي', 'gear']];
    const titles = { home: 'بوابة ولي الأمر', news: 'الأخبار والإعلانات', calendar: 'التقويم والمواعيد', requests: 'طلباتي', chats: 'المحادثات', children: 'أبنائي', notifs: 'الإشعارات' };
    const c = M.shell(root, { base: 'portal', items, active: key, title: titles[key] || titles.home });
    const sid = M.sid();
    const { data: kids } = await M.sb.from('students').select('id,full_name,class_id,student_code').eq('school_id', sid).order('full_name');
    const { data: classes } = await M.sb.from('classes').select('id,name').eq('school_id', sid);
    if (token !== M.routeToken) return;
    const cm = Object.fromEntries((classes || []).map(x => [x.id, x.name]));
    const children = kids || [];
    M.state.child = children.find(x => x.id === M.state.child)?.id || children[0]?.id || null;
    const child = children.find(x => x.id === M.state.child);
    const sw = children.length > 1 ? `<div class="bar" style="margin-bottom:12px"><b>الابن/الابنة:</b><select class="i" id="kidsw" style="max-width:260px">${children.map(k => M.opt(k.id, k.full_name, k.id === M.state.child)).join('')}</select></div>` : '';
    const rerender = () => M.parentPortal(root, sub, ++M.routeToken);
    const bindSw = () => { const s = $('#kidsw', c); if (s) s.onchange = () => { M.state.child = s.value; rerender(); }; };
    try {
      if (key === 'calendar') return await M.calendarPage(c, { cats: null, canEdit: false, publicOnly: false });
      if (key === 'children') return await parentChildren(c, children, cm, rerender);
      if (key === 'requests') return await parentRequests(c, children, token);
      if (key === 'chats') return await parentChats(c, children, token);
      if (key === 'notifs') return await notifPage(c);
      if (key === 'news') return await parentNews(c, sw, bindSw, child);
      return await parentHome(c, sw, bindSw, child, cm);
    } catch (e) { c.innerHTML = M.errBox(e); }
  };

  const annCard = x => `<article class="news"><div class="b"><div class="muted" style="font-size:12px">${esc(M.fmtDate(x.publish_at || x.created_at))} • ${esc(M.ACAT[x.category])} • ${esc(M.AUD[x.audience])}</div><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p></div></article>`;
  const loadAnn = async (n) => { const { data } = await M.sb.from('announcements').select('*').eq('school_id', M.sid()).eq('status', 'published').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(n); return (data || []).filter(M.visibleNow); };

  async function parentHome(c, sw, bindSw, child, cm) {
    const sid = M.sid(), now = new Date().toISOString();
    const [ann, ev, rq, cv, nt] = await Promise.all([loadAnn(4),
      M.sb.from('calendar_events').select('*').eq('school_id', sid).in('category', ['exam', 'assessment', 'trip', 'meeting']).gte('starts_at', now).order('starts_at').limit(6),
      M.sb.from('requests').select('id,ticket_no,subject,status,updated_at').order('updated_at', { ascending: false }).limit(4),
      M.sb.from('conversations').select('id,subject,status,department,last_message_at').order('last_message_at', { ascending: false }).limit(4),
      M.sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', M.state.user.id).is('read_at', null)]);
    const rqs = rq.data || [], cvs = cv.data || [];
    const openR = rqs.filter(x => !['completed', 'closed'].includes(x.status)).length, openC = cvs.filter(x => x.status !== 'closed').length;
    let seatCard = '';
    if (child) {
      const { data: seats } = await M.sb.from('exam_seats').select('term,seat_number,room').eq('school_id', sid).eq('student_id', child.id).order('updated_at', { ascending: false }).limit(1);
      const s = (seats || [])[0];
      if (s) seatCard = `<div class="card" style="margin-bottom:14px;border-inline-start:4px solid var(--ok,#16a34a)"><h3 style="margin-bottom:6px">رقم الجلوس</h3><b style="font-size:22px">${esc(s.seat_number)}</b>${s.room ? ` <span class="muted">• ${esc(s.room)}</span>` : ''}<div class="muted" style="font-size:13px;margin-top:4px">${esc(s.term)}</div></div>`;
    }
    c.innerHTML = `${sw}${child ? `<div class="card" style="margin-bottom:14px"><b>${esc(child.full_name)}</b> <span class="muted">• ${esc(cm[child.class_id] || 'بدون فصل')}</span></div>` : `<div class="card" style="margin-bottom:14px">${M.empty('🔗', 'لم يتم ربط أي ابن بحسابك بعد', 'استخدم رمز الربط الذي سلمته لك المدرسة من صفحة "أبنائي"')}<a class="btn" href="#/portal/children">ربط ابن/ابنة</a></div>`}${seatCard}
      <div class="stats"><div class="stat s1"><b>${openR}</b><small>طلبات مفتوحة</small></div><div class="stat s2"><b>${openC}</b><small>محادثات مفتوحة</small></div><div class="stat s3"><b>${nt.count || 0}</b><small>إشعارات غير مقروءة</small></div></div>
      <div class="card" style="margin-bottom:16px"><div class="qa"><a href="#/portal/requests?new=1"><span class="ic">${M.icon('mail')}</span>طلب جديد</a><a href="#/portal/chats?new=1"><span class="ic">${M.icon('chat')}</span>محادثة جديدة</a><a href="#/portal/calendar"><span class="ic">${M.icon('cal')}</span>التقويم</a><a href="#/portal/children"><span class="ic">${M.icon('student')}</span>أبنائي</a></div></div>
      <div class="cols"><div><div class="sec-h" style="margin-top:0"><h2>آخر الأخبار والإعلانات</h2></div>${ann.length ? `<div class="cards" style="grid-template-columns:1fr">${ann.map(annCard).join('')}</div><a class="btn sec sm" href="#/portal/news">كل الأخبار</a>` : M.empty('📰', 'لا توجد إعلانات حاليًا')}
        <div class="sec-h"><h2>آخر طلباتي</h2></div>${rqs.length ? rqs.map(x => `<a class="evrow" href="#/portal/requests?t=${esc(x.ticket_no)}"><div><b>${esc(x.ticket_no)} • ${esc(x.subject)}</b><div class="muted" style="font-size:13px">${sbadge(x.status)} ${when(x.updated_at)}</div></div></a>`).join('') : M.empty('📨', 'لا توجد طلبات بعد')}</div>
      <div><div class="card"><h3 style="margin-bottom:10px">مواعيد قادمة (امتحانات، تقييمات، رحلات، اجتماعات)</h3>${(ev.data || []).length ? ev.data.map(x => { const d = new Date(x.starts_at); return `<div class="evrow"><div class="evdate"><b>${d.getDate()}</b><small>${d.toLocaleDateString('ar-EG', { month: 'short' })}</small></div><div><b>${esc(x.title)}</b><div class="muted" style="font-size:13px">${esc(M.ECAT[x.category])}</div></div></div>`; }).join('') : M.empty('🗓', 'لا توجد مواعيد قادمة')}</div>
      <div class="card" style="margin-top:14px"><h3 style="margin-bottom:10px">آخر المحادثات</h3>${cvs.length ? cvs.map(x => `<a class="evrow" href="#/portal/chats?c=${x.id}"><div><b>${esc(x.subject)}</b><div class="muted" style="font-size:13px">${esc(DEPT[x.department])} • ${cbadge(x.status)}</div></div></a>`).join('') : M.empty('💬', 'لا توجد محادثات')}</div></div></div>`;
    bindSw();
  }

  async function parentNews(c, sw, bindSw, child) {
    const ann = await loadAnn(60);
    c.innerHTML = sw + (ann.length ? `<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">${ann.map(annCard).join('')}</div>` : M.empty('📰', 'لا توجد إعلانات لك حاليًا'));
    bindSw();
  }

  async function parentChildren(c, children, cm, rerender) {
    c.innerHTML = `<div class="card" style="margin-bottom:16px"><h3 style="margin-bottom:8px">ربط ابن/ابنة برمز المدرسة</h3><p class="muted" style="margin:0 0 10px">اكتب رمز الربط (8 أحرف) الذي سلمته لك إدارة المدرسة. لا يمكن الربط بالاسم أو الفصل.</p>
      <form id="lcf" class="bar"><input class="i" name="code" maxlength="8" placeholder="مثال: AB7K9XQ2" dir="ltr" style="max-width:240px;text-transform:uppercase" autocomplete="off"><button class="btn" type="submit">ربط</button></form><div class="err" id="lce"></div></div>
      ${children.length ? `<div class="tw"><table><tr><th>الاسم</th><th>الكود</th><th>الفصل</th></tr>${children.map(x => `<tr><td>${esc(x.full_name)}</td><td>${esc(x.student_code || '')}</td><td>${esc(cm[x.class_id] || '')}</td></tr>`).join('')}</table></div>` : M.empty('🎓', 'لا يوجد أبناء مرتبطون بحسابك')}`;
    $('#lcf', c).onsubmit = async e => {
      e.preventDefault(); const err = $('#lce', c); err.textContent = '';
      const code = e.target.code.value.trim(); if (code.length !== 8) return err.textContent = 'الرمز مكون من 8 أحرف';
      const { data, error } = await M.sb.rpc('redeem_link_code', { p_code: code });
      if (error) return err.textContent = 'تعذر الربط، حاول لاحقًا';
      if (data?.error) return err.textContent = data.error === 'too_many_attempts' ? 'محاولات كثيرة خاطئة. حاول بعد 15 دقيقة.' : data.error === 'not_a_parent_account' ? 'هذا الحساب غير مسجل كولي أمر في المدرسة' : 'الرمز غير صحيح أو منتهي أو مستخدم';
      M.toast('تم ربط ' + data.student_name); rerender();
    };
  }

  async function parentRequests(c, children, token) {
    const p = q(); const t = p.get('t');
    const { data: list, error } = await M.sb.from('requests').select('*').order('updated_at', { ascending: false }).limit(100);
    if (error) return c.innerHTML = M.errBox(error);
    const kid = id => children.find(k => k.id === id)?.full_name || '';
    if (t) { const r = (list || []).find(x => x.ticket_no === t); if (r) return requestDetail(c, r, { parent: true, kid: kid(r.student_id) }); }
    c.innerHTML = `<div class="bar"><span class="sp"></span><button class="btn" id="newreq">+ طلب جديد</button></div>${(list || []).length ? `<div class="tw"><table><tr><th>رقم المتابعة</th><th>النوع</th><th>الموضوع</th><th>الحالة</th><th>آخر تحديث</th></tr>${list.map(x => `<tr style="cursor:pointer" data-t="${esc(x.ticket_no)}"><td><b>${esc(x.ticket_no)}</b></td><td>${esc(RT[x.type])}</td><td>${esc(x.subject)}</td><td>${sbadge(x.status)}</td><td>${when(x.updated_at)}</td></tr>`).join('')}</table></div>` : M.empty('📨', 'لم تقدم أي طلبات بعد', 'اضغط "طلب جديد" لإرسال استفسار لشؤون الطلبة')}`;
    $$('[data-t]', c).forEach(r => r.onclick = () => { location.hash = '#/portal/requests?t=' + r.dataset.t; });
    const open = () => {
      const { data: pid } = { data: null };
      M.modal('طلب جديد لشؤون الطلبة', `${M.field('نوع الطلب', `<select class="i" name="type">${Object.entries(RT).map(([k, v]) => M.opt(k, v)).join('')}</select>`)}
        ${children.length ? M.field('الطالب', `<select class="i" name="student">${children.map(k => M.opt(k.id, k.full_name, k.id === M.state.child)).join('')}</select>`) : ''}
        ${M.field('الموضوع', '<input class="i" name="subject" maxlength="150">')}${M.field('التفاصيل', '<textarea class="i" name="body" maxlength="4000"></textarea>')}${fileField()}`, {
        submit: 'إرسال الطلب', onSubmit: async (fd, api) => {
          const subject = fd.get('subject').trim(); if (subject.length < 3) throw new Error('اكتب موضوعًا واضحًا');
          const { data: me } = await M.sb.from('parents').select('id').eq('user_id', M.state.user.id).eq('school_id', M.sid()).limit(1);
          if (!me?.length) throw new Error('حسابك غير مسجل كولي أمر');
          const file = fd.get('file'); if (file && file.size) { if (BLOCKED.test(file.name) || !OKMIME.includes(file.type)) throw new Error('نوع الملف غير مسموح'); if (file.size > 5242880) throw new Error('حجم الملف أكبر من 5 ميجا'); }
          const row = must(await M.sb.from('requests').insert({ school_id: M.sid(), parent_id: me[0].id, student_id: fd.get('student') || null, type: fd.get('type'), subject, body: fd.get('body').trim() }).select('id,ticket_no').single());
          if (file && file.size) { try { await uploadFile(file, 'req', row.id); } catch (e) { M.toast('تم إرسال الطلب لكن فشل رفع المرفق: ' + e.message, 'er'); } }
          api.close(); M.toast('تم إرسال الطلب. رقم المتابعة ' + row.ticket_no); location.hash = '#/portal/requests?t=' + row.ticket_no;
        }
      });
    };
    $('#newreq', c).onclick = open; if (p.get('new')) open();
  }

  async function requestDetail(c, r, o) {
    const [rp, att, staff, par, stu] = await Promise.all([M.sb.from('request_replies').select('*').eq('request_id', r.id).order('created_at'), attList('req', r.id), o.parent ? Promise.resolve([]) : staffMap(),
      o.parent ? Promise.resolve({ data: null }) : M.sb.from('parents').select('full_name,phone').eq('id', r.parent_id).maybeSingle(), r.student_id && !o.parent ? M.sb.from('students').select('full_name').eq('id', r.student_id).maybeSingle() : Promise.resolve({ data: null })]);
    const names = Object.fromEntries((staff || []).map(s => [s.id, s.name])); const ro = r.status === 'closed';
    const bubbles = (rp.data || []).map(x => bubble(x.author_id === M.state.user.id, x.author_id === M.state.user.id ? 'أنا' : (o.parent ? 'المدرسة' : (names[x.author_id] || 'ولي الأمر')), x.body, x.created_at)).join('');
    c.innerHTML = `<a class="btn sec sm" href="#/${o.parent ? 'portal/requests' : 'admin/desk'}">← رجوع</a>
      <div class="card" style="margin-top:12px"><div class="bar" style="margin:0"><h3 style="margin:0">${esc(r.ticket_no)} • ${esc(r.subject)}</h3><span class="sp"></span>${sbadge(r.status)}</div>
        <div class="muted" style="font-size:13px;margin:6px 0">${esc(RT[r.type])} • قُدم ${when(r.created_at)} • آخر تحديث ${when(r.updated_at)}${r.assigned_to ? ' • المسؤول: ' + esc(names[r.assigned_to] || 'موظف') : o.parent ? '' : ' • غير مسند'}${!o.parent ? ' • ولي الأمر: ' + esc(par.data?.full_name || '') + (stu.data ? ' • الطالب: ' + esc(stu.data.full_name) : '') : (o.kid ? ' • الطالب: ' + esc(o.kid) : '')}</div>
        <p>${esc(r.body).replace(/\n/g, '<br>')}</p>${att}</div>
      ${!o.parent ? `<div class="card" style="margin-top:12px"><div class="bar" style="margin:0"><label>الحالة</label><select class="i" id="stsel" style="max-width:220px">${Object.entries(RS).map(([k, v]) => M.opt(k, v, k === r.status)).join('')}</select>
        <label>المسؤول</label><select class="i" id="assel" style="max-width:220px">${M.opt('', 'غير مسند', !r.assigned_to)}${(staff || []).filter(s => ['student_affairs', 'school_admin', 'super_admin'].includes(s.role)).map(s => M.opt(s.id, s.name, s.id === r.assigned_to)).join('')}</select><button class="btn sm" id="savest">حفظ</button></div></div>` : ''}
      <div class="card" style="margin-top:12px"><h3 style="margin-bottom:10px">الردود</h3><div class="thread">${bubbles || '<div class="muted">لا توجد ردود بعد</div>'}</div>
        ${ro ? '<p class="muted">هذا الطلب مغلق.</p>' : `<form id="repf" style="margin-top:12px"><textarea class="i" name="body" maxlength="4000" placeholder="اكتب ردك..."></textarea>${fileField()}<div class="err" id="rerr"></div><button class="btn" style="margin-top:8px" type="submit">إرسال الرد</button></form>`}</div>`;
    wireAtt(c);
    const back = () => requestDetail(c, r, o);
    const refetch = async () => { const { data } = await M.sb.from('requests').select('*').eq('id', r.id).single(); Object.assign(r, data); return back(); };
    if (!o.parent) $('#savest', c).onclick = async () => {
      const { error } = await M.sb.from('requests').update({ status: $('#stsel', c).value, assigned_to: $('#assel', c).value || null }).eq('id', r.id);
      if (error) return M.toast(error.message, 'er'); M.toast('تم الحفظ'); refetch();
    };
    const f = $('#repf', c); if (f) f.onsubmit = async e => {
      e.preventDefault(); const err = $('#rerr', c); err.textContent = ''; const body = f.body.value.trim(); if (!body) return err.textContent = 'اكتب الرد';
      try {
        const file = f.file.files[0]; if (file) { if (BLOCKED.test(file.name) || !OKMIME.includes(file.type)) throw new Error('نوع الملف غير مسموح'); if (file.size > 5242880) throw new Error('حجم الملف أكبر من 5 ميجا'); }
        must(await M.sb.from('request_replies').insert({ request_id: r.id, school_id: r.school_id, author_id: M.state.user.id, body }));
        if (file) await uploadFile(file, 'req', r.id);
        if (!o.parent && ['new'].includes(r.status)) await M.sb.from('requests').update({ status: 'answered' }).eq('id', r.id);
        M.toast('تم إرسال الرد'); refetch();
      } catch (ex) { err.textContent = ex.message; }
    };
  }

  /* ====================== CHATS (parent + staff) ====================== */
  let chanRef = null;
  const subscribeConv = (id, cb) => { if (chanRef) M.sb.removeChannel(chanRef); chanRef = M.sb.channel('conv-' + id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'conversation_id=eq.' + id }, cb).subscribe(); };

  async function parentChats(c, children, token) { return chatsPage(c, { parent: true, children }); }

  async function chatsPage(c, o) {
    const p = q(); const cid = p.get('c');
    const { data: list, error } = await M.sb.from('conversations').select('*').order('last_message_at', { ascending: false }).limit(100);
    if (error) return c.innerHTML = M.errBox(error);
    let staff = []; if (!o.parent) staff = await staffMap();
    let parentsMap = {}; if (!o.parent && (list || []).length) { const { data: ps } = await M.sb.from('parents').select('id,full_name').in('id', [...new Set(list.map(x => x.parent_id))]); parentsMap = Object.fromEntries((ps || []).map(x => [x.id, x.full_name])); }
    const fs = p.get('s') || '', fd = p.get('d') || '';
    const shown = (list || []).filter(x => (!fs || x.status === fs) && (!fd || x.department === fd));
    const base = (o.parent || location.hash.startsWith('#/portal')) ? '#/portal/chats' : '#/admin/chats';
    c.innerHTML = `<div class="cols chatcols"><div><div class="bar">${o.parent ? '<button class="btn" id="newchat">+ محادثة جديدة</button>' : `<select class="i" id="fst" style="max-width:170px">${M.opt('', 'كل الحالات')}${Object.entries(CS).map(([k, v]) => M.opt(k, v, k === fs)).join('')}</select><select class="i" id="fdp" style="max-width:190px">${M.opt('', 'كل الأقسام')}${Object.entries(DEPT).map(([k, v]) => M.opt(k, v, k === fd)).join('')}</select>`}</div>
      ${shown.length ? shown.map(x => `<a class="evrow ${x.id === cid ? 'sel' : ''}" href="${base}?c=${x.id}"><div><b>${esc(x.subject)}</b><div class="muted" style="font-size:13px">${esc(DEPT[x.department])}${o.parent ? '' : ' • ' + esc(parentsMap[x.parent_id] || '')} • ${cbadge(x.status)}</div><div class="muted" style="font-size:11px">${when(x.last_message_at)}</div></div></a>`).join('') : M.empty('💬', 'لا توجد محادثات')}</div>
      <div id="thread">${M.empty('💬', 'اختر محادثة لعرضها')}</div></div>`;
    if (!o.parent) { $('#fst', c).onchange = e => { location.hash = `${base}?s=${e.target.value}&d=${fd}`; }; $('#fdp', c).onchange = e => { location.hash = `${base}?s=${fs}&d=${e.target.value}`; }; }
    if (o.parent) {
      const open = () => M.modal('محادثة جديدة', `${M.field('القسم المختص', `<select class="i" name="dept">${Object.entries(DEPT).map(([k, v]) => M.opt(k, v)).join('')}</select>`)}
        ${o.children.length ? M.field('بخصوص الطالب', `<select class="i" name="student">${o.children.map(k => M.opt(k.id, k.full_name, k.id === M.state.child)).join('')}</select>`) : ''}
        ${M.field('الموضوع', '<input class="i" name="subject" maxlength="150">')}${M.field('الرسالة', '<textarea class="i" name="body" maxlength="4000"></textarea>')}${fileField()}`, {
        submit: 'بدء المحادثة', onSubmit: async (fd2, api) => {
          const subject = fd2.get('subject').trim(), body = fd2.get('body').trim(); if (subject.length < 3 || !body) throw new Error('اكتب الموضوع والرسالة');
          const { data: me } = await M.sb.from('parents').select('id').eq('user_id', M.state.user.id).eq('school_id', M.sid()).limit(1); if (!me?.length) throw new Error('حسابك غير مسجل كولي أمر');
          const file = fd2.get('file'); if (file && file.size && (BLOCKED.test(file.name) || !OKMIME.includes(file.type) || file.size > 5242880)) throw new Error('الملف غير مسموح أو أكبر من 5 ميجا');
          const cv = must(await M.sb.from('conversations').insert({ school_id: M.sid(), parent_id: me[0].id, student_id: fd2.get('student') || null, department: fd2.get('dept'), subject }).select('id').single());
          must(await M.sb.from('messages').insert({ conversation_id: cv.id, school_id: M.sid(), sender_id: M.state.user.id, body }));
          if (file && file.size) { try { await uploadFile(file, 'chat', cv.id); } catch (e) { M.toast('فشل رفع المرفق: ' + e.message, 'er'); } }
          api.close(); location.hash = '#/portal/chats?c=' + cv.id;
        }
      });
      $('#newchat', c).onclick = open; if (p.get('new')) open();
    }
    if (cid) { const cv = (list || []).find(x => x.id === cid); if (cv) await threadView($('#thread', c), cv, o, staff, parentsMap); }
  }

  async function threadView(box, cv, o, staff, parentsMap) {
    const names = Object.fromEntries((staff || []).map(s => [s.id, s.name]));
    const render = async () => {
      const [ms, att] = await Promise.all([M.sb.from('messages').select('*').eq('conversation_id', cv.id).order('created_at'), attList('chat', cv.id)]);
      const closed = cv.status === 'closed';
      box.innerHTML = `<div class="card"><div class="bar" style="margin:0"><h3 style="margin:0">${esc(cv.subject)}</h3><span class="sp"></span>${cbadge(cv.status)}</div>
        <div class="muted" style="font-size:13px">${esc(DEPT[cv.department])}${o.parent ? '' : ' • ولي الأمر: ' + esc(parentsMap[cv.parent_id] || '')}</div>
        ${o.parent ? '' : `<div class="bar" style="margin:8px 0 0"><select class="i" id="cvas" style="max-width:200px">${M.opt('', 'تحويل إلى موظف (غير مسند)', !cv.assigned_to)}${(staff || []).map(s => M.opt(s.id, s.name + ' - ' + M.ROLES[s.role], s.id === cv.assigned_to)).join('')}</select>
          <select class="i" id="cvdp" style="max-width:190px">${Object.entries(DEPT).map(([k, v]) => M.opt(k, v, k === cv.department)).join('')}</select><button class="btn sec sm" id="cvsave">حفظ التحويل</button>${closed ? '<button class="btn sec sm" id="cvopen">إعادة فتح</button>' : '<button class="btn sm" id="cvclose">إغلاق بعد الحل</button>'}</div>`}
        <div class="thread" id="msgs" style="margin-top:12px">${(ms.data || []).map(m => bubble(m.sender_id === M.state.user.id, m.sender_id === M.state.user.id ? 'أنا' : (o.parent ? 'المدرسة' : (names[m.sender_id] || 'ولي الأمر')), m.body, m.created_at)).join('')}</div>${att}
        ${closed ? '<p class="muted">المحادثة مغلقة.</p>' : `<form id="msgf" style="margin-top:10px"><textarea class="i" name="body" maxlength="4000" placeholder="اكتب رسالتك..." style="min-height:70px"></textarea>${fileField()}<div class="err" id="merr"></div><button class="btn" style="margin-top:8px" type="submit">إرسال</button></form>`}</div>`;
      wireAtt(box); const t = $('#msgs', box); if (t) t.scrollTop = t.scrollHeight;
      const f = $('#msgf', box); if (f) f.onsubmit = async e => {
        e.preventDefault(); const err = $('#merr', box); err.textContent = ''; const body = f.body.value.trim(); if (!body) return;
        try { const file = f.file.files[0]; if (file && (BLOCKED.test(file.name) || !OKMIME.includes(file.type) || file.size > 5242880)) throw new Error('الملف غير مسموح أو أكبر من 5 ميجا');
          must(await M.sb.from('messages').insert({ conversation_id: cv.id, school_id: cv.school_id, sender_id: M.state.user.id, body })); if (file) await uploadFile(file, 'chat', cv.id); await reload(); } catch (ex) { err.textContent = ex.message; }
      };
      const upd = async patch => { const { error } = await M.sb.from('conversations').update(patch).eq('id', cv.id); if (error) return M.toast(error.message, 'er'); await reload(); M.toast('تم'); };
      if (!o.parent) {
        const s = $('#cvsave', box); if (s) s.onclick = async () => { const dp = $('#cvdp', box).value, as = $('#cvas', box).value || null;
          if (dp !== cv.department) { const { data, error } = await M.sb.rpc('transfer_conversation', { p_conv: cv.id, p_dept: dp }); if (error || (data && data.error)) return M.toast((error && error.message) || 'غير مسموح', 'er'); M.toast('تم التحويل'); const { data: again } = await M.sb.from('conversations').select('id').eq('id', cv.id); if (!again || !again.length) { location.hash = location.hash.split('?')[0]; return; } await reload(); return; }
          upd({ assigned_to: as }); };
        const cl = $('#cvclose', box); if (cl) cl.onclick = () => upd({ status: 'closed', closed_at: new Date().toISOString() });
        const op = $('#cvopen', box); if (op) op.onclick = () => upd({ status: 'waiting_parent', closed_at: null });
      }
    };
    const reload = async () => { const { data } = await M.sb.from('conversations').select('*').eq('id', cv.id).single(); Object.assign(cv, data); await render(); };
    await render(); subscribeConv(cv.id, () => reload());
  }

  /* ====================== NOTIFICATIONS ====================== */
  async function notifPage(c) {
    const { data } = await M.sb.from('notifications').select('*').eq('user_id', M.state.user.id).order('created_at', { ascending: false }).limit(80);
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    c.innerHTML = `<div class="bar"><button class="btn sec sm" id="rall">تحديد الكل كمقروء</button>${perm !== 'denied' && perm !== 'unsupported' ? '<button class="btn sm" id="wp">تفعيل الإشعارات الخارجية (تصل حتى والموقع مغلق)</button>' : ''} <span class="muted" id="pushst">${perm === 'denied' ? 'الإشعارات مرفوضة من إعدادات المتصفح' : perm === 'unsupported' ? 'غير مدعومة في هذا المتصفح' : ''}</span></div>
      ${(data || []).length ? (data || []).map(n => `<a class="card nrow ${n.read_at ? '' : 'un'}" style="display:block;margin-bottom:8px" href="${esc(n.link || '#/portal/notifs')}" data-n="${n.id}"><b>${esc(n.title)}</b> <span class="badge gr">${esc(n.kind)}</span><div class="muted" style="font-size:13px">${esc(n.body)}</div><div class="muted" style="font-size:11px">${when(n.created_at)}</div></a>`).join('') : M.empty('🔔', 'لا توجد إشعارات')}`;
    $$('[data-n]', c).forEach(a => a.addEventListener('click', () => M.sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', a.dataset.n)));
    $('#rall', c).onclick = async () => { await M.sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', M.state.user.id).is('read_at', null); notifPage(c); };
    const wp = $('#wp', c); if (wp) wp.onclick = async () => { try { await M.enablePush(); M.toast('تم تفعيل الإشعارات الخارجية على هذا الجهاز'); } catch (e) { M.toast(e.message || 'لم يتم التفعيل', 'er'); } notifPage(c); };
    const pe = $('#pushst', c); if (pe) M.pushStatus().then(v => { pe.textContent = v; });
  }
  const b64 = v => { const p = '='.repeat((4 - v.length % 4) % 4); const r = atob((v + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(ch => ch.charCodeAt(0))); };
  M.pushStatus = async () => { try { if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'غير مدعومة في هذا المتصفح'; const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); return sub ? 'الإشعارات الخارجية مفعلة على هذا الجهاز' : (Notification.permission === 'granted' ? 'غير مفعلة' : ''); } catch (e) { return ''; } };
  M.enablePush = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error('المتصفح لا يدعم الإشعارات الخارجية (على iPhone لازم تضيف الموقع للشاشة الرئيسية أولًا)');
    const perm = await Notification.requestPermission(); if (perm !== 'granted') throw new Error('لم يتم السماح بالإشعارات');
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(M.cfg.vapidPublicKey) });
    const j = sub.toJSON();
    const { error } = await M.sb.from('push_subscriptions').upsert({ user_id: M.state.user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200) }, { onConflict: 'endpoint' });
    if (error) throw new Error(error.message);
  };
  M.notifPage = notifPage;

  /* ====================== STAFF: DESK / CHATS / CODES ====================== */
  M.deskPage = async function (c, token, qq) {
    const sid = M.sid(), p = q(), t = p.get('t');
    const [st, rq, cls, stu, par, staff] = await Promise.all([M.sb.rpc('request_stats', { p_school: sid }), M.sb.from('requests').select('*').eq('school_id', sid).order('created_at', { ascending: false }).limit(300),
      M.sb.from('classes').select('id,name').eq('school_id', sid), M.sb.from('students').select('id,full_name,class_id').eq('school_id', sid), M.sb.from('parents').select('id,full_name').eq('school_id', sid), staffMap()]);
    if (token !== M.routeToken) return; if (rq.error) return c.innerHTML = M.errBox(rq.error);
    const reqs = rq.data; const sm = Object.fromEntries(stu.data.map(x => [x.id, x])), pm = Object.fromEntries(par.data.map(x => [x.id, x.full_name])), nm = Object.fromEntries(staff.map(x => [x.id, x.name]));
    if (t) { const r = reqs.find(x => x.ticket_no === t); if (r) return requestDetail(c, r, { parent: false }); }
    const f = { s: p.get('s') || '', ty: p.get('ty') || '', cl: p.get('cl') || '', from: p.get('from') || '', to: p.get('to') || '', as: p.get('as') || '', k: (p.get('k') || '').trim().toUpperCase(), od: p.get('od') || '' };
    const now = Date.now();
    const list = reqs.filter(x => (!f.s || x.status === f.s) && (!f.ty || x.type === f.ty) && (!f.cl || sm[x.student_id]?.class_id === f.cl) && (!f.as || (f.as === 'none' ? !x.assigned_to : x.assigned_to === f.as))
      && (!f.from || x.created_at >= f.from) && (!f.to || x.created_at <= f.to + 'T23:59:59') && (!f.k || x.ticket_no.includes(f.k)) && (!f.od || (!['completed', 'closed'].includes(x.status) && new Date(x.due_at) < now)));
    const s = st.data || {}; const card = (cls2, n, l) => `<div class="stat ${cls2}"><b>${n}</b><small>${l}</small></div>`;
    c.innerHTML = `<div class="stats">${card('s5', s.new ?? 0, 'طلبات جديدة')}${card('s4', s.under_review ?? 0, 'قيد المراجعة')}${card('s1', s.overdue ?? 0, 'طلبات متأخرة')}${card('s2', s.open_chats ?? 0, 'محادثات مفتوحة')}${card('s3', s.waiting_chats ?? 0, 'محادثات تنتظر رد')}</div>
      <form class="bar" id="ff" style="background:#fff;padding:10px;border:1px solid var(--bd);border-radius:12px">
        <input class="i" name="k" placeholder="رقم المتابعة REQ-..." value="${esc(p.get('k') || '')}" style="max-width:170px" dir="ltr">
        <select class="i" name="s" style="max-width:150px">${M.opt('', 'كل الحالات')}${Object.entries(RS).map(([k, v]) => M.opt(k, v, k === f.s)).join('')}</select>
        <select class="i" name="ty" style="max-width:190px">${M.opt('', 'كل الأنواع')}${Object.entries(RT).map(([k, v]) => M.opt(k, v, k === f.ty)).join('')}</select>
        <select class="i" name="cl" style="max-width:140px">${M.opt('', 'كل الفصول')}${cls.data.map(x => M.opt(x.id, x.name, x.id === f.cl)).join('')}</select>
        <select class="i" name="as" style="max-width:150px">${M.opt('', 'كل الموظفين')}${M.opt('none', 'غير مسند', f.as === 'none')}${staff.map(x => M.opt(x.id, x.name, x.id === f.as)).join('')}</select>
        <input class="i" type="date" name="from" value="${esc(f.from)}" style="max-width:150px"><input class="i" type="date" name="to" value="${esc(f.to)}" style="max-width:150px">
        <label style="font-size:13px"><input type="checkbox" name="od" value="1" ${f.od ? 'checked' : ''}> المتأخرة فقط</label><button class="btn sm" type="submit">تصفية</button><a class="btn sec sm" href="#/admin/desk">مسح</a></form>
      ${list.length ? `<div class="tw"><table><tr><th>رقم المتابعة</th><th>النوع</th><th>الموضوع</th><th>ولي الأمر</th><th>الطالب</th><th>الحالة</th><th>المسؤول</th><th>الاستحقاق</th><th>آخر تحديث</th></tr>${list.map(x => { const late = !['completed', 'closed'].includes(x.status) && new Date(x.due_at) < now; return `<tr style="cursor:pointer" data-t="${esc(x.ticket_no)}"><td><b>${esc(x.ticket_no)}</b></td><td>${esc(RT[x.type])}</td><td>${esc(x.subject)}</td><td>${esc(pm[x.parent_id] || '')}</td><td>${esc(sm[x.student_id]?.full_name || '')}</td><td>${sbadge(x.status)}</td><td>${esc(nm[x.assigned_to] || '—')}</td><td>${late ? '<span class="badge er">متأخر</span>' : when(x.due_at)}</td><td>${when(x.updated_at)}</td></tr>`; }).join('')}</table></div>` : M.empty('📨', 'لا توجد طلبات مطابقة')}`;
    $$('[data-t]', c).forEach(r => r.onclick = () => { location.hash = '#/admin/desk?t=' + r.dataset.t; });
    $('#ff', c).onsubmit = e => { e.preventDefault(); const fd = new FormData(e.target); location.hash = '#/admin/desk?' + new URLSearchParams([...fd.entries()].filter(([, v]) => v)).toString(); };
  };
  M.chatsAdminPage = async function (c) { return chatsPage(c, { parent: false }); };

  M.codesPage = async function (c, token) {
    const sid = M.sid();
    const [lc, stu, cls] = await Promise.all([M.sb.from('link_codes').select('*').eq('school_id', sid).order('created_at', { ascending: false }).limit(100), M.sb.from('students').select('id,full_name,class_id').eq('school_id', sid).order('full_name'), M.sb.from('classes').select('id,name').eq('school_id', sid)]);
    if (token !== M.routeToken) return; if (lc.error) return c.innerHTML = M.errBox(lc.error);
    const sm = Object.fromEntries(stu.data.map(x => [x.id, x.full_name])); const now = Date.now();
    const status = x => x.used_at ? '<span class="badge ok">مستخدم</span>' : x.revoked_at ? '<span class="badge gr">ملغي</span>' : new Date(x.expires_at) < now ? '<span class="badge wa">منتهي</span>' : '<span class="badge er">نشط</span>';
    c.innerHTML = `<div class="card" style="margin-bottom:14px"><h3 style="margin-bottom:8px">إصدار رمز ربط جديد</h3><p class="muted" style="margin:0 0 8px">الرمز صالح 7 أيام ويستخدم مرة واحدة. سلّمه لولي الأمر الموثق ليربط حسابه بابنه من صفحة "أبنائي".</p>
      <form class="bar" id="cf"><select class="i" name="s" style="max-width:260px">${stu.data.map(x => M.opt(x.id, x.full_name)).join('')}</select>
      <select class="i" name="r" style="max-width:140px"><option value="father">أب</option><option value="mother">أم</option><option value="guardian">وصي</option><option value="other">آخر</option></select><button class="btn" type="submit">إصدار رمز</button></form></div>
      ${lc.data.length ? `<div class="tw"><table><tr><th>الرمز</th><th>الطالب</th><th>الحالة</th><th>ينتهي</th><th></th></tr>${lc.data.map(x => `<tr><td dir="ltr"><b>${esc(x.code)}</b></td><td>${esc(sm[x.student_id] || '')}</td><td>${status(x)}</td><td>${when(x.expires_at)}</td><td>${!x.used_at && !x.revoked_at ? `<button class="btn sec sm" data-rv="${x.id}">إلغاء</button>` : ''}</td></tr>`).join('')}</table></div>` : M.empty('🔗', 'لم تصدر أكواد بعد')}`;
    $('#cf', c).onsubmit = async e => { e.preventDefault(); const fd = new FormData(e.target); const { data, error } = await M.sb.rpc('create_link_code', { p_student: fd.get('s'), p_relation: fd.get('r') }); if (error) return M.toast(error.message, 'er'); M.modal('رمز الربط', `<p>الرمز (لمرة واحدة، صالح 7 أيام):</p><p dir="ltr" style="font-size:28px;font-weight:700;letter-spacing:4px;text-align:center">${esc(data)}</p>`, { noSubmit: true }); M.codesPage(c, M.routeToken); };
    $$('[data-rv]', c).forEach(b => b.onclick = async () => { const { error } = await M.sb.from('link_codes').update({ revoked_at: new Date().toISOString() }).eq('id', b.dataset.rv); if (error) return M.toast(error.message, 'er'); M.codesPage(c, M.routeToken); });
  };

  /* staff portal (social/psychological specialists): chats + students */
  M.staffChatsPage = async function (root, token) {
    const items = [['home', 'الرئيسية', 'home'], ['calendar', 'التقويم', 'cal'], ['students', 'الطلاب', 'student'], ['chats', 'المحادثات', 'chat'], ['notifs', 'الإشعارات', 'bell']];
    const c = M.shell(root, { base: 'portal', items, active: 'chats', title: 'المحادثات' }); await chatsPage(c, { parent: false });
  };
  M.staffNotifs = async function (root) {
    const items = [['home', 'الرئيسية', 'home'], ['calendar', 'التقويم', 'cal'], ['students', 'الطلاب', 'student'], ['chats', 'المحادثات', 'chat'], ['notifs', 'الإشعارات', 'bell']];
    const c = M.shell(root, { base: 'portal', items, active: 'notifs', title: 'الإشعارات' }); await notifPage(c);
  };

  /* stats cards for the manager dashboard */
  M.requestStatsHtml = async function () {
    const { data: s, error } = await M.sb.rpc('request_stats', { p_school: M.sid() }); if (error) return '';
    const card = (cls, n, l) => `<div class="stat ${cls}"><b>${n}</b><small>${l}</small></div>`;
    const bs = s.by_staff || [];
    return `<div class="sec-h" style="margin-top:0"><h2>شؤون الطلبة</h2><a class="btn sec sm" href="#/admin/desk">فتح المركز</a></div><div class="stats">${card('s1', s.total, 'إجمالي الطلبات')}${card('s5', s.new_today, 'طلبات جديدة اليوم')}${card('s2', s.avg_response_hours == null ? '—' : s.avg_response_hours + ' س', 'متوسط زمن الرد')}${card('s6', s.overdue, 'طلبات متأخرة')}${card('s3', s.open_chats, 'محادثات مفتوحة')}${card('s4', s.notifications_sent, 'إشعارات مرسلة')}</div>
      <div class="card" style="margin-bottom:16px"><h3 style="margin-bottom:8px">أداء موظفي شؤون الطلبة (مجمّع)</h3>${bs.length ? `<div class="tw"><table><tr><th>الموظف</th><th>مفتوحة</th><th>منجزة</th></tr>${bs.map(x => `<tr><td>${esc(x.name)}</td><td>${x.open}</td><td>${x.done}</td></tr>`).join('')}</table></div>` : '<div class="muted">لا توجد طلبات مسندة بعد</div>'} <div class="muted" style="font-size:12px;margin-top:6px">الإنجاز: ${s.completed} من ${s.total} • جديد ${s.new} • قيد المراجعة ${s.under_review}</div></div>`;
  };
})();

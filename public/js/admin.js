'use strict';
/* Admin pages: announcements, staff, classes, students, parents, permissions, logs, settings. */
(function () {
  const { esc, $, $$ } = M;
  const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
  const trim = (fd, k) => (fd.get(k) || '').trim();
  const phoneOk = v => !v || /^[0-9+() -]{6,20}$/.test(v);
  const emailOk = v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

  M.autoNew = (c, q) => { if (q && q.get('new')) { const b = $('[data-new]', c); b && b.click(); } };
  const head = (c, title, btn, extra = '') => `<div class="bar"><h2>${title}</h2><span class="sp"></span>${extra}${btn ? `<button class="btn" data-new>${btn}</button>` : ''}</div>`;
  /* ---------- list pagination (item 4): 50 rows per request, only the columns the table shows ---------- */
  M.PER = 50;
  M.pageOf = q => Math.max(1, parseInt((q && q.get('p')) || '1', 10) || 1);
  M.pager = function (host, page, total, go) {
    const pages = Math.max(1, Math.ceil((total || 0) / M.PER));
    host.innerHTML = `<div class="bar" style="margin-top:10px"><span class="muted">صفحة ${page} من ${pages} • ${total || 0} صف</span><span class="sp"></span>
      <button class="btn sm sec" id="pgp" ${page <= 1 ? 'disabled' : ''}>السابق</button>
      <button class="btn sm sec" id="pgn" ${page >= pages ? 'disabled' : ''}>التالي</button></div>`;
    const a = host.querySelector('#pgp'), b = host.querySelector('#pgn');
    if (a) a.onclick = () => page > 1 && go(page - 1);
    if (b) b.onclick = () => page < pages && go(page + 1);
  };
  const likeTerm = v => String(v || '').replace(/[%,()*]/g, ' ').trim();


  /* ---------- Announcements / news ---------- */
  M.announcementsPage = async function (c, mode, token, q) {
    const sid = M.sid();
    const cats = mode === 'news' ? ['news'] : ['announcement', 'decision', 'tablet', 'documents'];
    const [a, cl, pr] = await Promise.all([
      M.sb.from('announcements').select('*, announcement_targets(class_id,parent_id)').eq('school_id', sid).in('category', cats).order('created_at', { ascending: false }),
      M.sb.from('classes').select('id,name,grade').eq('school_id', sid).order('name'),
      M.sb.from('parents').select('id,full_name').eq('school_id', sid).order('full_name')
    ]);
    if (token !== M.routeToken) return;
    try { must(a); } catch (e) { c.innerHTML = M.errBox(e); return; }
    const classes = cl.data || [], parents = pr.data || [], list = a.data;
    const title = mode === 'news' ? 'الأخبار' : 'الإعلانات والقرارات';
    c.innerHTML = head(c, title, mode === 'news' ? '+ خبر جديد' : '+ إعلان جديد') +
      (list.length ? `<div class="tw"><table><tr><th>العنوان</th><th>النوع</th><th>الجمهور</th><th>الحالة</th><th>النشر</th><th></th></tr>${list.map(x => `<tr>
        <td>${x.pinned ? '[مثبت] ' : ''}<b>${esc(x.title)}</b></td><td>${esc(M.ACAT[x.category])}</td><td>${esc(M.AUD[x.audience])}</td>
        <td><span class="badge ${x.status === 'published' ? 'ok' : 'wa'}">${x.status === 'published' ? 'منشور' : 'مسودة'}</span></td>
        <td class="muted">${esc(M.fmtDate(x.publish_at || x.created_at))}${x.expires_at ? '<br>ينتهي ' + esc(M.fmtDate(x.expires_at)) : ''}</td>
        <td style="white-space:nowrap"><button class="btn sm sec" data-edit="${x.id}">تعديل</button> <button class="btn sm dan" data-del="${x.id}">حذف</button></td></tr>`).join('')}</table></div>`
        : M.empty(mode === 'news' ? '📰' : '📣', 'لا توجد عناصر بعد', 'أضف أول عنصر من الزر أعلاه'));

    const form = (x) => {
      const sel = (x?.announcement_targets || []);
      const selC = sel.filter(t => t.class_id).map(t => t.class_id), selP = sel.filter(t => t.parent_id).map(t => t.parent_id);
      const aud = x?.audience || 'public';
      return `${M.field('العنوان *', `<input class="i" name="title" maxlength="200" required value="${esc(x?.title)}">`)}
        ${M.field('المحتوى', `<textarea class="i" name="body" maxlength="10000">${esc(x?.body)}</textarea>`)}
        <div class="grid2"><div>${M.field('النوع', `<select class="i" name="category">${cats.map(k => M.opt(k, M.ACAT[k], x?.category === k)).join('')}</select>`)}</div>
        <div>${M.field('الجمهور المستهدف', `<select class="i" name="audience">${Object.keys(M.AUD).map(k => M.opt(k, M.AUD[k], aud === k)).join('')}</select>`)}</div></div>
        <div data-t-class class="${aud === 'class' ? '' : 'hidden'}">${M.field('الفصول المستهدفة', `<select class="i" name="classes" multiple size="4">${classes.map(k => M.opt(k.id, k.name + (k.grade ? ' - ' + k.grade : ''), selC.includes(k.id))).join('')}</select>`)}</div>
        <div data-t-parent class="${aud === 'parent' ? '' : 'hidden'}">${M.field('أولياء الأمور المستهدفون', `<select class="i" name="parents" multiple size="4">${parents.map(k => M.opt(k.id, k.full_name, selP.includes(k.id))).join('')}</select>`)}</div>
        <div class="grid2"><div>${M.field('الحالة', `<select class="i" name="status">${M.opt('draft', 'مسودة', x?.status !== 'published')}${M.opt('published', 'نشر', x?.status === 'published')}</select>`)}</div>
        <div><label class="f"><input type="checkbox" name="pinned" ${x?.pinned ? 'checked' : ''}> تثبيت هذا الإعلان</label></div></div>
        <div class="grid2"><div>${M.field('موعد النشر (اختياري)', `<input class="i" type="datetime-local" name="publish_at" value="${M.toLocalInput(x?.publish_at)}">`)}</div>
        <div>${M.field('تاريخ الانتهاء (اختياري)', `<input class="i" type="datetime-local" name="expires_at" value="${M.toLocalInput(x?.expires_at)}">`)}</div></div>
        ${M.field('صورة مرفقة (JPG/PNG/WebP حتى 5MB، بدون بيانات طلاب)', '<input class="i" type="file" name="image" accept="image/jpeg,image/png,image/webp">')}
        ${x?.image_url ? `<p class="muted" style="font-size:13px">الصورة الحالية مرفقة. <label><input type="checkbox" name="rmimg"> إزالة الصورة</label></p>` : ''}
        <p class="muted" style="font-size:12px">لن يُقبل نشر اسم أي طالب في إعلان موجّه للجميع. الصلاحيات تُطبق في قاعدة البيانات.</p>`;
    };
    const open = (x) => {
      const m = M.modal(x ? 'تعديل' : (mode === 'news' ? 'خبر جديد' : 'إعلان جديد'), form(x), {
        onSubmit: async (fd, api) => {
          const t = trim(fd, 'title'); if (t.length < 3) throw new Error('العنوان يجب ألا يقل عن 3 أحرف');
          const aud = fd.get('audience'); const cs = fd.getAll('classes'), ps = fd.getAll('parents');
          if (aud === 'class' && !cs.length) throw new Error('اختر فصلًا واحدًا على الأقل');
          if (aud === 'parent' && !ps.length) throw new Error('اختر ولي أمر واحدًا على الأقل');
          const pa = M.fromLocalInput(fd.get('publish_at')), ex = M.fromLocalInput(fd.get('expires_at'));
          if (pa && ex && new Date(ex) <= new Date(pa)) throw new Error('تاريخ الانتهاء يجب أن يكون بعد موعد النشر');
          let image_url = x?.image_url || null; if (fd.get('rmimg')) image_url = null;
          const f = fd.get('image');
          if (f && f.size) {
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) throw new Error('نوع الصورة غير مدعوم');
            if (f.size > 5 * 1024 * 1024) throw new Error('حجم الصورة أكبر من 5MB');
            const ext = f.type.split('/')[1].replace('jpeg', 'jpg'); const path = `${sid}/${crypto.randomUUID()}.${ext}`;
            const up = await M.sb.storage.from('school-media').upload(path, f, { contentType: f.type });
            if (up.error) throw new Error('فشل رفع الصورة: ' + up.error.message);
            image_url = M.sb.storage.from('school-media').getPublicUrl(path).data.publicUrl;
          }
          const row = { school_id: sid, title: t, body: fd.get('body') || '', category: fd.get('category'), audience: aud, status: fd.get('status'), pinned: fd.get('pinned') === 'on', publish_at: pa, expires_at: ex, image_url };
          let id = x?.id;
          if (x) must(await M.sb.from('announcements').update(row).eq('id', id)); else { const r = await M.sb.from('announcements').insert(row).select('id').single(); id = must(r).id; }
          if (x) must(await M.sb.from('announcement_targets').delete().eq('announcement_id', id));
          const tg = aud === 'class' ? cs.map(k => ({ announcement_id: id, school_id: sid, class_id: k })) : aud === 'parent' ? ps.map(k => ({ announcement_id: id, school_id: sid, parent_id: k })) : [];
          if (tg.length) must(await M.sb.from('announcement_targets').insert(tg));
          api.close(); M.toast(x ? 'تم الحفظ' : 'تمت الإضافة'); M.announcementsPage(c, mode, M.routeToken, null);
        }
      });
      const f = m.form; f.audience.onchange = () => { $('[data-t-class]', f).classList.toggle('hidden', f.audience.value !== 'class'); $('[data-t-parent]', f).classList.toggle('hidden', f.audience.value !== 'parent'); };
    };
    $('[data-new]', c).onclick = () => open(null);
    $$('[data-edit]', c).forEach(b => b.onclick = () => open(list.find(x => x.id === b.dataset.edit)));
    $$('[data-del]', c).forEach(b => b.onclick = async () => {
      if (!await M.confirm('حذف هذا العنصر نهائيًا؟')) return;
      const { error } = await M.sb.from('announcements').delete().eq('id', b.dataset.del);
      if (error) return M.toast(error.message, 'er'); M.toast('تم الحذف'); M.announcementsPage(c, mode, M.routeToken, null);
    });
    M.autoNew(c, q);
  };

  M.calAdminPage = async function (c, cats, q) {
    c.innerHTML = '<div id="calbox"></div>';
    await M.calendarPage($('#calbox', c), { cats, canEdit: true, publicOnly: false });
    M.autoNew(c, q);
  };

  /* ---------- Classes ---------- */
  M.classesPage = async function (c, token, q) {
    const sid = M.sid();
    const [cl, st] = await Promise.all([M.sb.from('classes').select('*').eq('school_id', sid).order('name'), M.sb.from('students').select('id,class_id').eq('school_id', sid)]);
    if (token !== M.routeToken) return; try { must(cl); } catch (e) { c.innerHTML = M.errBox(e); return; }
    const cnt = {}; (st.data || []).forEach(s => { if (s.class_id) cnt[s.class_id] = (cnt[s.class_id] || 0) + 1; });
    c.innerHTML = head(c, 'الفصول', '+ فصل جديد') + (cl.data.length ? `<div class="tw"><table><tr><th>الفصل</th><th>المرحلة</th><th>العام الدراسي</th><th>عدد الطلاب</th><th></th></tr>${cl.data.map(x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.grade || '')}</td><td>${esc(x.academic_year || '')}</td><td>${cnt[x.id] || 0}</td><td style="white-space:nowrap"><button class="btn sm sec" data-edit="${x.id}">تعديل</button> <button class="btn sm dan" data-del="${x.id}">حذف</button></td></tr>`).join('')}</table></div>` : M.empty('🏫', 'لا توجد فصول بعد', 'أضف أول فصل'));
    const open = x => M.modal(x ? 'تعديل فصل' : 'فصل جديد', `${M.field('اسم الفصل *', `<input class="i" name="name" maxlength="80" required value="${esc(x?.name)}">`)}${M.field('المرحلة / الصف', `<input class="i" name="grade" maxlength="40" value="${esc(x?.grade)}">`)}${M.field('العام الدراسي', `<input class="i" name="academic_year" maxlength="20" placeholder="2026/2027" value="${esc(x?.academic_year)}">`)}`, {
      onSubmit: async (fd, api) => {
        const name = trim(fd, 'name'); if (!name) throw new Error('اسم الفصل مطلوب');
        const row = { school_id: sid, name, grade: trim(fd, 'grade') || null, academic_year: trim(fd, 'academic_year') || null };
        must(x ? await M.sb.from('classes').update(row).eq('id', x.id) : await M.sb.from('classes').insert(row));
        api.close(); M.toast('تم الحفظ'); M.classesPage(c, M.routeToken, null);
      }
    });
    $('[data-new]', c).onclick = () => open(null);
    $$('[data-edit]', c).forEach(b => b.onclick = () => open(cl.data.find(x => x.id === b.dataset.edit)));
    $$('[data-del]', c).forEach(b => b.onclick = async () => {
      if (!await M.confirm('حذف الفصل؟ سيُفصل الطلاب عنه ولن يُحذفوا.')) return;
      const { error } = await M.sb.from('classes').delete().eq('id', b.dataset.del); if (error) return M.toast(error.message, 'er'); M.toast('تم الحذف'); M.classesPage(c, M.routeToken, null);
    });
    M.autoNew(c, q);
  };

  /* ---------- Students ---------- */
  M.studentsPage = async function (c, token, q) {
    const sid = M.sid();
    const page = M.pageOf(q), from = (page - 1) * M.PER, to = from + M.PER - 1;
    const flt = (q && q.get('cls')) || '', term = likeTerm(q && q.get('q'));
    let sel = M.sb.from('students').select('id,full_name,student_code,class_id,status,birth_date', { count: 'exact' }).eq('school_id', sid);
    if (flt) sel = sel.eq('class_id', flt);
    if (term) sel = sel.or('full_name.ilike.%' + term + '%,student_code.ilike.%' + term + '%');
    const [st, cl] = await Promise.all([sel.order('full_name').range(from, to), M.sb.from('classes').select('id,name').eq('school_id', sid).order('name')]);
    if (token !== M.routeToken) return; try { must(st); } catch (e) { c.innerHTML = M.errBox(e); return; }
    const classes = cl.data || [], cm = Object.fromEntries(classes.map(x => [x.id, x.name]));
    const rows = st.data || [], total = st.count || 0;
    const nav = (p, cls, qs) => M.studentsPage(c, M.routeToken, new URLSearchParams({ p: String(p), cls, q: qs }));
    c.innerHTML = head(c, 'الطلاب', '+ إضافة طالب', `<input class="i" id="sq" placeholder="بحث بالاسم أو الكود" value="${esc(term)}" style="width:210px"><select class="i" id="sf" style="width:160px"><option value="">كل الفصول</option>${classes.map(x => M.opt(x.id, x.name, x.id === flt)).join('')}</select>`) + '<div id="stbody"></div><div id="stpg"></div>';
    $('#stbody', c).innerHTML = rows.length ? `<div class="tw"><table><tr><th>الاسم</th><th>الكود</th><th>الفصل</th><th>الحالة</th><th></th></tr>${rows.map(x => `<tr><td><b>${esc(x.full_name)}</b></td><td>${esc(x.student_code || '')}</td><td>${esc(cm[x.class_id] || '-')}</td><td><span class="badge ${x.status === 'active' ? 'ok' : 'gr'}">${x.status === 'active' ? 'نشط' : x.status === 'transferred' ? 'منقول' : 'غير نشط'}</span></td><td style="white-space:nowrap"><button class="btn sm sec" data-edit="${x.id}">تعديل</button> <button class="btn sm dan" data-del="${x.id}">حذف</button></td></tr>`).join('')}</table></div>` : M.empty('🎓', total ? 'لا نتائج مطابقة' : 'لا يوجد طلاب بعد', total ? '' : 'أضف طلابًا (لا تستخدم بيانات حقيقية أثناء التطوير)');
    M.pager($('#stpg', c), page, total, p => nav(p, flt, term));
    $('#sf', c).onchange = () => nav(1, $('#sf', c).value, $('#sq', c).value.trim());
    let deb; $('#sq', c).oninput = () => { clearTimeout(deb); deb = setTimeout(() => nav(1, $('#sf', c).value, $('#sq', c).value.trim()), 400); };
    $$('[data-edit]', c).forEach(b => b.onclick = () => open(rows.find(x => x.id === b.dataset.edit)));
    $$('[data-del]', c).forEach(b => b.onclick = async () => {
      if (!await M.confirm('حذف الطالب نهائيًا؟')) return;
      const { error } = await M.sb.from('students').delete().eq('id', b.dataset.del); if (error) return M.toast(error.message, 'er'); M.toast('تم الحذف'); M.studentsPage(c, M.routeToken, q);
    });
    const open = x => M.modal(x ? 'تعديل طالب' : 'طالب جديد', `${M.field('الاسم الكامل *', `<input class="i" name="full_name" maxlength="120" required value="${esc(x?.full_name)}">`)}
      <div class="grid2"><div>${M.field('كود الطالب', `<input class="i" name="student_code" maxlength="30" value="${esc(x?.student_code)}">`)}</div><div>${M.field('تاريخ الميلاد', `<input class="i" type="date" name="birth_date" value="${esc(x?.birth_date)}">`)}</div></div>
      <div class="grid2"><div>${M.field('الفصل', `<select class="i" name="class_id"><option value="">بدون فصل</option>${classes.map(k => M.opt(k.id, k.name, x?.class_id === k.id)).join('')}</select>`)}</div>
      <div>${M.field('الحالة', `<select class="i" name="status">${M.opt('active', 'نشط', (x?.status || 'active') === 'active')}${M.opt('inactive', 'غير نشط', x?.status === 'inactive')}${M.opt('transferred', 'منقول', x?.status === 'transferred')}</select>`)}</div></div>`, {
      onSubmit: async (fd, api) => {
        const n = trim(fd, 'full_name'); if (n.length < 2) throw new Error('اكتب اسم الطالب');
        const bd = fd.get('birth_date') || null; if (bd && new Date(bd) >= new Date()) throw new Error('تاريخ الميلاد غير صحيح');
        const row = { school_id: sid, full_name: n, student_code: trim(fd, 'student_code') || null, birth_date: bd, class_id: fd.get('class_id') || null, status: fd.get('status') };
        must(x ? await M.sb.from('students').update(row).eq('id', x.id) : await M.sb.from('students').insert(row));
        api.close(); M.toast('تم الحفظ'); M.studentsPage(c, M.routeToken, q);
      }
    });
    $('[data-new]', c).onclick = () => open(null); M.autoNew(c, q);
  };

  /* ---------- Create account through the Edge Function ---------- */
  M.createAccount = async body => {
    const { data: { session } } = await M.sb.auth.getSession();
    const res = await fetch(`${M.cfg.supabaseUrl}/functions/v1/admin-create-user`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token, apikey: M.cfg.supabaseAnonKey }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) throw new Error({ forbidden: 'ليست لديك صلاحية', invalid_input: 'بيانات غير صحيحة', create_failed: 'تعذر إنشاء الحساب (ربما البريد مستخدم)', unauthorized: 'انتهت الجلسة' }[j.error] || j.message || 'فشل إنشاء الحساب');
    return j;
  };
  const showPw = (email, pw) => M.modal('تم إنشاء الحساب', `<p>البريد: <b dir="ltr">${esc(email)}</b></p><p>كلمة المرور المؤقتة (تظهر مرة واحدة فقط، سلّمها للمستخدم بطريقة آمنة):</p><p style="font-size:20px;background:#f4f6fb;padding:10px;border-radius:10px;text-align:center" dir="ltr"><b>${esc(pw)}</b></p>`, { noSubmit: true });

  M.resetPw = async (userId) => {
    if (!await M.confirm('إصدار كلمة مرور جديدة لهذا الحساب؟ كلمة المرور القديمة ستتوقف عن العمل.')) return;
    try { const { data: { session } } = await M.sb.auth.getSession();
      const res = await fetch(`${M.cfg.supabaseUrl}/functions/v1/admin-reset-password`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token, apikey: M.cfg.supabaseAnonKey }, body: JSON.stringify({ school_id: M.sid(), user_id: userId }) });
      const j = await res.json().catch(() => ({})); if (!res.ok || !j.ok) throw new Error(j.error === 'forbidden' ? 'ليست لديك صلاحية' : 'تعذر إصدار كلمة المرور');
      M.modal('كلمة مرور جديدة', `<p>البريد: <b dir="ltr">${esc(j.email)}</b></p><p>كلمة المرور المؤقتة (تظهر مرة واحدة فقط):</p><p style="font-size:20px;background:#f4f6fb;padding:10px;border-radius:10px;text-align:center" dir="ltr"><b>${esc(j.temp_password)}</b></p>`, { noSubmit: true });
    } catch (e) { M.toast(e.message, 'er'); } };

  /* ---------- Staff ---------- */
  M.staffPage = async function (c, token, q) {
    const sid = M.sid();
    const page = M.pageOf(q), from = (page - 1) * M.PER, to = from + M.PER - 1;
    const m = await M.sb.from('school_members').select('id,user_id,role,created_at', { count: 'exact' }).eq('school_id', sid).neq('role', 'parent').order('created_at').range(from, to);
    if (token !== M.routeToken) return; try { must(m); } catch (e) { c.innerHTML = M.errBox(e); return; }
    const rows = m.data || [], total = m.count || 0;
    const ids = rows.map(x => x.user_id); const p = ids.length ? (await M.sb.from('profiles').select('id,full_name,email,phone').in('id', ids)).data || [] : []; const pm = Object.fromEntries(p.map(x => [x.id, x]));
    c.innerHTML = head(c, 'الموظفون', '+ إضافة موظف') + (rows.length ? `<div class="tw"><table><tr><th>الاسم</th><th>البريد</th><th>الهاتف</th><th>الدور</th><th></th></tr>${rows.map(x => `<tr><td><b>${esc(pm[x.user_id]?.full_name || '-')}</b></td><td dir="ltr" style="text-align:right">${esc(pm[x.user_id]?.email || '')}</td><td>${esc(pm[x.user_id]?.phone || '')}</td><td><span class="badge">${esc(M.ROLES[x.role])}</span></td><td><button class="btn sm sec" data-rp="${x.user_id}">كلمة مرور جديدة</button></td></tr>`).join('')}</table></div>` : M.empty('👥', 'لا يوجد موظفون')) + '<div id="stfpg"></div>';
    M.pager($('#stfpg', c), page, total, pg => M.staffPage(c, M.routeToken, new URLSearchParams({ p: String(pg) })));
    $$('[data-rp]', c).forEach(b => b.onclick = () => M.resetPw(b.dataset.rp));
    const roles = ['school_admin', 'student_affairs', 'social_specialist', 'psychological_specialist'].concat(M.role() === 'super_admin' ? ['super_admin'] : []);
    $('[data-new]', c).onclick = () => M.modal('إضافة موظف', `${M.field('الاسم الكامل *', '<input class="i" name="full_name" maxlength="120" required>')}${M.field('البريد الإلكتروني *', '<input class="i" type="email" name="email" dir="ltr" required>')}${M.field('الهاتف', '<input class="i" name="phone" dir="ltr">')}${M.field('الدور *', `<select class="i" name="role">${roles.map(r => M.opt(r, M.ROLES[r])).join('')}</select>`)}<p class="muted" style="font-size:13px">سيُنشأ حساب بكلمة مرور مؤقتة تظهر لك مرة واحدة. لا يوجد تسجيل ذاتي.</p>`, {
      submit: 'إنشاء الحساب', onSubmit: async (fd, api) => {
        const name = trim(fd, 'full_name'), email = trim(fd, 'email'), phone = trim(fd, 'phone');
        if (name.length < 2) throw new Error('اكتب الاسم'); if (!emailOk(email)) throw new Error('بريد غير صحيح'); if (!phoneOk(phone)) throw new Error('رقم هاتف غير صحيح');
        const j = await M.createAccount({ school_id: sid, email, full_name: name, role: fd.get('role'), phone: phone || undefined });
        api.close(); showPw(email, j.temp_password); M.staffPage(c, M.routeToken, q);
      }
    });
    M.autoNew(c, q);
  };

  /* ---------- Parents ---------- */
  M.parentsPage = async function (c, token, q) {
    const sid = M.sid();
    const page = M.pageOf(q), from = (page - 1) * M.PER, to = from + M.PER - 1;
    const pa = await M.sb.from('parents').select('id,full_name,phone,email,user_id', { count: 'exact' }).eq('school_id', sid).order('full_name').range(from, to);
    if (token !== M.routeToken) return; try { must(pa); } catch (e) { c.innerHTML = M.errBox(e); return; }
    const rows = pa.data || [], total = pa.count || 0, ids = rows.map(x => x.id);
    const ps = ids.length ? (await M.sb.from('parent_students').select('parent_id,student_id').in('parent_id', ids)).data || [] : [];
    const stIds = [...new Set(ps.map(l => l.student_id))];
    const st = stIds.length ? (await M.sb.from('students').select('id,full_name').in('id', stIds)).data || [] : [];
    const sm = Object.fromEntries(st.map(x => [x.id, x.full_name]));
    const links = {}; ps.forEach(l => (links[l.parent_id] ||= []).push(l.student_id));
    let allStu = null;
    const stuList = async () => allStu || (allStu = (await M.sb.from('students').select('id,full_name').eq('school_id', sid).order('full_name')).data || []);
    const stuBoxes = (list, sel) => list.length ? `<div style="max-height:170px;overflow:auto;border:1px solid var(--bd);border-radius:10px;padding:8px">${list.map(s => `<label style="display:block"><input type="checkbox" name="students" value="${s.id}" ${sel.includes(s.id) ? 'checked' : ''}> ${esc(s.full_name)}</label>`).join('')}</div>` : '<p class="muted">أضف طلابًا أولًا.</p>';
    c.innerHTML = head(c, 'أولياء الأمور', '+ إضافة ولي أمر') + (rows.length ? `<div class="tw"><table><tr><th>الاسم</th><th>الهاتف</th><th>الأبناء</th><th>حساب الدخول</th><th>البريد</th><th></th></tr>${rows.map(x => `<tr><td><b>${esc(x.full_name)}</b></td><td>${esc(x.phone || '')}</td><td>${(links[x.id] || []).map(i => `<span class="badge gr">${esc(sm[i] || '')}</span>`).join(' ') || '<span class="muted">-</span>'}</td><td>${x.user_id ? '<span class="badge ok">مفعّل</span>' : '<span class="badge wa">بدون حساب</span>'}</td><td dir="ltr" style="text-align:right;font-size:12px">${esc(x.email || '')}</td><td style="white-space:nowrap">${x.user_id ? `<button class="btn sm sec" data-rp="${x.user_id}">كلمة مرور جديدة</button> ` : ''}<button class="btn sm sec" data-link="${x.id}">ربط الأبناء</button> <button class="btn sm sec" data-edit="${x.id}">تعديل</button> <button class="btn sm dan" data-del="${x.id}">حذف</button></td></tr>`).join('')}</table></div>` : M.empty('👪', 'لا يوجد أولياء أمور بعد')) + '<div id="parpg"></div>';
    M.pager($('#parpg', c), page, total, pg => M.parentsPage(c, M.routeToken, new URLSearchParams({ p: String(pg) })));
    $('[data-new]', c).onclick = async () => { const all = await stuList(); M.modal('إضافة ولي أمر', `${M.field('الاسم الكامل *', '<input class="i" name="full_name" maxlength="120" required>')}${M.field('الهاتف', '<input class="i" name="phone" dir="ltr">')}
      <label class="f"><input type="checkbox" name="acct" checked> إنشاء حساب دخول للبوابة</label>${M.field('البريد الإلكتروني (مطلوب عند إنشاء حساب)', '<input class="i" type="email" name="email" dir="ltr">')}${M.field('الأبناء', stuBoxes(all, []))}`, {
      onSubmit: async (fd, api) => {
        const name = trim(fd, 'full_name'), phone = trim(fd, 'phone'), email = trim(fd, 'email'), sids = fd.getAll('students');
        if (name.length < 2) throw new Error('اكتب الاسم'); if (!phoneOk(phone)) throw new Error('رقم هاتف غير صحيح');
        if (fd.get('acct') === 'on') {
          if (!emailOk(email)) throw new Error('اكتب بريدًا صحيحًا لإنشاء الحساب');
          const j = await M.createAccount({ school_id: sid, email, full_name: name, role: 'parent', phone: phone || undefined, student_ids: sids }); api.close(); showPw(email, j.temp_password);
        } else {
          const r = must(await M.sb.from('parents').insert({ school_id: sid, full_name: name, phone: phone || null, email: email || null }).select('id').single());
          if (sids.length) must(await M.sb.from('parent_students').insert(sids.map(s => ({ parent_id: r.id, student_id: s, school_id: sid }))));
          api.close(); M.toast('تمت الإضافة');
        }
        M.parentsPage(c, M.routeToken, q);
      }
    }); };
    $$('[data-edit]', c).forEach(b => b.onclick = () => { const x = rows.find(y => y.id === b.dataset.edit); M.modal('تعديل ولي أمر', `${M.field('الاسم *', `<input class="i" name="full_name" maxlength="120" required value="${esc(x.full_name)}">`)}${M.field('الهاتف', `<input class="i" name="phone" dir="ltr" value="${esc(x.phone)}">`)}`, { onSubmit: async (fd, api) => {
      const name = trim(fd, 'full_name'), phone = trim(fd, 'phone'); if (name.length < 2) throw new Error('اكتب الاسم'); if (!phoneOk(phone)) throw new Error('رقم هاتف غير صحيح');
      must(await M.sb.from('parents').update({ full_name: name, phone: phone || null }).eq('id', x.id)); api.close(); M.toast('تم الحفظ'); M.parentsPage(c, M.routeToken, q); } }); });
    $$('[data-rp]', c).forEach(b => b.onclick = () => M.resetPw(b.dataset.rp));
    $$('[data-link]', c).forEach(b => b.onclick = async () => { const x = rows.find(y => y.id === b.dataset.link); const all = await stuList(); M.modal('ربط الأبناء: ' + x.full_name, stuBoxes(all, links[x.id] || []), { onSubmit: async (fd, api) => {
      const sids = fd.getAll('students'); must(await M.sb.from('parent_students').delete().eq('parent_id', x.id));
      if (sids.length) must(await M.sb.from('parent_students').insert(sids.map(s => ({ parent_id: x.id, student_id: s, school_id: sid })))); api.close(); M.toast('تم الربط'); M.parentsPage(c, M.routeToken, q); } }); });
    $$('[data-del]', c).forEach(b => b.onclick = async () => { if (!await M.confirm('حذف ولي الأمر؟ (لا يحذف حساب الدخول)')) return; const { error } = await M.sb.from('parents').delete().eq('id', b.dataset.del); if (error) return M.toast(error.message, 'er'); M.toast('تم الحذف'); M.parentsPage(c, M.routeToken, q); });
    M.autoNew(c, q);
  };

  /* ---------- Permissions ---------- */
  M.permissionsPage = async function (c, token, q) {
    const sid = M.sid(), me = M.state.user.id, myRole = M.role();
    const page = M.pageOf(q), from = (page - 1) * M.PER, to = from + M.PER - 1;
    const m = await M.sb.from('school_members').select('id,user_id,role,created_at', { count: 'exact' }).eq('school_id', sid).order('created_at').range(from, to);
    if (token !== M.routeToken) return; try { must(m); } catch (e) { c.innerHTML = M.errBox(e); return; }
    const rows = m.data || [], total = m.count || 0;
    const p = rows.length ? (await M.sb.from('profiles').select('id,full_name,email').in('id', rows.map(x => x.user_id))).data || [] : []; const pm = Object.fromEntries(p.map(x => [x.id, x]));
    const canTouch = x => x.user_id !== me && (myRole === 'super_admin' || x.role !== 'super_admin');
    const roleOpts = r => Object.keys(M.ROLES).filter(k => myRole === 'super_admin' || k !== 'super_admin').map(k => M.opt(k, M.ROLES[k], k === r)).join('');
    const nav = pg => M.permissionsPage(c, M.routeToken, new URLSearchParams({ p: String(pg) }));
    c.innerHTML = `<div class="bar"><h2>الصلاحيات</h2></div><div class="tw"><table><tr><th>المستخدم</th><th>البريد</th><th>الدور</th><th></th></tr>${rows.map(x => `<tr><td><b>${esc(pm[x.user_id]?.full_name || '-')}</b>${x.user_id === me ? ' <span class="badge">أنت</span>' : ''}</td><td dir="ltr" style="text-align:right">${esc(pm[x.user_id]?.email || '')}</td>
      <td>${canTouch(x) ? `<select class="i" data-role="${x.id}" style="width:190px">${roleOpts(x.role)}</select>` : `<span class="badge">${esc(M.ROLES[x.role])}</span>`}</td><td>${canTouch(x) ? `<button class="btn sm dan" data-rm="${x.id}">إزالة من المدرسة</button>` : ''}</td></tr>`).join('')}</table></div>
      <div id="permpg"></div>
      <div class="card" style="margin-top:16px"><h3 style="margin-bottom:8px">ماذا يستطيع كل دور؟</h3><div class="tw"><table><tr><th>الدور</th><th>الصلاحيات (مطبقة في قاعدة البيانات)</th></tr>
      <tr><td>مدير النظام</td><td>كل شيء داخل مدرسته، بما فيه تعيين مديري النظام</td></tr><tr><td>مدير المدرسة</td><td>كل شيء ما عدا منح أو تعديل دور مدير النظام</td></tr>
      <tr><td>شؤون الطلاب</td><td>الأخبار والإعلانات والتقويم والفصول والطلاب وأولياء الأمور</td></tr>
      <tr><td>الأخصائي الاجتماعي / النفسي</td><td>قراءة فقط: الإعلانات الموجهة للموظفين والتقويم وقائمة الطلاب</td></tr><tr><td>ولي أمر</td><td>قراءة الإعلانات الموجهة له أو لفصل أبنائه، وبيانات أبنائه فقط</td></tr></table></div></div>`;
    M.pager($('#permpg', c), page, total, nav);
    $$('[data-role]', c).forEach(s => s.onchange = async () => { const { error } = await M.sb.from('school_members').update({ role: s.value }).eq('id', s.dataset.role); if (error) { M.toast(error.message, 'er'); } else M.toast('تم تغيير الدور'); M.permissionsPage(c, M.routeToken, q); });
    $$('[data-rm]', c).forEach(b => b.onclick = async () => { if (!await M.confirm('إزالة هذا المستخدم من المدرسة؟')) return; const { error } = await M.sb.from('school_members').delete().eq('id', b.dataset.rm); if (error) return M.toast(error.message, 'er'); M.toast('تمت الإزالة'); M.permissionsPage(c, M.routeToken, q); });
  };

  /* ---------- Activity log ---------- */
  M.logsPage = async function (c, token, q) {
    const sid = M.sid();
    const page = M.pageOf(q), from = (page - 1) * M.PER, to = from + M.PER - 1;
    const l = await M.sb.from('activity_logs').select('id,created_at,actor_id,action,entity,details', { count: 'exact' }).eq('school_id', sid).order('created_at', { ascending: false }).range(from, to);
    if (token !== M.routeToken) return; try { must(l); } catch (e) { c.innerHTML = M.errBox(e); return; }
    const rows = l.data || [], total = l.count || 0;
    const ids = [...new Set(rows.map(x => x.actor_id).filter(Boolean))]; const p = ids.length ? (await M.sb.from('profiles').select('id,full_name,email').in('id', ids)).data || [] : []; const pm = Object.fromEntries(p.map(x => [x.id, x]));
    c.innerHTML = `<div class="bar"><h2>سجل النشاطات</h2><span class="sp"></span><span class="muted">${total} عملية</span></div>` + (rows.length ? `<div class="tw"><table><tr><th>الوقت</th><th>المنفذ</th><th>العملية</th><th>النوع</th><th>التفاصيل</th></tr>${rows.map(x => `<tr><td class="muted" style="white-space:nowrap">${esc(M.fmtDT(x.created_at))}</td><td>${esc(pm[x.actor_id]?.full_name || pm[x.actor_id]?.email || (x.actor_id ? '-' : 'النظام'))}</td><td><span class="badge ${x.action === 'DELETE' ? 'er' : x.action === 'INSERT' || x.action === 'CREATE_ACCOUNT' ? 'ok' : ''}">${esc(M.ACTIONS[x.action] || x.action)}</span></td><td>${esc(M.ENT[x.entity] || x.entity)}</td><td>${esc(x.details?.label || '')}</td></tr>`).join('')}</table></div>` : M.empty('📝', 'لا توجد نشاطات مسجلة')) + '<div id="logpg"></div>';
    M.pager($('#logpg', c), page, total, pg => M.logsPage(c, M.routeToken, new URLSearchParams({ p: String(pg) })));
  };

  /* ---------- Settings ---------- */
  M.settingsPage = async function (c) {
    const s = M.state.school;
    c.innerHTML = `<div class="card" style="max-width:720px"><form id="sf" novalidate>
      ${M.field('اسم المدرسة *', `<input class="i" name="name" maxlength="120" required value="${esc(s.name)}">`)}${M.field('الوصف المختصر', `<input class="i" name="tagline" maxlength="200" value="${esc(s.tagline)}">`)}
      ${M.field('العنوان', `<input class="i" name="address" maxlength="300" value="${esc(s.address)}">`)}
      <div class="grid2"><div>${M.field('هاتف المدرسة', `<input class="i" name="contact_phone" dir="ltr" value="${esc(s.contact_phone)}">`)}</div><div>${M.field('واتساب (أرقام فقط مع كود الدولة)', `<input class="i" name="whatsapp" dir="ltr" placeholder="2010xxxxxxxx" value="${esc(s.whatsapp)}">`)}</div></div>
      ${M.field('البريد الإلكتروني للمدرسة', `<input class="i" type="email" name="contact_email" dir="ltr" value="${esc(s.contact_email)}">`)}
      ${M.field('شعار المدرسة (PNG/JPG/WebP حتى 5MB)', '<input class="i" type="file" name="logo" accept="image/jpeg,image/png,image/webp">')}
      ${s.logo_url ? `<p>${M.logoHtml()} <label><input type="checkbox" name="rmlogo"> إزالة الشعار</label></p>` : ''}
      <div class="grid2"><div>${M.field('لون المدرسة الأساسي', `<input class="i" type="color" name="theme_color" value="${esc(s.theme_color || '#2540a0')}" style="height:44px">`)}</div><div>${M.field('رابط المدرسة (slug)', `<input class="i" dir="ltr" value="?school=${esc(s.slug)}" readonly>`)}</div></div>
      <div class="err" id="se"></div><button class="btn" type="submit">حفظ الإعدادات</button></form></div>`;
    $('#sf', c).onsubmit = async e => {
      e.preventDefault(); const f = e.target, err = $('#se', c), btn = $('button', f); err.textContent = ''; btn.disabled = true;
      try {
        const v = n => f[n].value.trim(); if (v('name').length < 2) throw new Error('اسم المدرسة مطلوب');
        if (v('contact_phone') && !phoneOk(v('contact_phone'))) throw new Error('هاتف غير صحيح'); if (v('whatsapp') && !/^[0-9]{8,15}$/.test(v('whatsapp'))) throw new Error('واتساب: أرقام فقط (8 إلى 15)');
        if (v('contact_email') && !emailOk(v('contact_email'))) throw new Error('بريد غير صحيح');
        let logo_url = s.logo_url; if (f.rmlogo?.checked) logo_url = null;
        const file = f.logo.files[0];
        if (file) { if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5242880) throw new Error('الشعار: صورة JPG/PNG/WebP حتى 5MB'); const ext = file.type.split('/')[1].replace('jpeg', 'jpg'); const path = `${s.id}/logo-${Date.now()}.${ext}`; const up = await M.sb.storage.from('school-media').upload(path, file, { contentType: file.type }); if (up.error) throw new Error(up.error.message); logo_url = M.sb.storage.from('school-media').getPublicUrl(path).data.publicUrl; }
        must(await M.sb.from('schools').update({ name: v('name'), tagline: v('tagline') || null, address: v('address') || null, contact_phone: v('contact_phone') || null, whatsapp: v('whatsapp') || null, contact_email: v('contact_email') || null, logo_url, theme_color: f.theme_color.value }).eq('id', s.id));
        await M.loadContext(); M.toast('تم حفظ الإعدادات'); M.route();
      } catch (ex) { err.textContent = ex.message; }
      btn.disabled = false;
    };
  };
})();

/* ====================== EXAM SEAT NUMBERS ====================== */
M.seatsPage = async function (c, token) {
  const { esc, $, $$ } = M;
  const sid = M.sid();
  const DEFAULT_TERM = 'امتحانات الفصل الدراسي الأول 2026/2027';
  let term = DEFAULT_TERM, rows = [], published = false, classes = [], students = [];

  c.innerHTML = `<div class="bar" style="flex-wrap:wrap;gap:8px">
    <input class="i" id="term" style="max-width:320px" value="${esc(DEFAULT_TERM)}" placeholder="اسم الدورة / الامتحان">
    <button class="btn sec" id="load">${M.icon('search')} تحميل</button>
    <button class="btn sec" id="auto">${M.icon('exam')} توزيع تلقائي</button>
    <button class="btn" id="save">${M.icon('check')} حفظ التغييرات</button>
    <button class="btn sec" id="pub"></button>
    <span class="muted" id="pstate"></span></div>
    <div id="seatBody" style="margin-top:14px">${M.skeleton(3)}</div>`;

  const load = async () => {
    term = $('#term', c).value.trim() || DEFAULT_TERM;
    const [cl, st, se] = await Promise.all([
      M.sb.from('classes').select('id,name,grade').eq('school_id', sid).order('name'),
      M.sb.from('students').select('id,full_name,student_code,class_id').eq('school_id', sid).eq('status', 'active').order('full_name'),
      M.sb.from('exam_seats').select('*').eq('school_id', sid).eq('term', term)]);
    if (token !== M.routeToken) return;
    classes = cl.data || []; students = st.data || []; rows = se.data || [];
    published = rows.length > 0 && rows.every(r => r.published);
    render();
  };

  const seatOf = id => { const r = rows.find(x => x.student_id === id); return r ? { n: r.seat_number, room: r.room || '' } : { n: '', room: '' }; };

  const render = () => {
    const body = $('#seatBody', c); if (!body) return;
    $('#pub', c).textContent = published ? 'إلغاء النشر' : 'نشر الأرقام لأولياء الأمور';
    $('#pstate', c).textContent = rows.length ? (published ? 'منشورة حاليًا لأولياء الأمور' : 'محفوظة وغير منشورة') : 'لم تُسجَّل أرقام لهذه الدورة بعد';
    if (!students.length) { body.innerHTML = M.empty('🪑', 'لا يوجد طلاب نشطون'); return; }
    const noClass = students.filter(s => !s.class_id);
    const sect = (title, list) => list.length ? `<div class="card" style="margin-bottom:14px"><h3 style="margin-bottom:10px">${esc(title)} <span class="muted">(${list.length})</span></h3>
      <div class="tbl"><table><thead><tr><th>الطالب</th><th>الكود</th><th style="width:110px">رقم الجلوس</th><th style="width:130px">اللجنة</th></tr></thead><tbody>
      ${list.map(s => { const v = seatOf(s.id); return `<tr><td><b>${esc(s.full_name)}</b></td><td class="muted">${esc(s.student_code || '—')}</td>
        <td><input class="i seat-n" data-sid="${s.id}" type="number" min="1" style="width:90px" value="${v.n}"></td>
        <td><input class="i seat-r" data-sid="${s.id}" style="width:110px" value="${esc(v.room)}" placeholder="لجنة"></td></tr>`; }).join('')}
      </tbody></table></div></div>` : '';
    body.innerHTML = classes.map(k => sect(`${k.name}${k.grade ? ' • ' + k.grade : ''}`, students.filter(s => s.class_id === k.id))).join('') + sect('بدون فصل', noClass);
  };

  $('#load', c).onclick = () => load().catch(e => M.toast(e.message, 'er'));

  $('#auto', c).onclick = () => {
    let n = 1;
    const order = [...classes.map(k => students.filter(s => s.class_id === k.id)), students.filter(s => !s.class_id)];
    order.forEach(list => list.forEach((s, i) => {
      const r = rows.find(x => x.student_id === s.id);
      const seat = { student_id: s.id, seat_number: n, room: (r && r.room) || ('لجنة ' + (Math.floor((n - 1) / 20) + 1)) };
      if (r) { r.seat_number = n; r.room = seat.room; } else rows.push(seat);
      n++;
    }));
    render();
    M.toast('تم التوزيع التلقائي — راجع ثم احفظ', 'ok');
  };

  $('#save', c).onclick = async () => {
    try {
      const cur = new Map();
      $$('.seat-n', c).forEach(i => cur.set(i.dataset.sid, { n: parseInt(i.value, 10) || null, room: '' }));
      $$('.seat-r', c).forEach(i => { const o = cur.get(i.dataset.sid); if (o) o.room = i.value.trim(); });
      const payload = [...cur.entries()].filter(([, v]) => v.n).map(([student_id, v]) => ({
        school_id: sid, student_id, term, seat_number: v.n, room: v.room || null,
        published: rows.find(r => r.student_id === student_id)?.published || false }));
      if (!payload.length) return M.toast('لا توجد أرقام للحفظ', 'er');
      const { error } = await M.sb.from('exam_seats').upsert(payload, { onConflict: 'school_id,term,student_id' });
      if (error) throw error;
      await load();
      M.toast('تم حفظ أرقام الجلوس', 'ok');
    } catch (e) { M.toast(e.message, 'er'); }
  };

  $('#pub', c).onclick = async () => {
    try {
      const { error } = await M.sb.from('exam_seats').update({ published: !published, updated_at: new Date().toISOString() }).eq('school_id', sid).eq('term', term);
      if (error) throw error;
      await load();
      M.toast(!published ? 'تم النشر — أولياء الأمور يرون الأرقام الآن' : 'تم إلغاء النشر', 'ok');
    } catch (e) { M.toast(e.message, 'er'); }
  };

  await load();
};

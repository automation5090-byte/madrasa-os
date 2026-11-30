/* MADRASA OS: bulk import of students and parents with generated parent accounts. */
(function () {
  const { esc, $ } = M;
  const BATCH = 20, PAR = 4;
  const HDR = { student_name: ['اسم الطالب', 'الطالب', 'student', 'student_name', 'name'], student_code: ['كود الطالب', 'الكود', 'رقم الطالب', 'student_code', 'code', 'id'], class_name: ['الفصل', 'الصف', 'class', 'grade', 'class_name'], parent_name: ['اسم ولي الأمر', 'ولي الأمر', 'parent', 'parent_name'], parent_phone: ['هاتف ولي الأمر', 'الهاتف', 'رقم الهاتف', 'موبايل', 'phone', 'parent_phone', 'mobile'], relation: ['صلة القرابة', 'القرابة', 'relation'] };
  const REL = { 'أب': 'father', 'والد': 'father', 'father': 'father', 'أم': 'mother', 'ام': 'mother', 'والدة': 'mother', 'mother': 'mother', 'وصي': 'guardian', 'guardian': 'guardian', 'اخر': 'other', 'آخر': 'other', 'other': 'other' };
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const norm = s => String(s ?? '').replace(/[٠-٩]/g, d => AR.indexOf(d)).trim();
  const parseCSV = t => { const rows = []; let r = [], f = '', q = false; const d = t.indexOf('\t') >= 0 ? '\t' : (t.split('\n')[0].split(';').length > t.split('\n')[0].split(',').length ? ';' : ',');
    for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; } else if (ch === '"') q = true; else if (ch === d) { r.push(f); f = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; r.push(f); f = ''; if (r.some(x => x.trim())) rows.push(r); r = []; } else f += ch; }
    r.push(f); if (r.some(x => x.trim())) rows.push(r); return rows; };
  const csvOut = rows => '\ufeff' + rows.map(r => r.map(x => '"' + String(x ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const download = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
  const TEMPLATE = 'اسم الطالب,كود الطالب,الفصل,اسم ولي الأمر,هاتف ولي الأمر,صلة القرابة\nأحمد محمد علي,1001,1/أ,محمد علي حسن,01012345678,أب\nمريم محمد علي,1002,3/ب,محمد علي حسن,01012345678,أب\n';

  function toRows(text) {
    const t = parseCSV(text); if (t.length < 2) return { error: 'لا توجد صفوف. الصف الأول لازم يكون عناوين الأعمدة.' };
    const idx = {}; t[0].map(h => h.trim().toLowerCase()).forEach((h, i) => { for (const k in HDR) if (HDR[k].some(a => a.toLowerCase() === h)) idx[k] = i; });
    if (idx.student_name == null || idx.parent_name == null) return { error: 'لازم يوجد عمودان على الأقل: "اسم الطالب" و"اسم ولي الأمر".' };
    const rows = t.slice(1).map((r, i) => { const o = { row: i + 2 }; for (const k in idx) o[k] = norm(r[idx[k]]); o.relation = REL[(o.relation || '').toLowerCase()] || 'guardian'; return o; });
    const seen = new Map(); rows.forEach(r => { r.problems = []; if ((r.student_name || '').length < 2) r.problems.push('اسم الطالب ناقص'); if ((r.parent_name || '').length < 2) r.problems.push('اسم ولي الأمر ناقص');
      if (r.parent_phone && !/^\+?[0-9]{6,15}$/.test(r.parent_phone.replace(/[\s-]/g, ''))) r.problems.push('رقم الهاتف غير صالح'); else r.parent_phone = (r.parent_phone || '').replace(/[\s-]/g, '');
      if (r.student_code) { if (seen.has(r.student_code)) r.problems.push('كود مكرر مع صف ' + seen.get(r.student_code)); else seen.set(r.student_code, r.row); } });
    return { rows };
  }

  M.importPage = async function (c, token) {
    c.innerHTML = `<div class="ph"><h2>استيراد الطلاب وأولياء الأمور</h2></div>
    <div class="card" style="padding:16px;margin-bottom:12px"><p>ارفع ملف CSV (يمكن حفظ Excel كـ CSV) أو الصق الجدول من Excel. كل صف = طالب. الأخوة ذوو نفس رقم الهاتف يشتركون في حساب ولي أمر واحد.</p>
    <p class="muted">الأعمدة: اسم الطالب، كود الطالب (اختياري)، الفصل، اسم ولي الأمر، هاتف ولي الأمر، صلة القرابة (أب/أم/وصي).</p>
    <p class="muted">يتم توليد بريد دخول وكلمة مرور عشوائية لكل ولي أمر. البريد المولّد ليس صندوق بريد حقيقي، فنسيان كلمة المرور يعالجه المدير بإعادة إصدارها.</p>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0"><button class="btn gr" id="tpl">تحميل نموذج</button><input type="file" id="fl" accept=".csv,.txt,.tsv"></div>
    <textarea class="i" id="tx" rows="7" dir="auto" placeholder="أو الصق هنا..."></textarea>
    <div style="margin-top:10px"><button class="btn" id="chk">معاينة وفحص</button></div></div><div id="pv"></div>`;
    $('#tpl', c).onclick = () => download('نموذج-استيراد.csv', '\ufeff' + TEMPLATE);
    $('#fl', c).onchange = async e => { const f = e.target.files[0]; if (f) $('#tx', c).value = await f.text(); };
    $('#chk', c).onclick = () => {
      const r = toRows($('#tx', c).value); const pv = $('#pv', c);
      if (r.error) { pv.innerHTML = `<div class="card" style="padding:14px;color:#b3261e">${esc(r.error)}</div>`; return; }
      const bad = r.rows.filter(x => x.problems.length), good = r.rows.filter(x => !x.problems.length);
      const parents = new Set(good.map(x => x.parent_phone || 'n:' + x.parent_name));
      pv.innerHTML = `<div class="card" style="padding:14px"><p><b>${good.length}</b> صف سليم، <b>${bad.length}</b> به أخطاء. سيتم إنشاء حسابات لحوالي <b>${parents.size}</b> ولي أمر.</p>
      ${bad.length ? `<div class="tw"><table><tr><th>صف</th><th>الطالب</th><th>المشكلة</th></tr>${bad.slice(0, 50).map(x => `<tr><td>${x.row}</td><td>${esc(x.student_name)}</td><td>${esc(x.problems.join('، '))}</td></tr>`).join('')}</table></div>` : ''}
      <div class="tw" style="max-height:260px;overflow:auto"><table><tr><th>الطالب</th><th>الفصل</th><th>ولي الأمر</th><th>الهاتف</th></tr>${good.slice(0, 30).map(x => `<tr><td>${esc(x.student_name)}</td><td>${esc(x.class_name)}</td><td>${esc(x.parent_name)}</td><td dir="ltr">${esc(x.parent_phone)}</td></tr>`).join('')}</table></div>
      ${good.length ? `<div style="margin-top:10px"><button class="btn" id="go">بدء الاستيراد (${good.length} صف)</button></div>` : ''}<div id="pg"></div></div>`;
      const go = $('#go', c); if (go) go.onclick = () => run(good, bad);
    };
    async function run(good, bad) {
      $('#go', c).disabled = true; const pg = $('#pg', c);
      const batches = []; for (let i = 0; i < good.length; i += BATCH) batches.push(good.slice(i, i + BATCH));
      const out = [], errs = bad.map(x => ({ row: x.row, student: x.student_name, error: x.problems.join('، ') })); let done = 0, next = 0, accounts = 0, fatal = null;
      const upd = () => { pg.innerHTML = `<div style="margin:12px 0"><div style="background:#e8ecf4;border-radius:8px;height:14px"><div style="background:var(--brand,#1f4fa3);height:14px;border-radius:8px;width:${Math.round(done / good.length * 100)}%"></div></div><p class="muted">${done} / ${good.length}، حسابات جديدة: ${accounts}</p></div>`; }; upd();
      async function worker() { while (next < batches.length && !fatal) { const b = batches[next++]; try {
        const { data: { session } } = await M.sb.auth.getSession();
        const res = await fetch(`${M.cfg.supabaseUrl}/functions/v1/bulk-import`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token, apikey: M.cfg.supabaseAnonKey }, body: JSON.stringify({ school_id: M.sid(), rows: b.map(({ problems, ...x }) => x) }) });
        const j = await res.json().catch(() => ({})); if (!res.ok || !j.ok) { if (res.status === 403 || res.status === 401) fatal = 'ليست لديك صلاحية أو انتهت الجلسة'; throw new Error(j.error || 'فشل الطلب'); }
        accounts += j.created_accounts; j.results.forEach(r => (r.status === 'ok' ? out : errs).push(r));
      } catch (e) { b.forEach(x => errs.push({ row: x.row, student: x.student_name, error: e.message })); } done += b.length; upd(); } }
      await Promise.all(Array.from({ length: PAR }, worker));
      const creds = out.filter(r => r.password);
      pg.innerHTML += `<div class="card" style="padding:14px;background:#f4f9f4"><p><b>انتهى.</b> نجح ${out.length} صف، فشل ${errs.length}، حسابات أولياء أمور جديدة ${creds.length}.</p>
      <p style="color:#b3261e">ملف بيانات الدخول يحتوي كلمات مرور ولا يمكن استرجاعها لاحقًا. حمّله الآن وسلّمه بطريقة آمنة.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap">${creds.length ? '<button class="btn" id="dl">تحميل بيانات الدخول (CSV)</button>' : ''}${errs.length ? '<button class="btn gr" id="de">تحميل الأخطاء</button>' : ''}</div></div>`;
      const kids = {}; out.forEach(r => { if (r.email) (kids[r.email] ||= []).push(r.student); });
      if (creds.length) $('#dl', c).onclick = () => download('بيانات-دخول-أولياء-الأمور.csv', csvOut([['ولي الأمر', 'البريد', 'كلمة المرور المؤقتة', 'الأبناء'], ...creds.map(r => [r.parent, r.email, r.password, (kids[r.email] || []).join(' / ')])]));
      if (errs.length) $('#de', c).onclick = () => download('أخطاء-الاستيراد.csv', csvOut([['صف', 'الطالب', 'المشكلة'], ...errs.map(r => [r.row, r.student, r.error])]));
    }
  };
})();

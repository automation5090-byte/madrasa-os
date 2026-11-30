'use strict';
/* Public pages: school home, public calendar, login. */
(function () {
  const { esc, $, $$ } = M;

  const SECS = [['', 'الرئيسية'], ['#/s/news', 'الأخبار والإعلانات'], ['#/s/decisions', 'القرارات'], ['#/calendar', 'التقويم'], ['#/s/exams', 'الامتحانات'], ['#/s/trips', 'الرحلات'], ['#/s/tablet', 'التابلت والأوراق'], ['#/s/contact', 'تواصل معنا']];
  const navLinks = () => { const cur = location.hash || '#/'; return SECS.map(([h, t]) => { const href = h || '#/'; return `<a href="${href}" class="${(cur === href || (!h && (cur === '' || cur === '#' || cur === '#/'))) ? 'on' : ''}">${t}</a>`; }).join(''); };
  M.wirePubMenu = root => { const b = $('#pubBurger', root), m = $('#pubMenu', root); if (!b) return; b.onclick = () => { const o = m.classList.toggle('open'); b.setAttribute('aria-expanded', o); }; $$('a', m).forEach(a => a.addEventListener('click', () => m.classList.remove('open'))); };
  M.publicHeader = () => {
    const s = M.state.school, r = M.role();
    const dash = r ? (M.isManager(r) ? '#/admin/home' : '#/portal') : null;
    return `<header class="pub-top"><div class="pub-bar">
      <a class="brand" href="#/">${M.logoHtml()}<span>${esc(s?.name || 'مدرستي')}</span></a>
      <nav class="pub-nav">${navLinks()}</nav>
      <div class="pub-btns">${dash ? `<a class="btn" href="${dash}">لوحتي</a>` : `<a class="btn" href="#/login/parent">دخول ولي الأمر</a><a class="btn sec" href="#/login/staff">دخول الموظفين</a>`}</div>
      <button class="pub-burger" id="pubBurger" aria-label="القائمة" aria-expanded="false"><span></span><span></span><span></span></button></div>
    <div class="pub-menu" id="pubMenu">${navLinks()}<div class="pm-btns">${dash ? `<a class="btn" href="${dash}">لوحتي</a>` : `<a class="btn" href="#/login/parent">دخول ولي الأمر</a><a class="btn sec" href="#/login/staff">دخول الموظفين</a>`}</div></div></header>`;
  };

  const newsCard = (a, pin) => `<article class="news ${pin ? 'pin' : ''}">${a.image_url ? `<img src="${esc(a.image_url)}" alt="" loading="lazy">` : ''}
    <div class="b"><div class="muted" style="font-size:12px">${esc(M.fmtDate(a.publish_at || a.created_at))} • ${esc(M.ACAT[a.category])}${a.pinned ? ' • مثبت' : ''}</div>
    <h3>${esc(a.title)}</h3><p>${esc(a.body)}</p></div></article>`;
  const evRow = e => { const d = new Date(e.starts_at); return `<div class="evrow"><div class="evdate"><b>${d.getDate()}</b><small>${d.toLocaleDateString('ar-EG', { month: 'short' })}</small></div>
    <div><b>${esc(e.title)}</b><div class="muted" style="font-size:13px">${esc(M.ECAT[e.category])}${e.all_day ? '' : ' • ' + esc(M.fmtTime(e.starts_at))}${e.location ? ' • ' + esc(e.location) : ''}</div></div></div>`; };
  const sec = (id, title, inner) => `<section id="${id}"><div class="sec-h"><h2>${title}</h2></div>${inner}</section>`;

  M.homePage = async function (root, token, only) {
    const s = M.state.school;
    if (!s) { root.innerHTML = M.publicHeader() + `<div class="wrap">${M.empty('🏫', 'لم يتم إعداد مدرسة بعد', 'يتم إنشاء المدرسة الأولى أثناء الإعداد الأولي.')}</div>`; return; }
    root.innerHTML = M.publicHeader() + `<div class="wrap" style="padding-top:24px">${M.skeleton(5)}</div>`;
    const [a, e] = await Promise.all([
      M.sb.from('announcements').select('*').eq('school_id', s.id).eq('audience', 'public').eq('status', 'published').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(60),
      M.sb.from('calendar_events').select('*').eq('school_id', s.id).eq('audience', 'public').gte('starts_at', new Date(Date.now() - 864e5).toISOString()).order('starts_at').limit(60)
    ]);
    if (token !== M.routeToken) return;
    if (a.error || e.error) { root.innerHTML = M.publicHeader() + `<div class="wrap">${M.errBox(a.error || e.error)}</div>`; return; }
    const ann = a.data.filter(M.visibleNow); const ev = e.data;
    const by = c => ann.filter(x => c.includes(x.category));
    const news = by(['news']), dec = by(['decision']), tab = by(['tablet', 'documents', 'announcement']);
    const evBy = c => ev.filter(x => c.includes(x.category));
    const cards = (l, emptyMsg) => l.length ? `<div class="cards">${l.slice(0, 8).map((x, i) => newsCard(x, i === 0 && x.pinned)).join('')}</div>` : M.empty('📰', emptyMsg);
    const evs = (l, emptyMsg) => l.length ? l.slice(0, 6).map(evRow).join('') : M.empty('🗓', emptyMsg);
    const ticker = ann.slice(0, 8).map(x => esc(x.title)).join('  ●  ');
    const contact = sec('contact', 'التواصل مع المدرسة', `<div class="contact">
          ${s.contact_phone ? `<div class="card"><b>📞 الهاتف</b><a href="tel:${esc(s.contact_phone)}">${esc(s.contact_phone)}</a></div>` : ''}
          ${s.whatsapp ? `<div class="card"><b>💬 واتساب</b><a href="https://wa.me/${esc(s.whatsapp)}" target="_blank" rel="noopener">راسلنا على واتساب</a></div>` : ''}
          ${s.contact_email ? `<div class="card"><b>✉️ البريد</b><a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a></div>` : ''}
          ${s.address ? `<div class="card"><b>📍 العنوان</b><span>${esc(s.address)}</span></div>` : ''}
          ${!(s.contact_phone || s.whatsapp || s.contact_email || s.address) ? M.empty('☎️', 'لم تتم إضافة بيانات التواصل بعد') : ''}</div>`);
    const pageBody = id => {
      if (id === 'news') return sec('news', 'الأخبار والإعلانات', cards(news, 'لا توجد أخبار منشورة حاليًا'));
      if (id === 'decisions') return sec('decisions', 'أحدث القرارات', cards(dec, 'لا توجد قرارات منشورة حاليًا'));
      if (id === 'exams') return sec('exams', 'مواعيد الامتحانات والتقييمات', evs(evBy(['exam', 'assessment']), 'لا توجد امتحانات مجدولة'));
      if (id === 'trips') return sec('trips', 'الرحلات والفعاليات', evs(evBy(['trip', 'event']), 'لا توجد رحلات أو فعاليات'));
      if (id === 'tablet') return sec('tablet', 'تسليم التابلت والأوراق المطلوبة', evs(evBy(['tablet', 'documents']), 'لا توجد مواعيد تسليم') + (tab.length ? `<div class="cards" style="margin-top:10px">${tab.slice(0, 4).map(x => newsCard(x)).join('')}</div>` : ''));
      if (id === 'contact') return contact;
      const tiles = SECS.slice(1).map(([h, t]) => `<a class="tile" href="${h}">${t}</a>`).join('');
      return `<div class="tiles">${tiles}</div>` + sec('news', 'آخر الأخبار', `<div class="cards">${news.slice(0, 3).map((x, i) => newsCard(x, i === 0 && x.pinned)).join('') || M.empty('📰', 'لا توجد أخبار منشورة حاليًا')}</div><a class="btn sec sm" href="#/s/news">كل الأخبار</a>`) +
        sec('upcoming', 'الأحداث القادمة', evs(ev.slice(0, 4), 'لا توجد أحداث قادمة') + '<a class="btn sec sm" href="#/calendar">عرض التقويم الكامل</a>');
    };
    root.innerHTML = M.publicHeader() + `
      ${ticker ? `<div class="ticker"><div class="ticker-in"><span class="ticker-lbl">شريط الأخبار</span><div class="ticker-run"><span>${ticker}</span></div></div></div>` : ''}
      ${only ? '' : `<div class="hero"><h1>${esc(s.name)}</h1><p class="muted">${esc(s.tagline || 'نظام الإدارة والتواصل المدرسي الذكي')}</p></div>`}
      <main class="wrap" style="${only ? 'padding-top:24px' : ''}">
        ${pageBody(only)}
      </main><footer class="foot">© ${new Date().getFullYear()} ${esc(s.name)} • مدرستي MADRASA OS</footer>`;
    M.wirePubMenu(root);
  };

  M.publicCalendar = async function (root, token) {
    root.innerHTML = M.publicHeader() + `<main class="wrap" style="padding-top:24px"><div class="sec-h"><h2>التقويم المدرسي</h2><a class="btn sec sm" href="#/">الرئيسية</a></div><div id="calbox"></div></main>`;
    M.wirePubMenu(root);
    if (!M.state.school) return;
    await M.calendarPage($('#calbox', root), { cats: null, canEdit: false, publicOnly: true });
  };

  M.loginPage = function (root, type) {
    const parent = type === 'parent';
    root.innerHTML = `<div class="auth"><div class="card">
      <a class="brand" href="#/" style="color:var(--tx);margin-bottom:10px">${M.logoHtml()}<span>${esc(M.state.school?.name || 'مدرستي')}</span></a>
      <h2>${parent ? 'دخول ولي الأمر' : 'دخول الموظفين'}</h2><p class="muted" style="margin:4px 0 0">${parent ? 'ادخل ببيانات الحساب التي سلمتها لك المدرسة.' : 'للموظفين والمسؤولين المصرح لهم فقط.'}</p>
      <form id="lf" novalidate>
        ${M.field('البريد الإلكتروني', '<input class="i" type="email" name="email" autocomplete="username" required dir="ltr">')}
        ${M.field('كلمة المرور', '<input class="i" type="password" name="password" autocomplete="current-password" required dir="ltr">')}
        <div class="err" id="le"></div>
        <button class="btn" style="width:100%;justify-content:center;margin-top:8px" type="submit">دخول</button>
      </form>
      <p style="margin-top:16px;font-size:14px"><a href="#/${parent ? 'login/staff' : 'login/parent'}">${parent ? 'دخول الموظفين' : 'دخول ولي الأمر'}</a> • <a href="#/">العودة للرئيسية</a></p>
      <p class="muted" style="font-size:12px">لا يوجد تسجيل ذاتي. تُنشأ الحسابات بواسطة إدارة المدرسة فقط.</p></div></div>`;
    $('#lf').onsubmit = async e => {
      e.preventDefault(); const f = e.target, err = $('#le'), btn = $('button', f); err.textContent = '';
      const email = f.email.value.trim(), pw = f.password.value;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err.textContent = 'اكتب بريدًا إلكترونيًا صحيحًا';
      if (pw.length < 6) return err.textContent = 'كلمة المرور قصيرة جدًا';
      btn.disabled = true; btn.textContent = 'جاري الدخول...';
      const { error } = await M.sb.auth.signInWithPassword({ email, password: pw });
      if (error) { err.textContent = 'بيانات الدخول غير صحيحة'; btn.disabled = false; btn.textContent = 'دخول'; return; }
      await M.loadContext(); const r = M.role();
      if (!r || (parent && r !== 'parent') || (!parent && r === 'parent')) {
        await M.sb.auth.signOut(); await M.loadContext();
        err.textContent = !r ? 'هذا الحساب غير مرتبط بأي مدرسة' : (parent ? 'هذا حساب موظف. استخدم دخول الموظفين.' : 'هذا حساب ولي أمر. استخدم دخول ولي الأمر.');
        btn.disabled = false; btn.textContent = 'دخول'; return;
      }
      if (M.isAdmin(r)) { await M.loadContext(); return M.mfaGate(root, async () => { await M.loadContext(); location.hash = '#/admin/home'; }); }
      location.hash = M.isManager(r) ? '#/admin/home' : '#/portal';
    };
  };

  /* ---------- MFA gate for admin roles (super_admin / school_admin) ---------- */
  M.mfaGate = function (root, done) {
    root.innerHTML = `<div class="auth"><div class="card"><h2>التحقق بخطوتين</h2><div id="mfaBox">${M.skeleton(2)}</div></div></div>`;
    const box = $('#mfaBox', root);
    const setErr = m => { const e = $('#mfaErr', box); if (e) e.textContent = m || ''; };
    const codeForm = (btn) => `<form id="mfaF" novalidate><input class="i" name="code" inputmode="numeric" autocomplete="one-time-code" dir="ltr" maxlength="6" style="text-align:center;letter-spacing:6px;font-size:22px">
      <div class="err" id="mfaErr"></div><button class="btn" type="submit" style="width:100%;justify-content:center;margin-top:8px">${btn}</button></form>
      <p style="font-size:13px;margin-top:12px"><a href="#" id="mfaOut">خروج واستخدام حساب آخر</a></p>`;
    const wireOut = () => { const o = $('#mfaOut', box); if (o) o.onclick = async e => { e.preventDefault(); await M.sb.auth.signOut(); await M.loadContext(); location.hash = '#/login/staff'; }; };
    const verify = async (factorId, code) => {
      const { data: ch, error: ce } = await M.sb.auth.mfa.challenge({ factorId });
      if (ce) return ce.message;
      const { error: ve } = await M.sb.auth.mfa.verify({ factorId, challengeId: ch.id, code });
      return ve ? 'الكود غير صحيح، حاول مرة أخرى' : null;
    };
    (async () => {
      const lvl = await M.sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (lvl.error) throw lvl.error;
      if (lvl.data?.currentLevel === 'aal2') return done();
      const { data: fs } = await M.sb.auth.mfa.listFactors();
      const f = (fs?.totp || []).find(x => x.status === 'verified');
      if (f && lvl.data?.nextLevel === 'aal2') {
        box.innerHTML = `<p class="muted">افتح تطبيق المصادقة واكتب الكود المكوّن من 6 أرقام.</p>` + codeForm('تأكيد');
        wireOut();
        $('#mfaF', box).onsubmit = async e => {
          e.preventDefault(); setErr('');
          const er = await verify(f.id, e.target.code.value.trim());
          if (er) return setErr(er);
          done();
        };
        return;
      }
      let en = null, ee = null;
      for (let attempt = 0; attempt < 2 && !en; attempt++) {
        ({ data: en, error: ee } = await M.sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'MADRASA OS' }));
        if (!ee) break;
        en = null;
        if (/friendly|already exists/i.test(ee.message)) {
          // stale unverified factor from an abandoned enrollment: remove it, then retry
          const { data: lf } = await M.sb.auth.mfa.listFactors();
          for (const x of (lf?.totp || []).filter(x => x.status !== 'verified')) {
            await M.sb.auth.mfa.unenroll({ factorId: x.id }).catch(() => {});
          }
        } else break;
      }
      if (ee || !en) { box.innerHTML = `<div class="err">${esc(ee?.message || 'تعذر بدء التفعيل')}</div>`; return; }
      const rawQr = String(en.totp.qr_code || '');
      const svgMarkup = rawQr.startsWith('data:') ? rawQr.slice(rawQr.indexOf(',') + 1) : rawQr;
      const qrSrc = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgMarkup);
      box.innerHTML = `<p class="muted">حسابك مدير. قبل أول استخدام، فعّل التحقق بخطوتين:</p>
        <ol style="font-size:14px;margin:8px 20px;text-align:right"><li>افتح تطبيق مصادقة (مثل Google Authenticator).</li><li>امسح رمز QR أو أدخل المفتاح يدويًا.</li><li>اكتب الكود المكوّن من 6 أرقام.</li></ol>
        <div style="text-align:center;margin:10px 0"><img alt="QR" width="170" height="170" src="${qrSrc}"></div>
        <p class="muted" style="font-size:12px;direction:ltr;text-align:center;word-break:break-all">${esc(en.totp.secret)}</p>` + codeForm('تفعيل');
      wireOut();
      $('#mfaF', box).onsubmit = async e => {
        e.preventDefault(); setErr('');
        const er = await verify(en.id, e.target.code.value.trim());
        if (er) return setErr(er);
        M.toast('تم تفعيل التحقق بخطوتين');
        done();
      };
    })().catch(e => { box.innerHTML = M.errBox(e); });
  };
})();

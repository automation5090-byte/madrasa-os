'use strict';
/* MADRASA OS core: client, state, helpers, UI primitives. */
const M = window.M = {};
M.cfg = window.MADRASA_CONFIG;
M.sb = supabase.createClient(M.cfg.supabaseUrl, M.cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
M.state = { user: null, member: null, school: null, profile: null };

const esc = M.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
M.$ = (s, r = document) => r.querySelector(s);
M.$$ = (s, r = document) => [...r.querySelectorAll(s)];

M.ROLES = { super_admin: 'مدير النظام', school_admin: 'مدير المدرسة', student_affairs: 'شؤون الطلاب', deputy_principal: 'نائب المدير', admin_staff: 'موظف إداري', social_specialist: 'الأخصائي الاجتماعي', psychological_specialist: 'الأخصائي النفسي', parent: 'ولي أمر' };
M.AUD = { public: 'الجميع', parents: 'أولياء الأمور فقط', staff: 'موظفو المدرسة', class: 'فصل معين', parent: 'ولي أمر محدد' };
M.ACAT = { news: 'خبر', announcement: 'إعلان', decision: 'قرار', tablet: 'تسليم التابلت', documents: 'الأوراق المطلوبة' };
M.ECAT = { exam: 'امتحان', assessment: 'تقييم', trip: 'رحلة', meeting: 'اجتماع', tablet: 'تسليم التابلت', documents: 'تسليم الأوراق', admin: 'موعد إداري', holiday: 'إجازة', event: 'فعالية' };
M.ACTIONS = { INSERT: 'إضافة', UPDATE: 'تعديل', DELETE: 'حذف', CREATE_ACCOUNT: 'إنشاء حساب' };
M.ENT = { announcements: 'إعلان/خبر', calendar_events: 'حدث في التقويم', school_members: 'عضوية/صلاحية', students: 'طالب', parents: 'ولي أمر', classes: 'فصل', schools: 'إعدادات المدرسة', 'auth.users': 'حساب مستخدم' };

M.isManager = r => ['super_admin', 'school_admin', 'student_affairs', 'deputy_principal'].includes(r);
M.isMgmt = r => ['super_admin', 'school_admin', 'deputy_principal'].includes(r);
M.isAdmin = r => ['super_admin', 'school_admin'].includes(r);
M.isStaff = r => !!r && r !== 'parent';

M.fmtDate = d => d ? new Date(d).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
M.fmtTime = d => d ? new Date(d).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }) : '';
M.fmtDT = d => d ? M.fmtDate(d) + ' ' + M.fmtTime(d) : '';
M.fmtRange = e => {
  if (!e) return '';
  if (e.all_day) {
    const a = M.fmtDate(e.starts_at); const b = e.ends_at ? M.fmtDate(e.ends_at) : '';
    return b && b !== a ? a + ' إلى ' + b : a;
  }
  return M.fmtDT(e.starts_at) + (e.ends_at ? ' - ' + M.fmtTime(e.ends_at) : '');
};
M.toLocalInput = (iso, dateOnly) => {
  if (!iso) return '';
  const d = new Date(iso); const p = n => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return dateOnly ? day : `${day}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
M.fromLocalInput = v => v ? new Date(v.length === 10 ? v + 'T00:00' : v).toISOString() : null;
M.visibleNow = a => a.status === 'published' && (!a.publish_at || new Date(a.publish_at) <= new Date()) && (!a.expires_at || new Date(a.expires_at) > new Date());

const IC = {
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  chat: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  home: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z',
  news: 'M4 5h13v14H6a2 2 0 01-2-2zM17 8h3v9a2 2 0 01-2 2M7 9h7M7 13h7',
  megaphone: 'M3 11v3l12 5V6zM15 8a4 4 0 010 8M6 15l1 5h3l-1-4',
  cal: 'M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM4 10h16M8 3v4M16 3v4',
  exam: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
  trip: 'M4 17l3-9 4 3 5-6 4 12zM3 21h18',
  users: 'M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 19v-1a4 4 0 00-3-3.9M16 3.1a3.5 3.5 0 010 6.8',
  class: 'M3 9l9-5 9 5-9 5zM7 11.5V16c0 1.5 2.2 3 5 3s5-1.5 5-3v-4.5',
  student: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  parent: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20a6 6 0 0112 0M17 12a2.5 2.5 0 100-5M21 19a5 5 0 00-3-4.6',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',
  log: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1.5-2-3.4-2.4.8-1.8-1L14.5 4h-4l-.3 2.9-1.8 1-2.4-.8-2 3.4L5.9 12l-2 1.5 2 3.4 2.4-.8 1.8 1 .3 2.9h4l.3-2.9 1.8-1 2.4.8 2-3.4z',
  bell: 'M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4',
  plus: 'M12 5v14M5 12h14',
  menu: 'M4 6h16M4 12h16M4 18h16',
  out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9'
};
M.icon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[n] || IC.home}"/></svg>`;

M.toast = (msg, type = 'ok') => {
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t); setTimeout(() => t.remove(), type === 'er' ? 6000 : 3200);
};
M.modal = (title, bodyHtml, opts = {}) => {
  const ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = `<div class="md" role="dialog" aria-modal="true"><h2>${esc(title)}</h2><form novalidate>${bodyHtml}<div class="err" data-err></div>
    <div class="act">${opts.noSubmit ? '' : `<button class="btn" type="submit">${esc(opts.submit || 'حفظ')}</button>`}<button class="btn sec" type="button" data-close>${opts.noSubmit ? 'إغلاق' : 'إلغاء'}</button></div></form></div>`;
  document.body.appendChild(ov);
  const form = ov.querySelector('form');
  const api = { el: ov, form, close: () => ov.remove(), error: m => { ov.querySelector('[data-err]').textContent = m || ''; } };
  ov.addEventListener('mousedown', e => { if (e.target === ov && !opts.sticky) api.close(); });
  ov.querySelector('[data-close]').onclick = api.close;
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (!opts.onSubmit) return;
    const btn = form.querySelector('button[type=submit]'); btn && (btn.disabled = true); api.error('');
    try { await opts.onSubmit(new FormData(form), api); } catch (err) { api.error(err.message || 'حدث خطأ'); }
    btn && (btn.disabled = false);
  });
  return api;
};
M.confirm = msg => new Promise(res => {
  const m = M.modal('تأكيد', `<p>${esc(msg)}</p>`, { submit: 'نعم، تأكيد', onSubmit: (_, a) => { a.close(); res(true); } });
  m.el.querySelector('[data-close]').addEventListener('click', () => res(false)); m.el.addEventListener('mousedown', e => { if (e.target === m.el) res(false); });
});
M.empty = (icon, msg, sub = '') => `<div class="empty"><div class="em">${icon}</div><b>${esc(msg)}</b><div>${esc(sub)}</div></div>`;
M.skeleton = n => Array.from({ length: n || 3 }, () => '<div class="skel"></div>').join('');
M.errBox = e => `<div class="card" style="border-color:#f5c2c2;color:#991b1b">تعذر تحميل البيانات: ${esc(e?.message || e)}</div>`;
M.opt = (v, label, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(label)}</option>`;
M.field = (label, inner) => `<label class="f">${esc(label)}</label>${inner}`;

/* Session + school context */
M.loadContext = async () => {
  const { data: { session } } = await M.sb.auth.getSession();
  const s = M.state; s.user = session?.user || null; s.member = null; s.profile = null;
  if (s.user) {
    const { data: ms } = await M.sb.from('school_members').select('school_id, role').eq('user_id', s.user.id).eq('active', true);
    const want = new URLSearchParams(location.search).get('school');
    let pick = ms && ms[0];
    if (want && ms && ms.length > 1) { const { data: w } = await M.sb.from('schools').select('id').eq('slug', want).limit(1); const hit = w && w[0] && ms.find(x => x.school_id === w[0].id); if (hit) pick = hit; }
    s.member = pick || null;
    const { data: pr } = await M.sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    s.profile = pr;
  }
  let q = M.sb.from('schools').select('*');
  if (s.member) q = q.eq('id', s.member.school_id);
  else {
    const slug = new URLSearchParams(location.search).get('school') || M.cfg.schoolSlug;
    if (slug) q = q.eq('slug', slug); else q = q.order('created_at');
  }
  const { data: sc } = await q.limit(1);
  s.school = (sc && sc[0]) || null;
  M.applyBrand();
};
M.role = () => M.state.member?.role || null;
M.sid = () => M.state.school?.id;
M.logoHtml = (cls = '') => M.state.school?.logo_url
  ? `<img class="${cls}" src="${esc(M.state.school.logo_url)}" alt="شعار المدرسة">`
  : `<span class="logo-ph ${cls}">م</span>`;

// Per-school branding: name, logo and primary color come from the school row.
M.applyBrand = () => {
  const sc = M.state.school; if (!sc) return;
  document.title = sc.name + ' | MADRASA OS';
  const root = document.documentElement.style;
  if (sc.theme_color && /^#[0-9a-fA-F]{6}$/.test(sc.theme_color)) {
    const h = sc.theme_color, n = parseInt(h.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const mix = (k, t) => '#' + [r, g, b].map(v => Math.round(v * k + t * (1 - k)).toString(16).padStart(2, '0')).join('');
    root.setProperty('--pri', h); root.setProperty('--pri-d', mix(0.7, 0)); root.setProperty('--pri-l', mix(0.1, 255));
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', h);
  } else { ['--pri', '--pri-d', '--pri-l'].forEach(k => root.removeProperty(k)); }
};

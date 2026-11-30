'use strict';
/* Router + boot. Hash routes: #/ , #/calendar, #/login/(parent|staff), #/admin/<page>, #/portal[/<page>] */
(function () {
  const root = document.getElementById('app');
  M.routeToken = 0;
  const parse = () => { const h = location.hash.replace(/^#/, '') || '/'; const [path, qs] = h.split('?'); return { parts: path.split('/').filter(Boolean), q: new URLSearchParams(qs || '') }; };
  const forbidden = () => { root.innerHTML = `<div class="auth"><div class="card"><h2>غير مصرح</h2><p class="muted">ليست لديك صلاحية لفتح هذه الصفحة.</p><a class="btn" href="#/">الرئيسية</a></div></div>`; };

  M.route = async function () {
    const token = ++M.routeToken; const { parts, q } = parse(); const [a, b] = parts; const r = M.role();
    window.scrollTo(0, 0); M.sessionHooks();
    try {
      if (!a) return await M.homePage(root, token);
      if (a === 's') return await M.homePage(root, token, b || 'news');
      if (a === 'calendar') return await M.publicCalendar(root, token);
      if (a === 'login') { if (r) { location.hash = M.isManager(r) ? '#/admin/home' : '#/portal'; return; } return M.loginPage(root, b === 'staff' ? 'staff' : 'parent'); }
      if (a === 'admin') {
        if (!M.state.user) { location.hash = '#/login/staff'; return; }
        if (M.isAdmin(r)) {
          try {
            const lvl = await M.sb.auth.mfa.getAuthenticatorAssuranceLevel();
            if (!lvl.error && lvl.data?.currentLevel !== 'aal2') return M.mfaGate(root, async () => { await M.loadContext(); M.route(); });
          } catch (_) { /* if the check fails, let the DB enforcement decide */ }
        }
        const page = b || 'home'; const item = M.ADMIN_NAV.find(x => x[0] === page);
        if (!item || !M.canAccess(item[3], r)) return forbidden();
        const items = M.ADMIN_NAV.filter(x => M.canAccess(x[3], r));
        const c = M.shell(root, { base: 'admin', items, active: page, title: item[1] });
        const map = {
          home: () => M.dashboardPage(c, token), news: () => M.announcementsPage(c, 'news', token, q), announcements: () => M.announcementsPage(c, 'ann', token, q),
          calendar: () => M.calAdminPage(c, null, q), exams: () => M.calAdminPage(c, ['exam', 'assessment'], q), trips: () => M.calAdminPage(c, ['trip', 'event'], q),
          staff: () => M.staffPage(c, token, q), classes: () => M.classesPage(c, token, q), students: () => M.studentsPage(c, token, q), parents: () => M.parentsPage(c, token, q),
          desk: () => M.deskPage(c, token, q), chats: () => M.chatsAdminPage(c), codes: () => M.codesPage(c, token), tasks: () => M.tasksPage(c, token), dept: () => M.deptPage(c, token), reports: () => M.reportsPage(c, token), casepolicy: () => M.casePolicyPage(c, token), appts: () => M.apptsPage(c, token), search: () => M.searchPage(c, q, 'admin'), import: () => M.importPage(c, token), profile: () => M.profilePage(c), permissions: () => M.permissionsPage(c, token), logs: () => M.logsPage(c, token), settings: () => M.settingsPage(c)
        };
        return await map[page]();
      }
      if (a === 'portal') {
        if (!M.state.user || !r) { location.hash = '#/login/parent'; return; }
        if (M.isManager(r)) { location.hash = '#/admin/home'; return; }
        if (r === 'parent' && ['appts', 'profile', 'search'].includes(b)) return await M.parentExtra(root, b, token, q);
        if (r === 'parent') return await M.parentPortal(root, b, token);
        if (['cases', 'appts', 'tasks', 'profile', 'search'].includes(b)) return await M.staffExtra(root, b, token, q);
        if (b === 'chats') return await M.staffChatsPage(root, token);
        if (b === 'notifs') return await M.staffNotifs(root);
        return await M.portalPage(root, b, token);
      }
      location.hash = '#/';
    } catch (e) { if (token === M.routeToken) root.innerHTML = `<div class="wrap" style="padding-top:30px">${M.errBox(e)}</div>`; console.error(e); }
  };

  (async function boot() {
    try { await M.loadContext(); } catch (e) { console.error(e); }
    // NOTE: no awaited auth calls inside onAuthStateChange (supabase-js deadlocks); login/logout reload context themselves.
    window.addEventListener('hashchange', M.route);
    await M.route();
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  })();
})();

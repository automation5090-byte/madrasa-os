'use strict';
/* Interactive school calendar (month grid + upcoming list). Used by public page, admin and portal. */
(function () {
  const { esc, $, $$ } = M;
  const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
  const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

  M.eventForm = (e, cats, classes) => {
    const allDay = e ? e.all_day : true;
    return `
      ${M.field('عنوان الحدث *', `<input class="i" name="title" maxlength="200" required value="${esc(e?.title)}">`)}
      <div class="grid2">
        <div>${M.field('النوع *', `<select class="i" name="category">${cats.map(c => M.opt(c, M.ECAT[c], e?.category === c)).join('')}</select>`)}</div>
        <div>${M.field('الفئة المستهدفة *', `<select class="i" name="audience">${['public', 'parents', 'staff', 'class'].map(a => M.opt(a, M.AUD[a], (e?.audience || 'public') === a)).join('')}</select>`)}</div>
      </div>
      <div data-classbox class="${e?.audience === 'class' ? '' : 'hidden'}">${M.field('الفصل', `<select class="i" name="class_id"><option value="">اختر الفصل</option>${classes.map(c => M.opt(c.id, c.name + (c.grade ? ' - ' + c.grade : ''), e?.class_id === c.id)).join('')}</select>`)}</div>
      <label class="f"><input type="checkbox" name="all_day" ${allDay ? 'checked' : ''}> طوال اليوم</label>
      <div class="grid2">
        <div>${M.field('البداية *', `<input class="i" type="${allDay ? 'date' : 'datetime-local'}" name="starts_at" required value="${M.toLocalInput(e?.starts_at, allDay)}">`)}</div>
        <div>${M.field('النهاية', `<input class="i" type="${allDay ? 'date' : 'datetime-local'}" name="ends_at" value="${M.toLocalInput(e?.ends_at, allDay)}">`)}</div>
      </div>
      ${M.field('المكان', `<input class="i" name="location" maxlength="200" value="${esc(e?.location)}">`)}
      ${M.field('التفاصيل', `<textarea class="i" name="description" maxlength="5000">${esc(e?.description)}</textarea>`)}`;
  };
  M.wireEventForm = form => {
    const aud = form.audience, box = $('[data-classbox]', form), ad = form.all_day;
    aud.onchange = () => box.classList.toggle('hidden', aud.value !== 'class');
    ad.onchange = () => {
      ['starts_at', 'ends_at'].forEach(n => {
        const el = form[n]; const v = el.value; el.type = ad.checked ? 'date' : 'datetime-local';
        el.value = v ? (ad.checked ? v.slice(0, 10) : v.slice(0, 10) + 'T08:00') : '';
      });
    };
  };

  M.calendarPage = async function (box, o) {
    // o: {cats:[...]|null, canEdit, publicOnly, title}
    const now = new Date(); let cur = new Date(now.getFullYear(), now.getMonth(), 1);
    box.innerHTML = M.skeleton(4);
    let classes = [];
    const load = async () => {
      let q = M.sb.from('calendar_events').select('*').eq('school_id', M.sid()).order('starts_at').limit(1000);
      if (o.publicOnly) q = q.eq('audience', 'public');
      if (o.cats) q = q.in('category', o.cats);
      const { data, error } = await q; if (error) throw error; return data || [];
    };
    let events;
    try {
      events = await load();
      if (o.canEdit) { const { data } = await M.sb.from('classes').select('id,name,grade').eq('school_id', M.sid()).order('name'); classes = data || []; }
    } catch (e) { box.innerHTML = M.errBox(e); return; }
    const cats = o.cats || Object.keys(M.ECAT);

    const openForm = (e, presetDate) => {
      const ev = e || (presetDate ? { starts_at: presetDate, all_day: true, category: cats[0], audience: 'public' } : null);
      const m = M.modal(e ? 'تعديل حدث' : 'حدث جديد', M.eventForm(ev && e ? ev : ev, cats, classes), {
        onSubmit: async (fd, api) => {
          const title = (fd.get('title') || '').trim();
          if (title.length < 3) throw new Error('العنوان يجب ألا يقل عن 3 أحرف');
          const allDay = fd.get('all_day') === 'on';
          const s = M.fromLocalInput(fd.get('starts_at')); const en = M.fromLocalInput(fd.get('ends_at'));
          if (!s) throw new Error('حدد تاريخ البداية');
          if (en && new Date(en) < new Date(s)) throw new Error('تاريخ النهاية قبل البداية');
          const aud = fd.get('audience'); const cid = fd.get('class_id') || null;
          if (aud === 'class' && !cid) throw new Error('اختر الفصل المستهدف');
          const row = { school_id: M.sid(), title, description: fd.get('description') || '', category: fd.get('category'), audience: aud, class_id: aud === 'class' ? cid : null, all_day: allDay, starts_at: s, ends_at: en, location: (fd.get('location') || '').trim() || null };
          const r = e ? await M.sb.from('calendar_events').update(row).eq('id', e.id) : await M.sb.from('calendar_events').insert(row);
          if (r.error) throw new Error(r.error.message);
          api.close(); M.toast(e ? 'تم تعديل الحدث' : 'تمت إضافة الحدث');
          M.calendarPage(box, o);
        }
      });
      M.wireEventForm(m.form);
    };
    const detail = e => {
      const m = M.modal(e.title, `<p><span class="badge">${esc(M.ECAT[e.category])}</span> <span class="badge gr">${esc(M.AUD[e.audience])}</span></p>
        <p>🗓 ${esc(M.fmtRange(e))}</p>${e.location ? `<p>📍 ${esc(e.location)}</p>` : ''}${e.description ? `<p style="white-space:pre-line">${esc(e.description)}</p>` : ''}
        ${o.canEdit ? '<div class="act" style="justify-content:flex-start"><button type="button" class="btn sm" data-edit>تعديل</button><button type="button" class="btn dan sm" data-del>حذف</button></div>' : ''}`, { noSubmit: true });
      if (o.canEdit) {
        $('[data-edit]', m.el).onclick = () => { m.close(); openForm(e); };
        $('[data-del]', m.el).onclick = async () => {
          if (!await M.confirm('حذف هذا الحدث نهائيًا؟')) return;
          const { error } = await M.sb.from('calendar_events').delete().eq('id', e.id);
          if (error) return M.toast(error.message, 'er');
          m.close(); M.toast('تم حذف الحدث'); M.calendarPage(box, o);
        };
      }
    };

    const draw = () => {
      const y = cur.getFullYear(), mo = cur.getMonth();
      const first = new Date(y, mo, 1); const offset = (first.getDay() + 1) % 7; // week starts Saturday
      const start = new Date(y, mo, 1 - offset); const cells = [];
      for (let i = 0; i < 42; i++) cells.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
      const by = {};
      events.forEach(e => {
        const s = new Date(e.starts_at); const en = e.ends_at ? new Date(e.ends_at) : s;
        let d = new Date(s.getFullYear(), s.getMonth(), s.getDate()); const last = new Date(en.getFullYear(), en.getMonth(), en.getDate());
        for (let n = 0; d <= last && n < 62; n++) { (by[dayKey(d)] ||= []).push(e); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); }
      });
      const today = dayKey(now);
      const grid = DAYS.map(d => `<div class="dh">${d}</div>`).join('') + cells.map(d => {
        const evs = by[dayKey(d)] || [];
        return `<div class="dc ${d.getMonth() !== mo ? 'o' : ''} ${dayKey(d) === today ? 't' : ''}" data-d="${d.toISOString()}"><span class="dn">${d.getDate()}</span>
          ${evs.slice(0, 3).map(e => `<span class="ce c-${e.category}" data-e="${e.id}" title="${esc(e.title)}">${esc(e.title)}</span>`).join('')}
          ${evs.length > 3 ? `<span class="muted">+${evs.length - 3} أخرى</span>` : ''}</div>`;
      }).join('');
      const upcoming = events.filter(e => new Date(e.ends_at || e.starts_at) >= new Date(now.getFullYear(), now.getMonth(), now.getDate())).slice(0, 12);
      box.innerHTML = `
        <div class="bar"><button class="btn sec sm" data-nav="-1">‹ الشهر السابق</button>
          <h2 style="min-width:150px;text-align:center">${cur.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })}</h2>
          <button class="btn sec sm" data-nav="1">الشهر التالي ›</button><button class="btn sec sm" data-nav="0">اليوم</button><span class="sp"></span>
          ${o.canEdit ? `<button class="btn" data-new>+ حدث جديد</button>` : ''}</div>
        <div class="legend">${cats.map(c => `<span class="ce c-${c}" style="cursor:default;margin:0">${M.ECAT[c]}</span>`).join('')}</div>
        <div class="cols"><div class="cal">${grid}</div>
        <div><div class="card"><h3 style="margin-bottom:10px">الأحداث القادمة</h3>${upcoming.length ? upcoming.map(e => {
          const d = new Date(e.starts_at); return `<div class="evrow" data-e="${e.id}" style="cursor:pointer"><div class="evdate"><b>${d.getDate()}</b><small>${d.toLocaleDateString('ar-EG', { month: 'short' })}</small></div>
          <div><b>${esc(e.title)}</b><div class="muted" style="font-size:13px">${esc(M.ECAT[e.category])}${e.all_day ? '' : ' • ' + esc(M.fmtTime(e.starts_at))}</div></div></div>`;
        }).join('') : M.empty('🗓', 'لا توجد أحداث قادمة', o.canEdit ? 'أضف أول حدث من الزر أعلاه' : '')}</div></div></div>`;
      $$('[data-nav]', box).forEach(b => b.onclick = () => { const n = +b.dataset.nav; cur = n === 0 ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(cur.getFullYear(), cur.getMonth() + n, 1); draw(); });
      $$('[data-e]', box).forEach(el => el.onclick = ev => { ev.stopPropagation(); const e = events.find(x => x.id === el.dataset.e); e && detail(e); });
      const nb = $('[data-new]', box); if (nb) nb.onclick = () => openForm(null);
      if (o.canEdit) $$('.dc', box).forEach(c => c.ondblclick = () => openForm(null, c.dataset.d));
    };
    draw();
  };
})();

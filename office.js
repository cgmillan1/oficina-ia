/* Oficina 3D: cada app es una personita que actua segun su seguimiento.
   Datos: data/status.json (lo escriben Genesis, Apocalipsis y Deuteronomio en su ronda diaria).
   Modos: working, alert, sleeping, nodata, building, celebrating. Genesis hace rondas.
   Tocar una tarjeta de arriba lleva la camara a esas apps. Tocar una personita abre su ficha (#app-<id>). */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);
  const COLORS = { ok: '#4ade80', warn: '#facc15', bad: '#f87171', unk: '#97a0c3', build: '#60a5fa' };
  const MODE_TXT = { working: 'Trabajando', alert: 'Necesita atención', sleeping: 'Sin uso reciente', nodata: 'Sin seguimiento', building: 'En construcción', celebrating: 'Más uso que la semana pasada', patrol: 'Haciendo rondas', idea: 'Con ideas nuevas' };
  const HEALTH_TXT = { ok: 'Sana', warn: 'Revisar', bad: 'Urgente', unk: 'Sin datos', build: 'En construcción' };
  const NOW = new Date();
  const daysTo = (d) => Math.ceil((new Date(d + 'T12:00:00-07:00') - NOW) / 864e5);

  /* ---------- inteligencia: de los datos al comportamiento ---------- */
  function modeFor(a) {
    if (a.health === 'build') return 'building';
    if (!a.tracking) return 'nodata';
    if (a.health === 'bad') return 'alert';
    if (a.lastActivityDays != null && a.lastActivityDays >= 5) return 'sleeping';
    if (a.usage7 > 0 && a.usagePrev7 > 0 && a.usage7 >= a.usagePrev7 * 1.3) return 'celebrating';
    return 'working';
  }
  const modeTxt = (a) => (a.mode === 'working' && (a.health === 'warn' || a.health === 'bad') ? 'Trabajando, con avisos' : MODE_TXT[a.mode] || '');
  const group = (a) => (a.mode === 'nodata' ? 'nodata' : a.mode === 'alert' || a.mode === 'sleeping' || a.health === 'warn' || a.health === 'bad' ? 'help' : 'ok');

  const ZONES_DEF = [
    { id: 're', name: 'Bienes raíces', color: '#3f9a62' },
    { id: 'cl', name: 'Apps de clientes y Obra Digital', color: '#f2a33a' },
    { id: 'mp', name: 'Mis productos y contenido', color: '#1fb8a6' }];
  const APP_ZONE = { grants: 're', cplus: 'cl', sonec: 'cl', caccer: 'cl', petit: 'cl', circl: 'mp' };
  const TASK_ZONE = { oficina: 'center', skills: 'center' };
  const zoneOfTask = (t) => t.zone || TASK_ZONE[t.id] || (/utah home|casa|real estate|bienes/i.test(t.biz || '') ? 're' : /obra|cliente|c plus|sonec|caccer|petit/i.test(t.biz || '') ? 'cl' : /setup|oficina/i.test(t.biz || '') ? 'center' : 'mp');
  function buildCast(st) {
    const zones = (st.zones && st.zones.length ? st.zones : ZONES_DEF).map((z) => Object.assign({}, z));
    const zid = new Set(zones.map((z) => z.id));
    const apps = st.apps.map((a) => Object.assign({}, a, { mode: modeFor(a), zone: zid.has(a.zone) ? a.zone : APP_ZONE[a.id] || zones[zones.length - 1].id }));
    const next = (st.deut.deadlines || []).map((d) => Object.assign({ days: daysTo(d.date) }, d)).filter((d) => d.days >= 0).sort((x, y) => x.days - y.days);
    const genesis = { id: 'genesis', name: 'Genesis', role: 'Health check de todas tus apps', color: '#fff6dc', body: '#e8b931', mark: '✦', prop: 'halo', bible: true,
      health: apps.some((a) => a.health === 'bad') ? 'bad' : apps.some((a) => group(a) === 'help') ? 'warn' : 'ok', mode: 'patrol', say: st.genesis.say || [], summary: st.genesis.summary,
      actions: apps.flatMap((a) => (a.actions || []).map((x) => Object.assign({ app: a.name }, x))).sort((x, y) => (x.prio || 9) - (y.prio || 9)) };
    const deut = { id: 'deut', name: 'Deuteronomio', role: 'Taxes: fechas y qué guardar', color: '#2e7d5b', body: '#173f2f', mark: '§', prop: 'book', bible: true,
      health: next[0] && next[0].days <= 30 ? 'warn' : 'ok', mode: next[0] && next[0].days <= 30 ? 'alert' : 'working', deadlines: next,
      say: [next[0] ? 'Faltan ' + next[0].days + ' días: ' + next[0].title.toLowerCase() + '.' : 'Sin fechas cerca.'].concat(st.deut.say || []), actions: [] };
    const apoc = { id: 'apoc', name: 'Apocalipsis', role: 'Ideas de mejora para tus apps', color: '#ff6b4a', body: '#4a1d14', mark: 'Ω', prop: 'bulb', bible: true,
      health: 'ok', mode: (st.apoc.ideas || []).length ? 'idea' : 'working', ideas: st.apoc.ideas || [], say: st.apoc.say || [], actions: [] };
    const tasks = (st.tasks || []).map((t) => Object.assign({ kind: 'task', health: t.lastOk === false ? 'bad' : (t.actions || []).length ? 'warn' : t.last ? 'ok' : 'unk' }, t)).map((t) => Object.assign(t, { zone: zid.has(t.zone) || t.zone === 'center' ? t.zone : zoneOfTask(t) }));
    const pv = st.prov || {};
    const prov = { id: 'prov', name: 'Proverbios', role: 'Tus skills: cuál usar ahora y cuáles sobran', color: '#c4b5fd', body: '#3b2466', mark: 'ℵ', prop: 'scroll', bible: true,
      health: 'ok', mode: (pv.recs || []).length ? 'idea' : 'working', summary: pv.summary || '', recs: pv.recs || [], used: pv.used || [], off: pv.off || [], stats: pv.stats || null, say: pv.say || ['Te digo qué skill usar para lo que tienes pendiente.'], actions: [] };
    genesis.actions = genesis.actions.concat(tasks.flatMap((t) => (t.actions || []).map((x) => Object.assign({ app: t.name }, x)))).sort((x, y) => (x.prio || 9) - (y.prio || 9));
    zones.forEach((z) => { z.apps = apps.filter((a) => a.zone === z.id); z.tasks = tasks.filter((t) => t.zone === z.id); });
    const bible = [genesis, deut, apoc, prov];
    return { apps, tasks, zones, bible, all: bible.concat(apps) };
  }

  let cast = null, selected = null, view = null;

  /* ---------- resumen y grupos ---------- */
  const GROUPS = { ok: ['trabajando', '#4ade80', 'Trabajando bien'], help: ['piden atención', '#facc15', 'Necesitan ayuda'], nodata: ['sin seguimiento', '#97a0c3', 'Sin seguimiento todavía'] };
  function renderSummary(st) {
    const n = { ok: 0, help: 0, nodata: 0 };
    cast.apps.forEach((a) => n[group(a)]++);
    $('#ofTitle').textContent = cast.bible[0].health === 'bad' ? 'Algo está caído' : n.help ? n.help + ' apps piden un vistazo, nada caído' : 'Todo en orden';
    const tWait = cast.tasks.filter((t) => t.health === 'warn' || t.health === 'bad').length;
    $('#ofStats').innerHTML = Object.entries(GROUPS).map(([k, [t, col]]) =>
      `<button class="stat" data-group="${k}" aria-label="Ver ${t}"><b style="color:${col}">${n[k]}</b><span>${t}</span></button>`).join('') +
      `<button class="stat" data-group="tasks" aria-label="Ver tareas programadas"><b style="color:#60a5fa">${cast.tasks.length}</b><span>tareas${tWait ? ', ' + tWait + ' te esperan' : ''}</span></button>`;
    $('#ofUpdated').textContent = 'Última ronda: ' + new Date(st.updated).toLocaleString('es', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + ' · ' + st.by;
  }
  let queue = [], qi = 0;
  function openGroup(k) {
    if (k === 'tasks') return openTasks();
    queue = cast.apps.filter((a) => group(a) === k);
    qi = 0;
    document.querySelectorAll('#ofStats .stat').forEach((b) => b.classList.toggle('on', b.dataset.group === k));
    if (view) view.highlight(queue.map((a) => a.id));
    const [, col, title] = GROUPS[k];
    $('#ofCard').hidden = false;
    $('#ofCard').innerHTML = `<div class="who"><span class="dot" style="background:${col}"></span>${esc(title)} (${queue.length})</div>
      <h3>${queue.length ? 'Toca una para ver su ficha' : 'Ninguna por ahora'}</h3>
      <div class="qlist">${queue.map((a, i) => `<button class="qrow${i ? '' : ' sel'}" data-open="${a.id}" data-i="${i}"><span class="logo" style="background:${esc(a.color)}">${esc(a.mark)}</span>
        <span><b>${esc(a.name)}</b><small>${esc(modeTxt(a))} · ${esc((a.say || [])[0] || '')}</small></span><span class="go">›</span></button>`).join('')}</div>
      <div class="btns">${queue.length > 1 ? '<button class="btn main" id="qNext">Siguiente en la oficina</button>' : ''}<button class="btn" id="qAll">Ver todas</button></div>`;
    if (queue[0] && view) view.focus(queue[0].id);
    if (innerWidth < 860) $('#ofFig').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const when = (iso) => { if (!iso) return 'Todavía no'; const d = new Date(iso), days = Math.round((d - NOW) / 864e5);
    const t = d.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
    if (Math.abs(days) < 1 && d.getDate() === NOW.getDate()) return 'Hoy ' + t;
    if (days === 1 || (days === 0 && d > NOW)) return 'Mañana ' + t;
    if (days === -1) return 'Ayer ' + t;
    return d.toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + t; };
  function taskLine(t) { return (t.actions || []).length ? (t.actions[0].title) : (t.say || [])[0] || ''; }
  function openTasks() {
    document.querySelectorAll('#ofStats .stat').forEach((b) => b.classList.toggle('on', b.dataset.group === 'tasks'));
    const list = cast.tasks.slice().sort((a, b) => ({ bad: 0, warn: 1, ok: 2, unk: 3 }[a.health] - { bad: 0, warn: 1, ok: 2, unk: 3 }[b.health]));
    if (view) view.highlight(list.map((t) => t.id));
    $('#ofCard').hidden = false;
    $('#ofCard').innerHTML = `<div class="who"><span class="dot" style="background:#60a5fa"></span>Tareas programadas (${list.length})</div>
      <h3>Tus robots de trabajo</h3><div class="meta">Lo que mandaron, lo que pasó y si alguien quiere saber más.</div>
      <div class="qlist">${list.map((t) => `<button class="qrow" data-task="${esc(t.id)}"><span class="logo" style="background:${esc(t.color)}">${esc(t.mark)}</span>
        <span><b>${esc(t.name)}</b><small>${esc(t.biz)} · próxima: ${esc(when(t.next))}</small><small>${esc(taskLine(t))}</small></span><span class="dot" style="background:${COLORS[t.health]}"></span></button>`).join('')}</div>
      <div class="btns"><button class="btn" id="qAll">Ver todas las apps</button></div>`;
    if (view) view.overview();
    if (innerWidth < 860) $('#ofCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function openTask(id) {
    const t = cast.tasks.find((x) => x.id === id); if (!t) return;
    selected = id;
    const kpi = (k, v) => `<div class="kpi"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
    const max = Math.max(1, ...(t.funnel || []).map((f) => +f[1] || 0));
    const funnel = (t.funnel || []).length ? `<h4>Qué está pasando</h4><div class="funnel">${t.funnel.map(([k, v]) => `<div class="fr"><span>${esc(k)}</span><i style="width:${Math.max(3, Math.round((+v / max) * 100))}%"></i><b>${esc(v)}</b></div>`).join('')}</div>` : '';
    const links = (t.links || []).filter(([, u]) => safeUrl(u));
    $('#ficha').innerHTML = `<div class="fhead" style="--brand:${esc(t.color)}"><div class="fin">
        <button class="back" id="fBack" aria-label="Volver a la oficina">‹ Oficina</button>
        <div class="fid"><span class="logo big" style="background:${esc(t.color)}">${esc(t.mark)}</span><div><h1>${esc(t.name)}</h1><p>${esc(t.biz)}</p></div></div>
        <div class="fstate"><span class="dot" style="background:${COLORS[t.health]}"></span>${t.lastOk === false ? 'La última vez falló' : t.last ? 'Funcionando' : 'Todavía no corre'}</div>
        <p class="quote">“${esc((t.say || []).join(' '))}”</p></div></div>
      <div class="wrap">
        ${links.length ? `<div class="links">${links.map(([n, u], i) => `<a class="btn big${i ? '' : ' main'}" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join('')}</div>` : ''}
        <h4>Qué hace</h4><div class="card"><p>${esc(t.what)}</p></div>
        <h4>Cuándo</h4>
        <div class="rows"><div class="r"><span>Horario</span><b>${esc(t.schedule)}</b></div><div class="r"><span>Última vez</span><b class="${t.lastOk === false ? 'badc' : t.last ? 'okc' : 'muted'}">${esc(when(t.last))}</b></div><div class="r"><span>Próxima</span><b>${esc(when(t.next))}</b></div></div>
        ${(t.kpis || []).length ? `<h4>Lo que mandó y encontró</h4><div class="kpis">${t.kpis.map(([k, v]) => kpi(k, v)).join('')}</div>` : ''}
        ${funnel}
        ${t.interested ? `<div class="card hot"><b>${esc(t.interested)} ${t.interested === 1 ? 'persona quiere' : 'personas quieren'} saber más</b><small>Los nombres están en Notion, no aquí, porque esta página es pública.</small></div>` : (t.funnel || []).length ? '<p class="fine">Nadie pidió más información todavía. Te aviso apenas pase.</p>' : ''}
        <h4>Qué hacer</h4><div class="card">${(t.actions || []).length ? t.actions.map(actionHtml).join('') : '<p>Nada por ahora.</p>'}</div>
        <div class="btns"><button class="btn" data-group-open="tasks">Ver todas las tareas</button><button class="btn" id="fBack2">Volver a la oficina</button></div>
        <p class="fine">Datos de la última ronda de Genesis. Solo números y estados: los nombres de personas y negocios se quedan en Notion.</p>
      </div>`;
    sections('ficha');
    try { history.replaceState(null, '', '#task-' + id); } catch (_) {}
    scrollTo(0, 0);
  }
  function clearGroup() {
    zoneOn = null;
    document.querySelectorAll('#ofStats .stat').forEach((b) => b.classList.remove('on'));
    if (view) { view.highlight(null); view.overview(); }
    showCard('genesis');
  }

  /* ---------- tarjeta lateral ---------- */
  function showCard(id) {
    const a = cast.all.find((x) => x.id === id);
    if (!a) return;
    let extra = '';
    if (a.id === 'deut') extra = `<ul class="mini">${a.deadlines.map((d) => `<li><b>${esc(new Date(d.date + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short' }))}</b> · en ${d.days} días · ${esc(d.title)}</li>`).join('')}</ul><p class="fine">Recordatorios generales del IRS, no asesoría fiscal.</p>`;
    if (a.id === 'apoc') extra = `<ul class="mini">${a.ideas.map((i) => `<li><b>${esc(i.app)}</b> · ${esc(i.text)}</li>`).join('')}</ul>`;
    if (a.id === 'prov') extra = `${a.summary ? `<p>${esc(a.summary)}</p>` : ''}${a.recs.length ? `<h4 class="mini-h">Para lo que tienes pendiente</h4><div class="recs">${a.recs.map((r) => `<div class="act"><b>${esc(r.for)}</b><small>Usa <code>${esc(r.skill)}</code>${r.why ? ': ' + esc(r.why) : ''}</small>${r.prompt ? `<div class="btns"><button class="btn copy" data-label="Copiar pedido" data-msg="${esc(r.prompt)}">Copiar pedido</button></div>` : ''}</div>`).join('')}</div>` : ''}
      ${a.used.length ? `<h4 class="mini-h">Lo que más usaste${a.stats ? ' (' + esc(a.stats) + ')' : ''}</h4><ul class="mini">${a.used.map((u) => `<li><b>${esc(u.skill)}</b> · ${esc(u.n)} ${+u.n === 1 ? 'chat' : 'chats'}</li>`).join('')}</ul>` : ''}
      ${a.off.length ? `<h4 class="mini-h">Podrías apagar</h4><ul class="mini">${a.off.map((o) => `<li><b>${esc(o.pkg)}</b> · ${esc(o.why)}</li>`).join('')}</ul>` : ''}`;
    if (a.id === 'genesis') extra = `<p>${esc(a.summary)}</p><div class="qlist">${cast.apps.map((x) => `<button class="qrow" data-open="${x.id}"><span class="logo" style="background:${esc(x.color)}">${esc(x.mark)}</span><span><b>${esc(x.name)}</b><small>${esc(modeTxt(x))}</small></span><span class="dot" style="background:${COLORS[x.health] || COLORS.unk}"></span></button>`).join('')}</div>`;
    $('#ofCard').innerHTML = `<div class="who"><span class="dot" style="background:${COLORS[a.health] || COLORS.unk}"></span>${esc(MODE_TXT[a.mode] || '')}</div>
      <h3>${esc(a.name)}</h3><div class="meta">${esc(a.role)}</div><p class="quote">“${esc((a.say || [])[0] || '')}”</p>${extra}
      ${a.id === 'genesis' && a.actions.length ? '<div class="btns"><button class="btn main" id="toActs">Ver qué hacer (' + a.actions.length + ')</button></div>' : ''}`;
    $('#ofCard').hidden = false;
  }

  /* ---------- zonas ---------- */
  let zoneOn = null;
  function openZone(id) {
    const z = cast.zones.find((x) => x.id === id); if (!z) return;
    zoneOn = id; selected = null;
    if (view) { view.zone(id); view.highlight(z.apps.map((a) => a.id).concat(z.tasks.map((t) => t.id))); }
    const acts = zoneActions(id);
    $('#ofCard').hidden = false;
    $('#ofCard').innerHTML = `<div class="who"><span class="dot" style="background:${esc(z.color)}"></span>Zona</div>
      <h3>${esc(z.name)}</h3><div class="meta">${z.apps.length} ${z.apps.length === 1 ? 'app' : 'apps'} · ${z.tasks.length} ${z.tasks.length === 1 ? 'tarea' : 'tareas'} · ${acts.length} ${acts.length === 1 ? 'cosa' : 'cosas'} por hacer</div>
      <div class="qlist">${z.apps.map((x) => `<button class="qrow" data-open="${x.id}"><span class="logo" style="background:${esc(x.color)}">${esc(x.mark)}</span><span><b>${esc(x.name)}</b><small>${esc(modeTxt(x))} · ${esc((x.say || [])[0] || '')}</small></span><span class="dot" style="background:${COLORS[x.health] || COLORS.unk}"></span></button>`).join('')}
      ${z.tasks.map((t) => `<button class="qrow" data-task="${esc(t.id)}"><span class="logo" style="background:${esc(t.color)}">${esc(t.mark)}</span><span><b>${esc(t.name)}</b><small>Robot · ${esc(taskLine(t))}</small></span><span class="dot" style="background:${COLORS[t.health]}"></span></button>`).join('')}</div>
      ${acts.length ? `<h4 class="mini-h">Qué hacer en esta zona</h4>${acts.slice(0, 4).map(actionHtml).join('')}` : '<p class="fine">Nada pendiente en esta zona.</p>'}
      <div class="btns"><button class="btn" id="qAll">Ver toda la oficina</button></div>`;
    document.querySelectorAll('.zchip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.zone === id));
    renderActions();
    if (innerWidth < 860) $('#ofCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function zoneActions(id) {
    const z = cast.zones.find((x) => x.id === id); if (!z) return [];
    const names = new Set(z.apps.map((a) => a.name).concat(z.tasks.map((t) => t.name)));
    return cast.bible[0].actions.filter((x) => names.has(x.app));
  }

  /* ---------- que paso hoy ---------- */
  function renderToday(st) {
    const el = $('#ofToday'); if (!el) return;
    const since = NOW - 26 * 3600e3;
    const items = cast.tasks.filter((t) => t.last && new Date(t.last) >= since).map((t) => ({ at: new Date(t.last), who: t.name, txt: taskLine(t), ok: t.lastOk !== false, task: t.id }));
    if (st.updated && new Date(st.updated) >= since) items.push({ at: new Date(st.updated), who: 'Genesis', txt: st.genesis.summary || 'Ronda de salud de tus apps', ok: true });
    const soon = cast.tasks.filter((t) => t.next && new Date(t.next) > NOW && new Date(t.next) - NOW < 24 * 3600e3).sort((a, b) => new Date(a.next) - new Date(b.next)).slice(0, 2);
    items.sort((a, b) => b.at - a.at);
    const hm = (d) => d.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
    el.innerHTML = `<b class="th">Qué pasó hoy</b>` + (items.length ? items.map((i) => `<button class="tl"${i.task ? ` data-task="${esc(i.task)}"` : ''}><span class="dot" style="background:${i.ok ? '#4ade80' : '#f87171'}"></span><em>${esc(hm(i.at))}</em><b>${esc(i.who)}</b><span>${esc(i.txt)}</span></button>`).join('') : '<span class="tl">Nada todavía hoy.</span>') +
      soon.map((t) => `<button class="tl soon" data-task="${esc(t.id)}"><span class="dot" style="background:#60a5fa"></span><em>${esc(when(t.next))}</em><b>${esc(t.name)}</b><span>Próxima corrida</span></button>`).join('');
  }

  /* ---------- Genesis habla ---------- */
  function genesisSpeech() {
    const h = NOW.getHours(), g = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
    const acts = cast.bible[0].actions;
    const help = cast.apps.filter((a) => group(a) === 'help').map((a) => a.name);
    let t = g + ', Cristian. ' + (cast.bible[0].summary || '') + ' ';
    t += help.length ? 'Piden un vistazo: ' + help.join(', ') + '. ' : 'Todas tus apps están bien. ';
    if (acts.length) t += 'Lo más importante hoy: ' + acts.slice(0, 3).map((a) => (a.app ? a.app + ', ' : '') + a.title).join('. ') + '. ';
    const d = cast.bible[1].deadlines[0]; if (d && d.days <= 45) t += 'Deuteronomio te recuerda: faltan ' + d.days + ' días para ' + d.title.toLowerCase() + '. ';
    const r = cast.bible[3].recs[0]; if (r) t += 'Y Proverbios sugiere usar ' + r.skill.replace(/^[^:]+:/, '').replace(/-/g, ' ') + ' para ' + r.for.toLowerCase() + '.';
    return t;
  }
  let speaking = false;
  function speakGenesis(btn) {
    const ss = window.speechSynthesis; if (!ss) return;
    if (speaking) { ss.cancel(); speaking = false; btn.textContent = '▶ Escuchar a Genesis'; return; }
    const u = new SpeechSynthesisUtterance(genesisSpeech()); u.lang = 'es-MX'; u.rate = 1.02;
    const v = ss.getVoices().find((x) => /^es(-|_)(MX|US|419)/i.test(x.lang)) || ss.getVoices().find((x) => /^es/i.test(x.lang)); if (v) u.voice = v;
    u.onend = u.onerror = () => { speaking = false; btn.textContent = '▶ Escuchar a Genesis'; if (view) view.talk(false); };
    speaking = true; btn.textContent = '■ Detener'; if (view) view.talk(true); ss.cancel(); ss.speak(u);
  }

  /* ---------- acciones ---------- */
  function actionHtml(x) {
    const link = safeUrl(x.link);
    return `<div class="act"><b>${x.app ? esc(x.app) + ': ' : ''}${esc(x.title)}</b><small>${esc(x.why)}</small>
      <div class="btns">${link ? `<a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Ir</a>` : ''}${x.msg ? `<button class="btn copy" data-msg="${esc(x.msg)}">Copiar mensaje</button>` : ''}</div></div>`;
  }
  let actZone = 'all';
  function renderActions() {
    const chips = $('#acciones-zones');
    if (chips) chips.innerHTML = [['all', 'Todo', '#97a0c3']].concat(cast.zones.map((z) => [z.id, z.name, z.color])).map(([id, n, c]) => { const k = id === 'all' ? cast.bible[0].actions.length : zoneActions(id).length;
      return `<button class="zchip" data-zfilter="${esc(id)}" aria-pressed="${actZone === id}"><span class="dot" style="background:${esc(c)}"></span>${esc(n)} <em>${k}</em></button>`; }).join('');
    const all = actZone === 'all' ? cast.bible[0].actions : zoneActions(actZone);
    $('#acciones-list').innerHTML = all.length ? all.map(actionHtml).join('') : '<p>Nada pendiente aquí.</p>';
  }

  /* ---------- ficha de cada app (#app-<id>) ---------- */
  function sections(on) {
    document.querySelectorAll('section').forEach((s) => s.classList.toggle('on', s.id === on));
    document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.t === (on === 'ficha' ? 'oficina' : on)));
  }
  function openApp(id) {
    const a = cast.all.find((x) => x.id === id);
    if (!a) return;
    if (a.bible) { closeApp(); selected = id; showCard(id); if (view) view.focus(id); return; }
    selected = id;
    const hi = cast.apps.filter((x) => group(x) === 'help');
    const pos = hi.findIndex((x) => x.id === id);
    const nextHelp = hi.length ? hi[(pos + 1) % hi.length] : null;
    const trend = a.usage7 != null && a.usagePrev7 != null ? (a.usagePrev7 === 0 ? (a.usage7 > 0 ? 'Nuevo esta semana' : 'Sin cambio') : Math.round((a.usage7 / a.usagePrev7 - 1) * 100) + '% vs semana anterior') : '';
    const kpi = (t, v, s) => `<div class="kpi"><span>${t}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`;
    const daily = Array.isArray(a.daily) && a.daily.length ? a.daily : null;
    const max = daily ? Math.max(1, ...daily.map((d) => +d.n || 0)) : 1;
    const bars = daily ? `<div class="bars" role="img" aria-label="Uso por día, últimos ${daily.length} días">${daily.map((d) => `<div><i style="height:${Math.max(2, Math.round(((+d.n || 0) / max) * 100))}%"></i><em>${esc(String(d.d).slice(-2))}</em></div>`).join('')}</div>` : '';
    const top = Array.isArray(a.topEvents) && a.topEvents.length ? `<h4>Lo más usado</h4><div class="rows">${a.topEvents.map((e) => `<div class="r"><span>${esc(e.label || e.event)}</span><b>${esc(e.n)}</b></div>`).join('')}</div>` : '';
    const links = [['Abrir admin', a.admin, 'admin'], ['Ver website', a.site, 'site'], ['Base de datos', a.data, 'data']].filter(([, u]) => safeUrl(u));
    const live = links.filter(([, , k]) => k !== 'data');
    $('#ficha').innerHTML = `<div class="fhead" style="--brand:${esc(a.color)}">
        <div class="fin">
          <button class="back" id="fBack" aria-label="Volver a la oficina">‹ Oficina</button>
          <div class="fid"><span class="logo big" style="background:${esc(a.color)}">${esc(a.mark)}</span><div><h1>${esc(a.name)}</h1><p>${esc(a.role)}</p></div></div>
          <div class="fstate"><span class="dot" style="background:${COLORS[a.health] || COLORS.unk}"></span>${esc(modeTxt(a))}</div>
          <p class="quote">“${esc((a.say || []).join(' '))}”</p>
        </div>
      </div>
      <div class="wrap">
        <div class="links">${links.map(([t, u], i) => `<a class="btn big${i ? '' : ' main'}" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`).join('') || '<p class="fine">Todavía no tiene website ni admin publicados.</p>'}</div>
        <h4>Revisión en vivo</h4>
        <div class="rows" id="live">${live.map(([, u, k]) => `<div class="r" data-u="${esc(u)}"><span>${k === 'admin' ? 'Admin' : 'Website'}</span><b class="muted">revisando…</b></div>`).join('') || '<div class="r"><span>Sin páginas para revisar</span><b class="muted">·</b></div>'}</div>
        <h4>Cómo está</h4>
        <div class="kpis">
          ${kpi('Salud', HEALTH_TXT[a.health] || 'Sin datos')}
          ${kpi('Uso 7 días', a.usage7 != null ? esc(a.usage7) + ' clics' : 'Sin medir', trend)}
          ${kpi('Última actividad', a.lastActivityDays == null ? 'Sin datos' : a.lastActivityDays === 0 ? 'Hoy' : 'Hace ' + esc(a.lastActivityDays) + ' días')}
          ${kpi('Seguimiento', a.tracking ? 'Instalado' : 'Falta')}
        </div>
        ${bars ? `<h4>Uso por día (14 días)</h4>${bars}` : ''}
        ${top}
        <h4>Qué necesita</h4>
        <div class="card">${(a.actions || []).length ? a.actions.map(actionHtml).join('') : '<p>Nada por ahora.</p>'}</div>
        <div class="btns">${nextHelp && nextHelp.id !== id ? `<button class="btn main" data-open="${nextHelp.id}">Siguiente que necesita ayuda: ${esc(nextHelp.name)} ›</button>` : ''}<button class="btn" id="fBack2">Volver a la oficina</button></div>
        <p class="fine">Datos de la última ronda de Genesis. La revisión en vivo se hace ahora, desde tu teléfono.</p>
      </div>`;
    sections('ficha');
    try { history.replaceState(null, '', '#app-' + id); } catch (_) {}
    scrollTo(0, 0);
    liveCheck();
  }
  async function liveCheck() {
    for (const row of document.querySelectorAll('#live .r[data-u]')) {
      const out = row.querySelector('b'), t0 = performance.now();
      try {
        const u = new URL(row.dataset.u);
        const same = u.origin === location.origin;
        const r = await fetch(u.href, same ? { cache: 'no-store' } : { mode: 'no-cors', cache: 'no-store' });
        const ms = Math.round(performance.now() - t0);
        const ok = !same || r.ok;
        out.className = ok ? 'okc' : 'badc';
        out.textContent = (ok ? 'Abre bien' : 'Error ' + r.status) + ' · ' + ms + ' ms';
      } catch (_) { out.className = 'badc'; out.textContent = 'No abre'; }
    }
  }
  function closeApp() { sections('oficina'); try { history.replaceState(null, '', '#oficina'); } catch (_) {} }

  /* ---------- clics ---------- */
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const copy = t.closest('.copy');
    if (copy) { try { await navigator.clipboard.writeText(copy.dataset.msg); copy.textContent = 'Copiado'; } catch (_) { copy.textContent = 'No se pudo copiar'; } setTimeout(() => (copy.textContent = copy.dataset.label || 'Copiar mensaje'), 1800); return; }
    const zf = t.closest('[data-zfilter]'); if (zf) { actZone = zf.dataset.zfilter; renderActions(); return; }
    const zt = t.closest('[data-zone]'); if (zt) { zoneOn === zt.dataset.zone ? clearGroup() : openZone(zt.dataset.zone); return; }
    if (t.closest('#ofSpeak')) { speakGenesis(t.closest('#ofSpeak')); return; }
    const st = t.closest('#ofStats .stat'); if (st) { st.classList.contains('on') ? clearGroup() : openGroup(st.dataset.group); return; }
    if (t.closest('#qNext')) { qi = (qi + 1) % queue.length; if (view) view.focus(queue[qi].id); document.querySelectorAll('.qrow').forEach((r) => r.classList.toggle('sel', +r.dataset.i === qi)); return; }
    if (t.closest('#qAll')) { clearGroup(); return; }
    if (t.closest('#fBack') || t.closest('#fBack2')) { closeApp(); return; }
    if (t.closest('#toActs')) { if (window.show) window.show('acciones'); return; }
    const tk = t.closest('[data-task]');
    if (tk) { const id = tk.dataset.task; if (view && !document.querySelector('#ficha.on')) { view.focus(id); setTimeout(() => openTask(id), 650); } else openTask(id); return; }
    if (t.closest('[data-group-open]')) { closeApp(); openTasks(); return; }
    const op = t.closest('[data-open]');
    if (op) { const id = op.dataset.open; if (view && !document.querySelector('#ficha.on')) view.goTo(id); else openApp(id); }
  });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (cast && h.startsWith('app-')) openApp(h.slice(4)); if (cast && h.startsWith('task-')) openTask(h.slice(5)); });

  /* ---------- escena 3D isometrica ---------- */
  function scene3d() {
    const fig = $('#ofFig'), cv = $('#ofCanvas');
    if (!window.THREE) { $('#ofHint').textContent = 'La escena 3D no cargó. Usa la lista.'; return; }
    const T = THREE;
    const R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true;
    const scene = new T.Scene();
    const cam = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
    const HR = NOW.getHours() + NOW.getMinutes() / 60;
    const DAY = HR >= 7.5 && HR < 17.5 ? 'dia' : (HR >= 6 && HR < 7.5) || (HR >= 17.5 && HR < 19.5) ? 'tarde' : 'noche';
    const LIGHT = { dia: [0.95, 0.8, 0xffffff, 'radial-gradient(90% 70% at 50% 40%,#2a4a8a,#14254f)'], tarde: [0.7, 0.55, 0xffc48a, 'radial-gradient(90% 70% at 50% 40%,#5a3a6e,#1a1636)'], noche: [0.35, 0.18, 0x9db4ff, 'radial-gradient(90% 70% at 50% 40%,#151d3d,#05070f)'] }[DAY];
    fig.style.background = LIGHT[3]; fig.dataset.time = DAY;
    scene.add(new T.HemisphereLight(0xdfe8ff, 0x1a2040, LIGHT[0]));
    const sun = new T.DirectionalLight(LIGHT[2], LIGHT[1]); sun.position.set(8, 16, 6); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 }); scene.add(sun);
    let STYLE = 'anime'; try { STYLE = localStorage.getItem('ofStyle') || 'anime'; } catch (e) {}
    const ANIME = STYLE === 'anime';
    const grad = (() => { const d = new Uint8Array([90, 170, 255]); const t = new T.DataTexture(d, 3, 1, T.LuminanceFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
    const M = (c, o) => ANIME ? new T.MeshToonMaterial(Object.assign({ color: c, gradientMap: grad }, o ? { emissive: o.emissive || 0x000000, emissiveIntensity: o.emissiveIntensity || 1 } : {})) : new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7 }, o || {}));
    const INK = new T.MeshBasicMaterial({ color: 0x14101e, side: T.BackSide });
    const ink = (mesh, k) => { if (!ANIME) return mesh; const o = new T.Mesh(mesh.geometry, INK); o.scale.setScalar(k || 1.08); mesh.add(o); return mesh; };
    { const b = document.createElement('button'); b.className = 'styleBtn'; b.type = 'button'; b.textContent = ANIME ? 'Estilo: anime' : 'Estilo: clásico';
      b.setAttribute('aria-label', 'Cambiar el estilo de los avatares'); b.style.cssText = 'position:absolute;right:10px;top:10px;z-index:3;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:rgba(11,16,32,.75);color:#fff;font:600 13px inherit;cursor:pointer';
      b.addEventListener('click', () => { try { localStorage.setItem('ofStyle', ANIME ? 'clasico' : 'anime'); } catch (e) {} location.reload(); }); fig.appendChild(b); }
    if (window.speechSynthesis) { const sp = document.createElement('button'); sp.id = 'ofSpeak'; sp.type = 'button'; sp.textContent = '▶ Escuchar a Genesis';
      sp.style.cssText = 'position:absolute;left:10px;top:10px;z-index:3;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid rgba(232,185,49,.6);background:rgba(11,16,32,.8);color:#fde68a;font:600 13px inherit;cursor:pointer'; fig.appendChild(sp); }
    const box = (w, h, d, c) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), M(c)); m.castShadow = m.receiveShadow = true; return m; };

    const core = new T.Mesh(new T.SphereGeometry(1.1, 32, 20), new T.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.9 }));
    core.position.y = 2.4; scene.add(core);
    const coreLight = new T.PointLight(0x38bdf8, DAY === 'noche' ? 2 : 1.2, DAY === 'noche' ? 18 : 14); coreLight.position.y = 2.4; scene.add(coreLight);
    const base = new T.Mesh(new T.CylinderGeometry(4.2, 4.4, 0.4, 6), M(0x18213f)); base.position.y = -0.2; base.receiveShadow = true; scene.add(base);

    const sprite = (txt, col, size) => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      x.fillStyle = col; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill();
      x.fillStyle = '#0b1020'; x.font = 'bold 76px Space Grotesk, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 70);
      const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false })); s.scale.set(size, size, 1); return s;
    };
    const badge = (txt, col) => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.font = 'bold ' + (txt.length > 1 ? 50 : 64) + 'px Space Grotesk, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 68);
      return new T.CanvasTexture(c);
    };

    function addProps(a, rig, arms, g) {
      const P = a.prop;
      if (P === 'hardhat') { const hat = new T.Mesh(new T.CylinderGeometry(0.36, 0.42, 0.22, 16), M(0xf2a33a)); hat.position.y = 2.04; rig.add(hat); }
      if (P === 'hammer') { const h = new T.Group(); const st = box(0.06, 0.5, 0.06, 0x8b5a2b); st.position.y = -0.25; const hd = box(0.26, 0.12, 0.12, 0x9aa4b2); hd.position.y = -0.48; h.add(st, hd); h.position.set(0, -0.62, 0.05); arms[1].add(h); }
      if (P === 'car') { const cap = box(0.64, 0.14, 0.64, 0xe03a3a); cap.position.y = 2.02; const bill = box(0.4, 0.04, 0.3, 0xe03a3a); bill.position.set(0, 1.97, 0.42); rig.add(cap, bill); }
      if (P === 'balloons') { ['#f4a7c1', '#fde68a', '#a5f3fc'].forEach((c, i) => { const b = new T.Mesh(new T.SphereGeometry(0.2, 12, 10), M(c)); b.position.set(-0.7 + i * 0.12, 2.5 + (i % 2) * 0.25, -0.1); rig.add(b); });
        const s = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1.2), M(0xffffff)); s.position.set(-0.62, 1.85, -0.05); rig.add(s); }
      if (P === 'pin') { const pin = new T.Mesh(new T.ConeGeometry(0.18, 0.4, 16), M(0x1fb8a6)); pin.rotation.x = Math.PI; pin.position.y = 2.35; const top = new T.Mesh(new T.SphereGeometry(0.18, 16, 12), M(0x1fb8a6)); top.position.y = 2.6; rig.add(pin, top); }
      if (P === 'house') { const hs = new T.Group(); const w = box(0.28, 0.22, 0.24, 0xfbfbf2); const r = new T.Mesh(new T.ConeGeometry(0.24, 0.18, 4), M(0x3f9a62)); r.position.y = 0.2; r.rotation.y = Math.PI / 4; hs.add(w, r); hs.position.set(0, -0.78, 0.15); arms[1].add(hs); }
      if (P === 'halo') { const ring = new T.Mesh(new T.TorusGeometry(0.36, 0.05, 8, 32), new T.MeshBasicMaterial({ color: 0xe8b931 })); ring.rotation.x = Math.PI / 2; ring.position.y = 2.2; rig.add(ring); }
      if (P === 'book') { const bk = box(0.36, 0.46, 0.08, 0xf2ead2); bk.position.set(0, -0.62, 0.15); arms[1].add(bk); }
      if (P === 'scroll') { const sc = new T.Group(); const r1 = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.42, 12), M(0xf2ead2)); r1.rotation.z = Math.PI / 2; const pa = new T.Mesh(new T.PlaneGeometry(0.4, 0.36), new T.MeshBasicMaterial({ color: 0xfbf3dc, side: T.DoubleSide })); pa.position.y = -0.2; sc.add(r1, pa); sc.position.set(0, -0.6, 0.18); arms[1].add(sc);
        const orb = new T.Mesh(new T.OctahedronGeometry(0.16), new T.MeshBasicMaterial({ color: 0xc4b5fd })); orb.position.y = 2.4; rig.add(orb); if (g) g.userData.orb = orb; }
      if (P === 'bulb') { const bl = new T.Mesh(new T.SphereGeometry(0.18, 16, 12), new T.MeshBasicMaterial({ color: 0xfde68a })); bl.position.y = 2.35; rig.add(bl); if (g) g.userData.bulb = bl; }
    }
    function makeAnime(a) {
      const g = new T.Group(); const outfit = M(a.body), hairC = new T.Color(a.color), skin = M(0xffe2cc);
      const hair = M(hairC.clone().lerp(new T.Color(0x000000), 0.08));
      const rig = new T.Group(); g.add(rig);
      const legs = [-0.14, 0.14].map((x) => { const l = ink(new T.Mesh(new T.CylinderGeometry(0.09, 0.08, 0.42, 10), outfit)); l.position.set(x, 0.21, 0); rig.add(l); return l; });
      const torso = ink(new T.Mesh(new T.CylinderGeometry(0.28, 0.36, 0.62, 16), outfit)); torso.position.y = 0.72; torso.castShadow = true; rig.add(torso);
      const logo = new T.Mesh(new T.CircleGeometry(0.17, 24), new T.MeshBasicMaterial({ map: badge(a.mark, a.color) })); logo.position.set(0, 0.76, 0.33); logo.rotation.x = -0.12; rig.add(logo);
      const arms = [-1, 1].map((sd) => { const p = new T.Group(); p.position.set(0.36 * sd, 0.98, 0); const m = ink(new T.Mesh(new T.CylinderGeometry(0.07, 0.065, 0.46, 10), outfit)); m.position.y = -0.23; p.add(m);
        const h = ink(new T.Mesh(new T.SphereGeometry(0.09, 12, 10), skin)); h.position.y = -0.5; p.add(h); p.rotation.z = 0.15 * sd; rig.add(p); return p; });
      const head = new T.Group(); head.position.y = 1.52; rig.add(head);
      const face = ink(new T.Mesh(new T.SphereGeometry(0.5, 28, 20), skin), 1.05); face.scale.set(1, 0.94, 0.92); face.castShadow = true; head.add(face);
      const cap = ink(new T.Mesh(new T.SphereGeometry(0.54, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hair), 1.04); cap.position.set(0, 0.06, -0.04); cap.rotation.x = -0.25; head.add(cap);
      [-0.3, -0.1, 0.1, 0.3].forEach((x, i) => { const f = new T.Mesh(new T.ConeGeometry(0.12, 0.34, 8), hair); f.position.set(x, 0.2, 0.36); f.rotation.set(Math.PI + 0.5, 0, (i - 1.5) * 0.25); head.add(f); });
      [-1, 1].forEach((sd) => { const t2 = new T.Mesh(new T.ConeGeometry(0.13, 0.5, 8), hair); t2.position.set(0.44 * sd, -0.12, -0.02); t2.rotation.z = Math.PI - 0.15 * sd; head.add(t2); });
      const white = new T.MeshBasicMaterial({ color: 0xffffff }), iris = new T.MeshBasicMaterial({ color: new T.Color(a.color).lerp(new T.Color(0x0b1020), 0.45) }), dark = new T.MeshBasicMaterial({ color: 0x14101e });
      [-0.17, 0.17].forEach((x) => { const e = new T.Group(); e.position.set(x, -0.02, 0.445);
        const w = new T.Mesh(new T.CircleGeometry(0.1, 20), white); w.scale.y = 1.35; const ir = new T.Mesh(new T.CircleGeometry(0.075, 20), iris); ir.scale.y = 1.3; ir.position.set(0, -0.02, 0.002);
        const pu = new T.Mesh(new T.CircleGeometry(0.035, 16), dark); pu.position.set(0, -0.02, 0.004); const hl = new T.Mesh(new T.CircleGeometry(0.025, 12), white); hl.position.set(0.03, 0.04, 0.006);
        const lid = new T.Mesh(new T.PlaneGeometry(0.22, 0.03), dark); lid.position.set(0, 0.135, 0.005); e.add(w, ir, pu, hl, lid); e.rotation.y = x * 0.9; head.add(e); });
      [-0.3, 0.3].forEach((x) => { const bl = new T.Mesh(new T.CircleGeometry(0.06, 16), new T.MeshBasicMaterial({ color: 0xff9db0, transparent: true, opacity: 0.6 })); bl.position.set(x, -0.16, 0.41); bl.rotation.y = x * 0.9; head.add(bl); });
      const mouth = new T.Mesh(new T.TorusGeometry(0.05, 0.012, 6, 12, Math.PI), dark); mouth.position.set(0, -0.2, 0.46); mouth.rotation.z = Math.PI; head.add(mouth);
      return { g, rig, arms, legs, head, outfit, skin };
    }
    function makePerson(a) {
      if (ANIME) {
        const { g, rig, arms, legs, head } = makeAnime(a);
        const before = rig.children.length; addProps(a, rig, arms, g);
        rig.children.slice(before).forEach((c) => { if (c.position.y > 1.9) c.position.y += 0.3; });
        const halo = new T.Mesh(new T.TorusGeometry(0.22, 0.04, 8, 24), new T.MeshBasicMaterial({ color: COLORS[a.health] || COLORS.unk })); halo.rotation.x = Math.PI / 2; halo.position.y = 2.75; g.add(halo);
        Object.assign(g.userData, { id: a.id, rig, arms, legs, head, halo, a }); g.traverse((o) => (o.userData.id = a.id)); return g;
      }
      const g = new T.Group(); const body = M(a.body), skin = M(a.color);
      const rig = new T.Group(); g.add(rig);
      const legs = [-0.17, 0.17].map((x) => { const l = new T.Mesh(new T.BoxGeometry(0.2, 0.55, 0.22), body); l.position.set(x, 0.28, 0); l.castShadow = true; rig.add(l); return l; });
      const torso = new T.Mesh(new T.BoxGeometry(0.72, 0.78, 0.46), body); torso.position.y = 0.95; torso.castShadow = true; rig.add(torso);
      const logo = new T.Mesh(new T.PlaneGeometry(0.42, 0.42), new T.MeshBasicMaterial({ map: badge(a.mark, a.color), transparent: true })); logo.position.set(0, 1.0, 0.235); rig.add(logo);
      const arms = [-1, 1].map((s) => { const p = new T.Group(); p.position.set(0.47 * s, 1.27, 0); const m = new T.Mesh(new T.BoxGeometry(0.18, 0.62, 0.2), body); m.position.y = -0.3; m.castShadow = true; p.add(m);
        const h = new T.Mesh(new T.BoxGeometry(0.17, 0.17, 0.17), skin); h.position.y = -0.66; p.add(h); rig.add(p); return p; });
      const head = new T.Mesh(new T.BoxGeometry(0.62, 0.58, 0.58), skin); head.position.y = 1.68; head.castShadow = true; rig.add(head);
      [-0.13, 0.13].forEach((x) => { const e = new T.Mesh(new T.BoxGeometry(0.08, 0.1, 0.02), M(0x0b1020)); e.position.set(x, 1.72, 0.3); rig.add(e); });
      addProps(a, rig, arms, g);
      const halo = new T.Mesh(new T.TorusGeometry(0.22, 0.04, 8, 24), new T.MeshBasicMaterial({ color: COLORS[a.health] || COLORS.unk })); halo.rotation.x = Math.PI / 2; halo.position.y = 2.75; g.add(halo);
      Object.assign(g.userData, { id: a.id, rig, arms, legs, head, halo, a });
      g.traverse((o) => (o.userData.id = a.id));
      return g;
    }
    function makeRoom(a, ang) {
      const r = 8.2, x = Math.sin(ang) * r, z = Math.cos(ang) * r;
      const room = new T.Group(); room.position.set(x, 0, z); room.rotation.y = ang + Math.PI;
      const floor = box(3.6, 0.3, 3.6, new T.Color(a.color).lerp(new T.Color(0x0b1020), 0.35)); floor.position.y = -0.15; room.add(floor);
      const wall = box(3.6, 1.4, 0.15, new T.Color(a.color).lerp(new T.Color(0xffffff), 0.15)); wall.position.set(0, 0.7, -1.72); room.add(wall);
      const desk = box(1.6, 0.08, 0.8, 0xf1efe8); desk.position.set(0, 0.78, -0.9); room.add(desk);
      [[-0.72, -0.35], [0.72, -0.35], [-0.72, 0.35], [0.72, 0.35]].forEach(([dx, dz]) => { const l = box(0.07, 0.78, 0.07, 0x55605f); l.position.set(dx, 0.39, -0.9 + dz); room.add(l); });
      const mon = box(0.8, 0.5, 0.05, 0x1c2526); mon.position.set(0, 1.12, -1.2); room.add(mon);
      const scr = new T.Mesh(new T.PlaneGeometry(0.72, 0.42), new T.MeshBasicMaterial({ color: a.color })); scr.position.set(0, 1.12, -1.17); room.add(scr);
      if (a.prop === 'car') { const car = box(0.5, 0.16, 0.24, 0xe03a3a); car.position.set(0.55, 0.9, -0.75); room.add(car); }
      if (a.mode === 'building') { [[-1.2, 0.2], [-1.0, 0.9], [1.2, 0.5]].forEach(([cx, cz], i) => { const c = box(0.5, 0.5, 0.5, 0xc08a4b); c.position.set(cx, 0.25 + (i === 1 ? 0.5 : 0), cz); room.add(c); }); }
      const ring = new T.Mesh(new T.RingGeometry(1.95, 2.15, 48), new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, side: T.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; room.add(ring);
      if (DAY !== 'dia') { const on = a.mode !== 'sleeping'; const lamp = new T.Mesh(new T.SphereGeometry(0.12, 12, 10), new T.MeshBasicMaterial({ color: on ? 0xffd58a : 0x3a3f55 })); lamp.position.set(-0.6, 1.0, -1.0); room.add(lamp);
        if (on) { const pl = new T.PointLight(0xffc77a, DAY === 'noche' ? 1.1 : 0.6, 4.5); pl.position.set(0, 1.6, -0.4); room.add(pl); } }
      scene.add(room);
      const p = makePerson(a); room.add(p); p.position.set(0, 0, -0.1);
      Object.assign(p.userData, { screen: scr, room, ring, ang, home: new T.Vector3(0, 0, -0.1) });
      return p;
    }
    const people = [];
    // zonas: cada una es un sector de 120 grados con su piso, su letrero y sus salas
    const SPAN = (Math.PI * 2) / cast.zones.length, OFF = Math.PI / 6;
    cast.zones.forEach((z, zi) => {
      z.start = OFF + zi * SPAN; z.mid = z.start + SPAN / 2;
      const zc = new T.Color(z.color);
      const fl = new T.Mesh(new T.RingGeometry(5.2, 14.6, 48, 1, z.start - Math.PI / 2 + 0.02, SPAN - 0.04), new T.MeshBasicMaterial({ color: zc.clone().lerp(new T.Color(0x0b1020), DAY === 'noche' ? 0.8 : 0.68), side: T.DoubleSide }));
      fl.rotation.x = -Math.PI / 2; fl.position.y = -0.32; scene.add(fl);
      const edge = new T.Mesh(new T.RingGeometry(14.45, 14.75, 48, 1, z.start - Math.PI / 2 + 0.02, SPAN - 0.04), new T.MeshBasicMaterial({ color: zc, side: T.DoubleSide }));
      edge.rotation.x = -Math.PI / 2; edge.position.y = -0.3; scene.add(edge);
      const a0 = z.start; const wall = box(0.12, 0.5, 9.2, 0x2a3566); wall.position.set(Math.sin(a0) * 9.9, -0.05, Math.cos(a0) * 9.9); wall.rotation.y = a0; scene.add(wall);
      z.apps.forEach((a, j) => people.push(makeRoom(a, z.start + ((j + 0.5) / z.apps.length) * SPAN)));
    });
    const centerPos = { genesis: [0, 0, 2.6], deut: [-2.7, 0, -0.9], apoc: [2.7, 0, -0.9], prov: [0, 0, -3.0] };
    cast.bible.forEach((a) => { const p = makePerson(a); p.position.set(...centerPos[a.id]); p.scale.setScalar(a.id === 'genesis' ? 1.15 : 1); p.userData.home = p.position.clone(); scene.add(p); people.push(p); });

    // robots de las tareas programadas, en un anillo exterior entre las salas
    const TC = { ok: 0x4ade80, warn: 0xfacc15, bad: 0xf87171, unk: 0x6b7280 };
    const centerSpots = [[-3.6, 2.0], [3.6, 2.0], [-3.9, -2.6], [3.9, -2.6]]; let cs = 0;
    cast.tasks.forEach((t, i) => {
      const z = cast.zones.find((x) => x.id === t.zone); let ang, px, pz;
      if (z) { const j = z.tasks.indexOf(t); ang = z.start + ((j + 0.5) / z.tasks.length) * SPAN; px = Math.sin(ang) * 12.4; pz = Math.cos(ang) * 12.4; }
      else { const c = centerSpots[cs++ % centerSpots.length]; px = c[0]; pz = c[1]; ang = Math.atan2(px, pz); }
      const g = new T.Group(); g.position.set(px, 0, pz); g.rotation.y = ang;
      const rig = new T.Group(); g.add(rig);
      const pad = new T.Mesh(new T.CylinderGeometry(0.75, 0.85, 0.15, 24), M(0x18213f)); pad.position.y = 0.07; g.add(pad);
      const bodyM = M(t.color, { metalness: 0.3, roughness: 0.4 });
      const body = new T.Mesh(new T.BoxGeometry(0.7, 0.7, 0.5), bodyM); body.position.y = 0.75; body.castShadow = true; rig.add(body);
      const head = new T.Mesh(new T.SphereGeometry(0.33, 20, 14), M(0xe5e7eb, { metalness: 0.4, roughness: 0.3 })); head.position.y = 1.35; head.castShadow = true; rig.add(head);
      const visor = new T.Mesh(new T.BoxGeometry(0.42, 0.12, 0.05), new T.MeshBasicMaterial({ color: 0x38bdf8 })); visor.position.set(0, 1.38, 0.3); rig.add(visor);
      const ant = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.3), M(0x9ca3af)); ant.position.y = 1.8; rig.add(ant);
      const bulb = new T.Mesh(new T.SphereGeometry(0.09, 12, 10), new T.MeshBasicMaterial({ color: TC[t.health] })); bulb.position.y = 1.98; rig.add(bulb);
      const logo = new T.Mesh(new T.PlaneGeometry(0.34, 0.34), new T.MeshBasicMaterial({ map: badge(t.mark, t.color), transparent: true })); logo.position.set(0, 0.78, 0.26); rig.add(logo);
      const arms = [-1, 1].map((sd) => { const a = new T.Mesh(new T.BoxGeometry(0.12, 0.45, 0.12), bodyM); a.position.set(0.45 * sd, 0.78, 0); rig.add(a); return a; });
      const halo = new T.Mesh(new T.TorusGeometry(0.16, 0.03, 6, 20), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0 })); g.add(halo);
      const ring = new T.Mesh(new T.RingGeometry(0.9, 1.02, 40), new T.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.16; g.add(ring);
      Object.assign(g.userData, { id: t.id, rig, arms, legs: [], head, halo, a: Object.assign({ mode: 'robot', say: t.say }, t), robot: true, bulb, visor, ring, ang });
      g.traverse((o) => (o.userData.id = t.id));
      scene.add(g); people.push(g);
    });

    people.forEach((p) => {
      const m = p.userData.a.mode;
      const ic = m === 'alert' ? sprite('!', '#facc15', 0.7) : m === 'sleeping' ? sprite('z', '#c7d2fe', 0.55) : m === 'nodata' ? sprite('?', '#97a0c3', 0.6) : null;
      if (ic) { ic.position.y = 3.25; p.add(ic); p.userData.icon = ic; }
    });

    const ztags = cast.zones.map((z) => { const el = document.createElement('button'); el.className = 'ztag'; el.dataset.zone = z.id; el.style.setProperty('--zc', z.color);
      el.innerHTML = `<span class="dot" style="background:${esc(z.color)}"></span>${esc(z.name)}`; el.setAttribute('aria-label', 'Ver la zona ' + z.name); fig.appendChild(el);
      return { el, pos: new T.Vector3(Math.sin(z.mid) * 15.6, 0.2, Math.cos(z.mid) * 15.6) }; });
    const tags = people.map((p) => { const el = document.createElement('button'); el.className = 'tag3d' + (p.userData.robot ? ' robot' : ''); if (p.userData.robot) el.dataset.task = p.userData.id; else el.dataset.open = p.userData.id;
      const a = p.userData.a; el.setAttribute('aria-label', a.name);
      el.innerHTML = `<i class="mk" style="background:${esc(a.color)}">${esc(a.mark || a.name[0])}</i><b>${esc(a.name)}</b><span>${esc((a.say || [])[0] || '')}</span>`;
      el.classList.add('quiet');
      const loud = ['alert', 'sleeping', 'idea', 'celebrating'].includes(a.mode) || p.userData.walk || (p.userData.robot && (a.health === 'warn' || a.health === 'bad'));
      const prio = p.userData.robot ? (loud ? 30 : 20) : a.id === 'genesis' ? 66 : a.bible ? 60 : loud ? 80 : 50;
      const t = { el, p, n: 0, prio, loud, x: 0, y: 0, w: 0, h: 0, hover: false };
      el.addEventListener('pointerenter', () => { t.hover = true; }); el.addEventListener('pointerleave', () => { t.hover = false; });
      el.addEventListener('focus', () => { t.hover = true; }); el.addEventListener('blur', () => { t.hover = false; });
      fig.appendChild(el); return t; });
    // ordenar carteles: el mas importante gana, los demas se achican o se esconden si se pisan
    let frameN = 0;
    function declutter() {
      frameN++;
      const zoomed = cur.zoom > 1.45;
      const ranked = tags.slice().sort((a, b) => ((b.p.userData.id === selected ? 1000 : 0) + (b.hover ? 900 : 0) + b.prio) - ((a.p.userData.id === selected ? 1000 : 0) + (a.hover ? 900 : 0) + a.prio));
      let louds = 0;
      ranked.forEach((t) => { const sel = t.p.userData.id === selected; const talk = sel || t.hover || (t.loud && !t.p.userData.robot && louds < 2 && !selected);
        if (talk && !sel && !t.hover) louds++;
        const mini = !!t.p.userData.robot && !zoomed && !sel && !t.hover, key = (talk ? 1 : 0) + (mini ? 2 : 0);
        if (key !== t.key) { t.el.classList.toggle('quiet', !talk); t.el.classList.toggle('mini', mini); t.key = key; t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; } });
      if (frameN % 30 === 1) tags.forEach((t) => { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; });
      const W = fig.clientWidth, H = fig.clientHeight;
      // zonas sin tapar los botones: se quedan dentro de la escena
      const placed = [{ x: W - 62, y: H - 170, w: 62, h: 170 }, { x: 0, y: 0, w: W, h: 52 }];
      ztags.forEach((z) => { const zw = z.w || (z.w = z.el.offsetWidth), zh = z.h || (z.h = z.el.offsetHeight);
        let x = Math.min(W - zw / 2 - 70, Math.max(zw / 2 + 8, z.x)), y = Math.min(H - zh / 2 - 34, Math.max(zh / 2 + 58, z.y));
        z.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; placed.push({ x: x - zw / 2, y: y - zh / 2, w: zw, h: zh }); });
      const hit = (a) => placed.some((b) => a.x < b.x + b.w + 4 && a.x + a.w + 4 > b.x && a.y < b.y + b.h + 3 && a.y + a.h + 3 > b.y);
      ranked.forEach((t) => {
        if (t.behind) { t.el.classList.add('hid'); return; }
        let box = { x: t.x - t.w / 2, y: t.y - t.h, w: t.w, h: t.h }, dy = 0;
        if (hit(box) && t.key & 1 && !(t.p.userData.id === selected || t.hover)) { t.el.classList.add('quiet'); t.key &= ~1; t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; box = { x: t.x - t.w / 2, y: t.y - t.h, w: t.w, h: t.h }; }
        if (hit(box)) { const b2 = Object.assign({}, box, { y: box.y - t.h - 4 }); if (!hit(b2)) { box = b2; dy = -t.h - 4; } }
        const free = !hit(box), must = t.p.userData.id === selected || t.hover;
        t.el.classList.toggle('hid', !free && !must);
        if (free || must) placed.push(box);
        t.el.style.transform = `translate(${t.x}px,${t.y + dy}px) translate(-50%,-100%)`;
      });
    }
    setInterval(() => tags.forEach((t) => { const s = t.p.userData.a.say || []; if (s.length > 1) { t.n = (t.n + 1) % s.length; t.el.querySelector('span').textContent = s[t.n]; } }), 5000);

    // camara: gira, se acerca y vuela a una sala
    const cur = { yaw: Math.PI / 4, zoom: 1, look: new T.Vector3(0, 0.8, 0) }, goal = { yaw: Math.PI / 4, zoom: 1, look: new T.Vector3(0, 0.8, 0) };
    let drag = null, moved = 0;
    const sizeNow = () => { const w = fig.clientWidth, h = fig.clientHeight; if (!w || !h) return false; const s = (w < 560 ? 15.5 : 12.5) / cur.zoom;
      if (cv.width !== Math.round(w * R.getPixelRatio()) || cv.height !== Math.round(h * R.getPixelRatio())) R.setSize(w, h, false);
      cam.left = -s * w / h; cam.right = s * w / h; cam.top = s; cam.bottom = -s; cam.updateProjectionMatrix(); return true; };
    const place = () => { const d = 30; cam.position.set(cur.look.x + Math.sin(cur.yaw) * d, cur.look.y + d * 0.82, cur.look.z + Math.cos(cur.yaw) * d); cam.lookAt(cur.look); };
    const ZMIN = 0.6, ZMAX = 3.6, clampZ = (z) => Math.min(ZMAX, Math.max(ZMIN, z));
    const ray = new T.Raycaster(), v2 = new T.Vector2(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0), gp = new T.Vector3();
    const groundAt = (cx, cy) => { const r = cv.getBoundingClientRect(); v2.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(v2, cam); return ray.ray.intersectPlane(ground, gp) ? gp.clone() : null; };
    const zoomBy = (f, cx, cy) => { const nz = clampZ(goal.zoom * f); if (cx != null && f > 1) { const p = groundAt(cx, cy); if (p) { const k = 1 - goal.zoom / nz; goal.look.x += (p.x - goal.look.x) * k; goal.look.z += (p.z - goal.look.z) * k; } } goal.zoom = nz; if (nz <= 1.001) goal.look.set(0, 0.8, 0); };
    const pts = new Map(); let pinch = null;
    cv.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: goal.zoom }; drag = null; moved = 99; } else { drag = { x: e.clientX, y: e.clientY }; moved = 0; } });
    cv.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); goal.zoom = clampZ(pinch.z * d / pinch.d); return; }
      if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy);
      if (e.shiftKey || e.buttons === 2 || (goal.zoom > 1.2 && Math.abs(dy) > Math.abs(dx))) { const s = 0.045 / goal.zoom, c = Math.cos(cur.yaw), sn = Math.sin(cur.yaw);
        goal.look.x -= (dx * c - dy * sn) * s; goal.look.z -= (-dx * sn - dy * c) * s; goal.look.x = Math.max(-16, Math.min(16, goal.look.x)); goal.look.z = Math.max(-16, Math.min(16, goal.look.z)); cur.look.copy(goal.look); }
      else { goal.yaw -= dx * 0.007; cur.yaw = goal.yaw; } drag.x = e.clientX; drag.y = e.clientY; });
    const endPt = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
    cv.addEventListener('pointercancel', endPt);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    fig.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX, e.clientY); }, { passive: false });
    cv.addEventListener('dblclick', (e) => zoomBy(1.6, e.clientX, e.clientY));
    { const z = document.createElement('div'); z.className = 'zoom3d'; z.style.cssText = 'position:absolute;right:10px;bottom:10px;z-index:3;display:flex;flex-direction:column;gap:6px';
      const mk = (t, l, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-label', l);
        b.style.cssText = 'width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:rgba(11,16,32,.8);color:#fff;font:700 20px/1 inherit;cursor:pointer'; b.addEventListener('click', f); z.appendChild(b); };
      mk('+', 'Acercar', () => zoomBy(1.35)); mk('\u2212', 'Alejar', () => zoomBy(1 / 1.35)); mk('\u2302', 'Ver toda la oficina', () => { overview(); if (view) view.highlight(null); });
      fig.appendChild(z); }
    fig.tabIndex = 0; fig.addEventListener('keydown', (e) => { if (e.key === '+' || e.key === '=') zoomBy(1.25); else if (e.key === '-') zoomBy(0.8); else if (e.key === '0') overview(); });
    cv.addEventListener('pointerup', (e) => { endPt(e); drag = null; if (moved > 6) return; groundAt(e.clientX, e.clientY);
      const hit = ray.intersectObjects(people, true)[0]; if (!hit) return; const id = hit.object.userData.id;
      if (cast.tasks.some((x) => x.id === id)) { focus(id); setTimeout(() => openTask(id), 650); } else goTo(id); });

    let lit = null;
    function focus(id) {
      selected = id;
      const p = people.find((x) => x.userData.id === id); if (!p) return;
      const w = new T.Vector3(); p.getWorldPosition(w);
      goal.look.set(w.x, 0.8, w.z); goal.zoom = innerWidth < 560 ? 1.9 : 1.6;
      if (p.userData.ang != null) { let a = p.userData.ang; while (a - goal.yaw > Math.PI) a -= Math.PI * 2; while (goal.yaw - a > Math.PI) a += Math.PI * 2; goal.yaw = a; }
    }
    let pending = null;
    function goTo(id) { focus(id); clearTimeout(pending); const a = cast.all.find((x) => x.id === id); pending = setTimeout(() => openApp(id), a && a.bible ? 0 : 700); }
    function overview() { goal.look.set(0, 0.8, 0); goal.zoom = 1; selected = null; }
    function highlight(ids) { lit = ids; tags.forEach((t) => t.el.classList.toggle('dim', !!ids && !ids.includes(t.p.userData.id))); }
    let talking = false;
    function zone(id) { const z = cast.zones.find((x) => x.id === id); if (!z) return; goal.look.set(Math.sin(z.mid) * 9.5, 0.8, Math.cos(z.mid) * 9.5); goal.zoom = innerWidth < 560 ? 1.35 : 1.25;
      let a = z.mid; while (a - goal.yaw > Math.PI) a -= Math.PI * 2; while (goal.yaw - a > Math.PI) a += Math.PI * 2; goal.yaw = a; }
    view = { focus, overview, highlight, goTo, zone, talk: (on) => { talking = on; } };

    const gen = people.find((p) => p.userData.id === 'genesis');
    const order = people.filter((p) => p.userData.room).sort((x, y) => { const w = (p) => ({ alert: 0, sleeping: 1 }[p.userData.a.mode] ?? (p.userData.a.health === 'warn' ? 2 : 3)); return w(x) - w(y); });
    let stop = -1, stopUntil = 0, target = gen.userData.home.clone();
    const tmp = new T.Vector3();
    function nextStop(t) {
      stop = (stop + 1) % (order.length + 1);
      if (stop === order.length) { target = gen.userData.home.clone(); stopUntil = t + 3; return; }
      const p = order[stop]; p.getWorldPosition(tmp); target = tmp.clone().multiplyScalar(0.72); target.y = 0;
      const m = p.userData.a.mode; stopUntil = t + (m === 'alert' || m === 'sleeping' || p.userData.a.health === 'warn' ? 4 : 1.5);
    }

    // las apps que necesitan ayuda caminan hasta la sala de mando y levantan la mano
    people.filter((p) => p.userData.room && (p.userData.a.mode === 'alert' || (p.userData.a.mode === 'working' && (p.userData.a.health === 'warn' || p.userData.a.health === 'bad')))).forEach((p, j) => {
      const ang = p.userData.ang, w = new T.Vector3(Math.sin(ang) * 5.0, 0, Math.cos(ang) * 5.0); p.userData.room.updateMatrixWorld(true);
      p.userData.walk = { from: p.userData.home.clone(), to: p.userData.room.worldToLocal(w), off: j * 3.5 }; });
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const v3 = new T.Vector3(); let last = 0;
    (function loop(ms) {
      requestAnimationFrame(loop);
      const t = ms / 1000, dt = Math.min(0.05, t - last); last = t;
      if (!sizeNow()) return; // la oficina esta oculta (ficha u otra pestaña)
      const k = calm ? 1 : Math.min(1, dt * 4);
      cur.yaw += (goal.yaw - cur.yaw) * k; cur.zoom += (goal.zoom - cur.zoom) * k; cur.look.lerp(goal.look, k);
      place();
      core.scale.setScalar(1 + Math.sin(t * 2) * 0.05);
      people.forEach((p, i) => {
        const u = p.userData, m = u.a.mode, sel = u.id === selected, on = !!lit && lit.includes(u.id);
        if (u.robot) {
          if (u.ring) u.ring.material.opacity = sel ? 0.9 : on ? 0.4 + Math.sin(t * 4) * 0.2 : 0;
          if (!calm) { u.rig.position.y = 0.12 + Math.sin(t * 2 + i) * 0.08; u.bulb.material.opacity = 1; u.bulb.scale.setScalar(u.a.health === 'warn' || u.a.health === 'bad' ? 1 + Math.abs(Math.sin(t * 5)) * 0.6 : 1);
            u.visor.material.color.setHSL(0.55, 0.9, u.a.last ? 0.55 + Math.sin(t * 3 + i) * 0.15 : 0.25);
            if (u.a.last) { u.arms[0].rotation.x = Math.sin(t * 6 + i) * 0.5; u.arms[1].rotation.x = -Math.sin(t * 6 + i) * 0.5; } }
          const tg = tags[i]; v3.set(0, 2.5, 0); p.localToWorld(v3); v3.project(cam); tg.behind = v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1;
          tg.x = (v3.x * 0.5 + 0.5) * fig.clientWidth; tg.y = (-v3.y * 0.5 + 0.5) * fig.clientHeight;
          tg.el.classList.toggle('sel', sel); return;
        }
        u.halo.position.y = 2.75 + Math.sin(t * 2 + i) * 0.06; u.halo.rotation.z = t;
        if (u.ring) u.ring.material.opacity = sel ? 0.9 : on ? 0.45 + Math.sin(t * 4) * 0.25 : 0;
        if (!calm) {
          const [la, ra] = u.arms;
          if (m === 'working' || m === 'idea') { u.rig.position.y = -0.18; la.rotation.x = -1.1 + Math.sin(t * 14 + i) * 0.15; ra.rotation.x = -1.1 + Math.sin(t * 14 + i + 1.5) * 0.15; if (u.screen) u.screen.material.color.setHSL(((t * 0.05) + i * 0.1) % 1, 0.55, 0.6); }
          if (m === 'alert') { u.rig.position.y = Math.abs(Math.sin(t * 6)) * 0.12; ra.rotation.x = -2.6 + Math.sin(t * 8) * 0.3; la.rotation.x = 0; }
          if (m === 'sleeping') { u.rig.position.y = -0.18; u.head.rotation.x = 0.45; la.rotation.x = -1.3; ra.rotation.x = -1.3; if (u.icon) { u.icon.position.y = 3.1 + ((t * 0.5) % 1) * 0.6; u.icon.material.opacity = 1 - ((t * 0.5) % 1); } if (u.screen) u.screen.material.color.set('#1e2440'); }
          if (m === 'nodata') { u.rig.rotation.y = Math.sin(t * 0.8 + i) * 0.5; la.rotation.z = 0.2; }
          if (m === 'building') { ra.rotation.x = -1.6 + Math.sin(t * 9) * 0.9; }
          if (m === 'celebrating') { u.rig.position.y = Math.abs(Math.sin(t * 5)) * 0.4; u.rig.rotation.y = t * 2; la.rotation.z = 2.6; ra.rotation.z = -2.6; }
          if (u.icon && m !== 'sleeping') u.icon.position.y = 3.25 + Math.sin(t * 3) * 0.08;
          if (u.bulb) { u.bulb.material.color.setHSL(0.14, 1, 0.6 + Math.sin(t * 4) * 0.15); u.rig.position.y = 0.25 + Math.sin(t * 1.5) * 0.15; }
          if (u.id === 'deut' && m === 'alert') ra.rotation.x = -1.2 + Math.sin(t * 10) * 0.25;
          if ((sel || on) && m !== 'celebrating' && m !== 'nodata') u.rig.rotation.y = Math.sin(t * 3) * 0.25;
          if (u.walk) { const c = (t + u.walk.off) % 16, W = u.walk; let f, mv = 0;
            if (c < 3) { f = c / 3; mv = 1; } else if (c < 8) f = 1; else if (c < 11) { f = 1 - (c - 8) / 3; mv = -1; } else f = 0;
            p.position.lerpVectors(W.from, W.to, f * f * (3 - 2 * f));
            if (mv) { const sw = Math.sin(t * 10) * 0.5; u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw; la.rotation.x = -sw; ra.rotation.x = sw; u.rig.position.y = 0; p.rotation.y = mv > 0 ? 0 : Math.PI; if (u.screen) u.screen.material.color.set(u.a.color); }
            else { u.legs.forEach((l) => (l.rotation.x = 0)); p.rotation.y = 0; if (f === 1) { u.rig.position.y = Math.abs(Math.sin(t * 6)) * 0.1; ra.rotation.x = -2.7 + Math.sin(t * 8) * 0.3; la.rotation.x = 0; } } }
          if (u.orb) { u.orb.rotation.y = t * 1.5; u.orb.position.y = 2.4 + Math.sin(t * 2) * 0.1; }
          if (u.id === 'genesis' && talking) { u.arms[0].rotation.x = -0.6 + Math.sin(t * 7) * 0.4; u.rig.position.y = Math.abs(Math.sin(t * 9)) * 0.05; }
        }
        const tg = tags[i]; v3.set(0, 3.6, 0); p.localToWorld(v3); v3.project(cam); tg.behind = v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1;
        tg.x = (v3.x * 0.5 + 0.5) * fig.clientWidth; tg.y = (-v3.y * 0.5 + 0.5) * fig.clientHeight;
        tg.el.classList.toggle('sel', sel);
      });
      ztags.forEach((z) => { v3.copy(z.pos).project(cam); z.x = (v3.x * 0.5 + 0.5) * fig.clientWidth; z.y = (-v3.y * 0.5 + 0.5) * fig.clientHeight; z.el.classList.toggle('on', zoneOn === z.el.dataset.zone); });
      if (!calm && gen && !talking) {
        const pos = gen.position, d = target.clone().sub(pos); d.y = 0; const dist = d.length();
        if (dist > 0.1) { d.normalize(); pos.addScaledVector(d, Math.min(dist, dt * 2.6)); gen.rotation.y = Math.atan2(d.x, d.z);
          const sw = Math.sin(t * 10) * 0.5; gen.userData.legs[0].rotation.x = sw; gen.userData.legs[1].rotation.x = -sw; gen.userData.arms[0].rotation.x = -sw; gen.userData.arms[1].rotation.x = sw; }
        else { gen.userData.legs.forEach((l) => (l.rotation.x = 0)); gen.userData.arms[1].rotation.x = -1.2; if (t > stopUntil) nextStop(t); }
      }
      declutter();
      R.render(scene, cam);
    })(0);
  }

  /* ---------- arranque ---------- */
  fetch('data/status.json', { cache: 'no-store' }).then((r) => r.json()).then((st) => {
    cast = buildCast(st);
    renderSummary(st); renderActions(); renderToday(st); scene3d();
    const h = location.hash.slice(1);
    if (h.startsWith('app-')) openApp(h.slice(4)); else if (h.startsWith('task-')) openTask(h.slice(5)); else showCard('genesis');
  }).catch(() => { $('#ofTitle').textContent = 'No pude leer el estado de tus apps'; });
})();

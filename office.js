/* Oficina 3D: cada app es una personita que actua segun su seguimiento.
   Datos: data/status.json (lo escriben Genesis, Apocalipsis y Deuteronomio en sus rondas programadas).
   Modos: working (escribe en su escritorio), alert (de pie con "!"), sleeping (Zzz), nodata (con un enchufe y "?"),
   building (martillando), celebrating (salta). Genesis hace rondas por las salas y se queda donde hay problemas. */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);
  const COLORS = { ok: '#4ade80', warn: '#facc15', bad: '#f87171', unk: '#97a0c3', build: '#60a5fa' };
  const MODE_TXT = { working: 'Trabajando', alert: 'Necesita atención', sleeping: 'Sin uso', nodata: 'Sin seguimiento', building: 'En construcción', celebrating: '¡Más uso que la semana pasada!' };
  const NOW = new Date();

  /* ---------- inteligencia: de los datos al comportamiento ---------- */
  function modeFor(a) {
    if (a.health === 'build') return 'building';
    if (!a.tracking) return 'nodata';
    if (a.health === 'bad') return 'alert';
    if (a.lastActivityDays != null && a.lastActivityDays >= 5) return 'sleeping';
    if (a.usage7 > 0 && a.usagePrev7 > 0 && a.usage7 >= a.usagePrev7 * 1.3) return 'celebrating';
    return 'working';
  }
  function daysTo(d) { return Math.ceil((new Date(d + 'T12:00:00-07:00') - NOW) / 864e5); }

  function buildCast(st) {
    const apps = st.apps.map((a) => Object.assign({}, a, { mode: modeFor(a) }));
    const sick = apps.filter((a) => a.mode === 'alert' || a.mode === 'sleeping' || a.health === 'warn');
    const next = (st.deut.deadlines || []).map((d) => Object.assign({ days: daysTo(d.date) }, d)).filter((d) => d.days >= 0).sort((x, y) => x.days - y.days);
    const genesis = { id: 'genesis', name: 'Genesis', role: 'Health check de todas tus apps', color: '#fff6dc', body: '#e8b931', mark: '✦', prop: 'halo',
      health: apps.some((a) => a.health === 'bad') ? 'bad' : sick.length ? 'warn' : 'ok', mode: 'patrol', say: st.genesis.say || [], summary: st.genesis.summary,
      actions: apps.flatMap((a) => (a.actions || []).map((x) => Object.assign({ app: a.name }, x))).sort((x, y) => (x.prio || 9) - (y.prio || 9)) };
    const deut = { id: 'deut', name: 'Deuteronomio', role: 'Taxes: fechas y qué guardar', color: '#2e7d5b', body: '#173f2f', mark: '§', prop: 'book',
      health: next[0] && next[0].days <= 30 ? 'warn' : 'ok', mode: next[0] && next[0].days <= 30 ? 'alert' : 'working', deadlines: next,
      say: [next[0] ? 'Faltan ' + next[0].days + ' días: ' + next[0].title.toLowerCase() + '.' : 'Sin fechas cerca.'].concat(st.deut.say || []), actions: [] };
    const apoc = { id: 'apoc', name: 'Apocalipsis', role: 'Ideas de mejora para tus apps', color: '#ff6b4a', body: '#4a1d14', mark: 'Ω', prop: 'bulb',
      health: 'ok', mode: (st.apoc.ideas || []).length ? 'idea' : 'working', ideas: st.apoc.ideas || [], say: st.apoc.say || [], actions: [] };
    return { apps, bible: [genesis, deut, apoc], all: [genesis, deut, apoc].concat(apps) };
  }

  /* ---------- paneles ---------- */
  let cast = null, selected = null;
  function renderSummary(st) {
    const c = { trabajando: 0, atencion: 0, sinDatos: 0 };
    cast.apps.forEach((a) => { if (a.mode === 'nodata') c.sinDatos++; else if (a.mode === 'alert' || a.mode === 'sleeping' || a.health === 'warn') c.atencion++; else c.trabajando++; });
    $('#ofTitle').textContent = cast.bible[0].health === 'bad' ? 'Algo está caído' : c.atencion ? c.atencion + ' apps piden un vistazo, nada caído' : 'Todo en orden';
    $('#ofStats').innerHTML = [['trabajando', c.trabajando, '#4ade80'], ['piden atención', c.atencion, '#facc15'], ['sin seguimiento', c.sinDatos, '#97a0c3']]
      .map(([t, n, col]) => `<div class="stat"><b style="color:${col}">${n}</b><span>${t}</span></div>`).join('');
    const d = new Date(st.updated);
    $('#ofUpdated').textContent = 'Última ronda: ' + d.toLocaleString('es', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + ' · ' + st.by;
  }
  function showCard(id) {
    selected = id;
    const a = cast.all.find((x) => x.id === id);
    if (!a) return;
    const health = a.health || 'unk';
    let extra = '';
    if (a.id === 'deut') extra = `<ul class="mini">${a.deadlines.map((d) => `<li><b>${esc(new Date(d.date + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'short' }))}</b> · en ${d.days} días · ${esc(d.title)}</li>`).join('')}</ul><p class="fine">Recordatorios generales del IRS, no asesoría fiscal.</p>`;
    if (a.id === 'apoc') extra = `<ul class="mini">${a.ideas.map((i) => `<li><b>${esc(i.app)}</b> · ${esc(i.text)}</li>`).join('')}</ul>`;
    if (a.id === 'genesis') extra = `<p>${esc(a.summary)}</p>`;
    const usage = a.usage7 != null ? `<dt>Uso 7 días</dt><dd>${esc(a.usage7)} clics</dd>` : '';
    const last = a.lastActivityDays != null ? `<dt>Última actividad</dt><dd>${a.lastActivityDays === 0 ? 'hoy' : 'hace ' + esc(a.lastActivityDays) + ' días'}</dd>` : '';
    const links = [['Abrir admin', a.admin], ['Ver sitio', a.site], ['Datos', a.data]].filter(([, u]) => safeUrl(u))
      .map(([t, u], i) => `<a class="btn${i ? '' : ' main'}" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`).join('');
    const acts = (a.actions || []).slice(0, a.id === 'genesis' ? 6 : 3).map(actionHtml).join('');
    $('#ofCard').innerHTML = `<div class="who"><span class="dot" style="background:${COLORS[health] || COLORS.unk}"></span>${esc(MODE_TXT[a.mode] || (a.id === 'genesis' ? 'Haciendo rondas' : 'Activo'))}</div>
      <h3>${esc(a.name)}</h3><div class="meta">${esc(a.role)}</div>
      <p class="quote">“${esc((a.say || [])[0] || '')}”</p>
      ${usage || last ? `<dl>${usage}${last}</dl>` : ''}${extra}
      ${acts ? `<h4>Qué hacer</h4>${acts}` : ''}
      ${links ? `<div class="btns">${links}</div>` : ''}`;
    $('#ofCard').hidden = false;
  }
  function actionHtml(x, i) {
    const link = safeUrl(x.link);
    return `<div class="act"><b>${x.app ? esc(x.app) + ': ' : ''}${esc(x.title)}</b><small>${esc(x.why)}</small>
      <div class="btns">${link ? `<a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Ir</a>` : ''}${x.msg ? `<button class="btn copy" data-msg="${esc(x.msg)}">Copiar mensaje</button>` : ''}</div></div>`;
  }
  function renderActions() {
    const all = cast.bible[0].actions;
    $('#acciones-list').innerHTML = all.length ? all.map(actionHtml).join('') : '<p>Nada pendiente.</p>';
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('.copy');
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.msg); b.textContent = 'Copiado'; } catch (_) { b.textContent = 'No se pudo copiar'; }
    setTimeout(() => (b.textContent = 'Copiar mensaje'), 1800);
  });

  /* ---------- escena 3D isometrica ---------- */
  function scene3d() {
    const fig = $('#ofFig'), cv = $('#ofCanvas');
    if (!window.THREE) { $('#ofHint').textContent = 'La escena 3D no cargó. Usa la lista de abajo.'; return; }
    const T = THREE;
    const R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true;
    const scene = new T.Scene();
    const cam = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
    scene.add(new T.HemisphereLight(0xdfe8ff, 0x1a2040, 0.9));
    const sun = new T.DirectionalLight(0xffffff, 0.75); sun.position.set(8, 16, 6); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 }); scene.add(sun);
    const M = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7 }, o || {}));
    const box = (w, h, d, c) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), M(c)); m.castShadow = m.receiveShadow = true; return m; };

    // cerebro compartido en el centro
    const core = new T.Mesh(new T.SphereGeometry(1.1, 32, 20), new T.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.9 }));
    core.position.y = 2.4; scene.add(core);
    const coreLight = new T.PointLight(0x38bdf8, 1.2, 14); coreLight.position.y = 2.4; scene.add(coreLight);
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

    function makePerson(a) {
      const g = new T.Group(); const body = M(a.body), skin = M(a.color);
      const rig = new T.Group(); g.add(rig);
      const legs = [-0.17, 0.17].map((x) => { const l = new T.Mesh(new T.BoxGeometry(0.2, 0.55, 0.22), body); l.position.set(x, 0.28, 0); l.castShadow = true; rig.add(l); return l; });
      const torso = new T.Mesh(new T.BoxGeometry(0.72, 0.78, 0.46), body); torso.position.y = 0.95; torso.castShadow = true; rig.add(torso);
      const logo = new T.Mesh(new T.PlaneGeometry(0.42, 0.42), new T.MeshBasicMaterial({ map: badge(a.mark, a.color), transparent: true })); logo.position.set(0, 1.0, 0.235); rig.add(logo);
      const arms = [-1, 1].map((s) => { const p = new T.Group(); p.position.set(0.47 * s, 1.27, 0); const m = new T.Mesh(new T.BoxGeometry(0.18, 0.62, 0.2), body); m.position.y = -0.3; m.castShadow = true; p.add(m);
        const h = new T.Mesh(new T.BoxGeometry(0.17, 0.17, 0.17), skin); h.position.y = -0.66; p.add(h); rig.add(p); return p; });
      const head = new T.Mesh(new T.BoxGeometry(0.62, 0.58, 0.58), skin); head.position.y = 1.68; head.castShadow = true; rig.add(head);
      [-0.13, 0.13].forEach((x) => { const e = new T.Mesh(new T.BoxGeometry(0.08, 0.1, 0.02), M(0x0b1020)); e.position.set(x, 1.72, 0.3); rig.add(e); });
      // accesorio de la marca
      const P = a.prop;
      if (P === 'hardhat') { const hat = new T.Mesh(new T.CylinderGeometry(0.36, 0.42, 0.22, 16), M(0xf2a33a)); hat.position.y = 2.04; rig.add(hat); }
      if (P === 'hammer') { const h = new T.Group(); const st = box(0.06, 0.5, 0.06, 0x8b5a2b); st.position.y = -0.25; const hd = box(0.26, 0.12, 0.12, 0x9aa4b2); hd.position.y = -0.48; h.add(st, hd); h.position.set(0, -0.62, 0.05); arms[1].add(h); }
      if (P === 'car') { const cap = box(0.64, 0.14, 0.64, 0xe03a3a); cap.position.y = 2.02; const bill = box(0.4, 0.04, 0.3, 0xe03a3a); bill.position.set(0, 1.97, 0.42); rig.add(cap, bill); }
      if (P === 'balloons') { ['#f4a7c1', '#fde68a', '#a5f3fc'].forEach((c, i) => { const b = new T.Mesh(new T.SphereGeometry(0.2, 12, 10), M(c)); b.position.set(-0.7 + i * 0.12, 2.5 + (i % 2) * 0.25, -0.1); rig.add(b);
        const s = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1.2), M(0xffffff)); s.position.set(-0.62, 1.85, -0.05); rig.add(s); }); }
      if (P === 'pin') { const pin = new T.Mesh(new T.ConeGeometry(0.18, 0.4, 16), M(0x1fb8a6)); pin.rotation.x = Math.PI; pin.position.y = 2.35; const top = new T.Mesh(new T.SphereGeometry(0.18, 16, 12), M(0x1fb8a6)); top.position.y = 2.6; rig.add(pin, top); }
      if (P === 'house') { const hs = new T.Group(); const w = box(0.28, 0.22, 0.24, 0xfbfbf2); const r = new T.Mesh(new T.ConeGeometry(0.24, 0.18, 4), M(0x3f9a62)); r.position.y = 0.2; r.rotation.y = Math.PI / 4; hs.add(w, r); hs.position.set(0, -0.78, 0.15); arms[1].add(hs); }
      if (P === 'halo') { const ring = new T.Mesh(new T.TorusGeometry(0.36, 0.05, 8, 32), new T.MeshBasicMaterial({ color: 0xe8b931 })); ring.rotation.x = Math.PI / 2; ring.position.y = 2.2; rig.add(ring); }
      if (P === 'book') { const bk = box(0.36, 0.46, 0.08, 0xf2ead2); bk.position.set(0, -0.62, 0.15); arms[1].add(bk); }
      if (P === 'bulb') { const bl = new T.Mesh(new T.SphereGeometry(0.18, 16, 12), new T.MeshBasicMaterial({ color: 0xfde68a })); bl.position.y = 2.35; rig.add(bl); g.userData.bulb = bl; }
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
      scene.add(room);
      const p = makePerson(a); room.add(p); p.position.set(0, 0, -0.1);
      p.userData.screen = scr; p.userData.room = room; p.userData.home = new T.Vector3(0, 0, -0.1);
      return p;
    }
    const people = [];
    cast.apps.forEach((a, i) => people.push(makeRoom(a, (i / cast.apps.length) * Math.PI * 2)));
    // los tres del centro
    const centerPos = { genesis: [0, 0, 2.6], deut: [-2.4, 0, -1.4], apoc: [2.4, 0, -1.4] };
    cast.bible.forEach((a) => { const p = makePerson(a); p.position.set(...centerPos[a.id]); p.scale.setScalar(a.id === 'genesis' ? 1.15 : 1); p.userData.home = p.position.clone(); scene.add(p); people.push(p); });

    // sprites de estado
    people.forEach((p) => {
      const m = p.userData.a.mode;
      const ic = m === 'alert' ? sprite('!', '#facc15', 0.7) : m === 'sleeping' ? sprite('z', '#c7d2fe', 0.55) : m === 'nodata' ? sprite('?', '#97a0c3', 0.6) : null;
      if (ic) { ic.position.y = 3.25; p.add(ic); p.userData.icon = ic; }
    });

    // etiquetas y globos
    const tags = people.map((p) => { const el = document.createElement('button'); el.className = 'tag3d'; el.dataset.id = p.userData.id;
      el.innerHTML = `<b>${esc(p.userData.a.name)}</b><span>${esc((p.userData.a.say || [])[0] || '')}</span>`; if (!['alert','sleeping','nodata','patrol','idea','celebrating'].includes(p.userData.a.mode)) el.classList.add('quiet'); fig.appendChild(el); return { el, p, n: 0 }; });
    fig.addEventListener('click', (e) => { const t = e.target.closest('.tag3d'); if (t) showCard(t.dataset.id); });
    setInterval(() => tags.forEach((t) => { const s = t.p.userData.a.say || []; if (s.length > 1) { t.n = (t.n + 1) % s.length; t.el.querySelector('span').textContent = s[t.n]; } }), 5000);

    // camara isometrica con giro
    let yaw = Math.PI / 4, zoom = 1, drag = null, moved = 0;
    const place = () => { const d = 30; cam.position.set(Math.sin(yaw) * d, d * 0.82, Math.cos(yaw) * d); cam.lookAt(0, 0.8, 0); };
    const size = () => { const w = fig.clientWidth, h = fig.clientHeight; if (!w || !h) return; const s =(w < 560 ? 12.5 : 9.8) / zoom; R.setSize(w, h, false);
      cam.left = -s * w / h; cam.right = s * w / h; cam.top = s; cam.bottom = -s; cam.updateProjectionMatrix(); place(); };
    const ro = new ResizeObserver(size); ro.observe(fig);
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX }; moved = 0; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; moved += Math.abs(dx); yaw -= dx * 0.007; drag.x = e.clientX; place(); });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.min(2.2, Math.max(0.7, zoom * (e.deltaY > 0 ? 0.92 : 1.08))); size(); }, { passive: false });
    const ray = new T.Raycaster(), v2 = new T.Vector2();
    cv.addEventListener('pointerup', (e) => { drag = null; if (moved > 6) return; const r = cv.getBoundingClientRect();
      v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(v2, cam);
      const hit = ray.intersectObjects(people, true)[0]; if (hit) showCard(hit.object.userData.id); });

    // Genesis hace rondas: visita primero las salas con problemas
    const gen = people.find((p) => p.userData.id === 'genesis');
    const order = people.filter((p) => p.userData.room).sort((x, y) => {
      const w = (p) => ({ alert: 0, sleeping: 1 }[p.userData.a.mode] ?? (p.userData.a.health === 'warn' ? 2 : 3)); return w(x) - w(y); });
    let stop = -1, stopUntil = 0, target = gen.userData.home.clone();
    const tmp = new T.Vector3();
    function nextStop(t) {
      stop = (stop + 1) % (order.length + 1);
      if (stop === order.length) { target = gen.userData.home.clone(); stopUntil = t + 3; return; }
      const p = order[stop]; p.getWorldPosition(tmp); target = tmp.clone().multiplyScalar(0.72); target.y = 0;
      const m = p.userData.a.mode; stopUntil = t + (m === 'alert' || m === 'sleeping' || p.userData.a.health === 'warn' ? 4 : 1.5);
    }

    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const v3 = new T.Vector3(); let last = 0;
    (function loop(ms) {
      requestAnimationFrame(loop);
      const t = ms / 1000, dt = Math.min(0.05, t - last); last = t;
      core.scale.setScalar(1 + Math.sin(t * 2) * 0.05);
      people.forEach((p, i) => {
        const u = p.userData, m = u.a.mode, sel = u.id === selected;
        u.halo.position.y = 2.75 + Math.sin(t * 2 + i) * 0.06; u.halo.rotation.z = t;
        if (calm) return;
        const [la, ra] = u.arms;
        if (m === 'working' || m === 'idea') { u.rig.position.y = -0.18; la.rotation.x = -1.1 + Math.sin(t * 14 + i) * 0.15; ra.rotation.x = -1.1 + Math.sin(t * 14 + i + 1.5) * 0.15; if (u.screen) u.screen.material.color.setHSL(((t * 0.05) + i * 0.1) % 1, 0.55, 0.6); }
        if (m === 'alert') { u.rig.position.y = Math.abs(Math.sin(t * 6)) * 0.12; ra.rotation.x = -2.6 + Math.sin(t * 8) * 0.3; la.rotation.x = 0; }
        if (m === 'sleeping') { u.rig.position.y = -0.18; u.head.rotation.x = 0.45; la.rotation.x = -1.3; ra.rotation.x = -1.3; if (u.icon) { u.icon.position.y = 3.1 + ((t * 0.5) % 1) * 0.6; u.icon.material.opacity = 1 - ((t * 0.5) % 1); } if (u.screen) u.screen.material.color.set('#1e2440'); }
        if (m === 'nodata') { u.rig.rotation.y = Math.sin(t * 0.8 + i) * 0.5; la.rotation.z = 0.2; }
        if (m === 'building') { ra.rotation.x = -1.6 + Math.sin(t * 9) * 0.9; }
        if (m === 'celebrating') { u.rig.position.y = Math.abs(Math.sin(t * 5)) * 0.4; u.rig.rotation.y = t * 2; la.rotation.z = 2.6; ra.rotation.z = -2.6; }
        if (u.icon && m !== 'sleeping') u.icon.position.y = 3.25 + Math.sin(t * 3) * 0.08;
        if (u.bulb) { u.bulb.material.color.setHSL(0.14, 1, 0.6 + Math.sin(t * 4) * 0.15); u.rig.position.y = 0.25 + Math.sin(t * 1.5) * 0.15; }
        if (u.id === 'deut' && m === 'alert') { ra.rotation.x = -1.2 + Math.sin(t * 10) * 0.25; }
        if (sel && m !== 'celebrating') u.rig.rotation.y = Math.sin(t * 3) * 0.25;
        // globo sobre la cabeza
        const tg = tags[i]; v3.set(0, 3.6, 0); p.localToWorld(v3); v3.project(cam);
        tg.el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * fig.clientWidth}px,${(-v3.y * 0.5 + 0.5) * fig.clientHeight}px) translate(-50%,-100%)`;
        tg.el.classList.toggle('sel', sel);
      });
      // patrulla de Genesis
      if (!calm && gen) {
        const pos = gen.position, d = target.clone().sub(pos); d.y = 0; const dist = d.length();
        if (dist > 0.1) { d.normalize(); pos.addScaledVector(d, Math.min(dist, dt * 2.6)); gen.rotation.y = Math.atan2(d.x, d.z);
          const sw = Math.sin(t * 10) * 0.5; gen.userData.legs[0].rotation.x = sw; gen.userData.legs[1].rotation.x = -sw; gen.userData.arms[0].rotation.x = -sw; gen.userData.arms[1].rotation.x = sw; }
        else { gen.userData.legs.forEach((l) => (l.rotation.x = 0)); gen.userData.arms[1].rotation.x = -1.2; if (t > stopUntil) nextStop(t); }
      }
      R.render(scene, cam);
    })(0);
  }

  /* ---------- arranque ---------- */
  fetch('data/status.json', { cache: 'no-store' }).then((r) => r.json()).then((st) => {
    cast = buildCast(st);
    renderSummary(st); renderActions(); scene3d(); showCard('genesis');
  }).catch(() => { $('#ofTitle').textContent = 'No pude leer el estado de tus apps'; });
})();

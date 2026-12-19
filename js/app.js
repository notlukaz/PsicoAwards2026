'use strict';
(async () => {
  const { h, pickVideo, siteName, thumbnail, errorText } = Psico;
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }
  };
  const notice = (text, kind = 'info') => {
    const el = $('notice');
    el.textContent = text; el.className = 'notice ' + kind; el.hidden = !text;
  };

  if (!Psico.configured) {
    $('loading').hidden = true;
    notice('La página todavía no está conectada a la base de datos. Completa js/config.js siguiendo la guía.', 'warn');
    return;
  }

  const db = Psico.client({ auth: { storageKey: 'psico-voto' } });
  let status, session = null, categories = [], voterId = null;
  let choices = store.get('psico-elecciones') || {};

  // Identificador del navegador: solo se usa en modo abierto. No es un dato personal.
  function deviceId() {
    let id = store.get('psico-dispositivo');
    if (!id) {
      id = crypto.randomUUID();
      store.set('psico-dispositivo', id);
    }
    return id;
  }
  const isGoogle = () => status.access_mode === 'google';
  const device = () => (isGoogle() ? null : deviceId());

  async function load() {
    const urlError = new URLSearchParams(location.hash.slice(1)).get('error_description') ||
      new URLSearchParams(location.search).get('error_description');

    const st = await db.rpc('public_status');
    if (st.error) throw st.error;
    status = st.data;
    if (isGoogle()) session = (await db.auth.getSession()).data.session;

    const [c, n] = await Promise.all([
      db.from('categories').select('*').eq('active', true).order('position').order('name'),
      db.from('nominees').select('*').eq('active', true).order('position').order('name')
    ]);
    if (c.error || n.error) throw c.error || n.error;
    categories = c.data
      .map((cat) => ({ ...cat, nominees: n.data.filter((x) => x.category_id === cat.id) }))
      .filter((cat) => cat.nominees.length);

    // Descarta elecciones que ya no existen.
    choices = Object.fromEntries(Object.entries(choices).filter(([cid, nid]) =>
      categories.some((cat) => cat.id === cid && cat.nominees.some((x) => x.id === nid))));

    loadTeam();   // sin esperar: no debe frenar la votación
    voterId = isGoogle() ? session?.user.id ?? null : deviceId();
    renderAccount();
    renderFaq();
    $('loading').hidden = true;

    if (status.results_public) return showResults();

    if (voterId) {
      const v = await db.rpc('voter_state', { p_device: device() });
      if (v.error) {
        if (v.error.message.includes('CORREO_NO_PERMITIDO')) {
          await db.auth.signOut({ scope: 'local' });
          session = null; voterId = null; renderAccount();
          notice(errorText(v.error) + ' Vuelve a intentarlo con tu correo institucional.', 'warn');
        } else throw v.error;
      } else if (v.data.has_voted) {
        return showDone(false);
      }
    }
    if (urlError) notice('No se pudo iniciar sesión: ' + urlError, 'warn');
    else if (!status.is_open) notice('La votación está cerrada por ahora. Puedes mirar las categorías.', 'info');
    renderBallot();

    if (status.is_open && session && sessionStorage.getItem('psico-revisar') && allChosen()) openReview();
    sessionStorage.removeItem('psico-revisar');
  }

  function signIn() {
    sessionStorage.setItem('psico-revisar', '1');
    db.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } }
    });
  }

  function renderAccount() {
    const el = $('account');
    el.replaceChildren();
    if (!isGoogle()) return;
    if (session) {
      el.append(h('button', { class: 'btn ghost', onclick: async () => {
        await db.auth.signOut({ scope: 'local' }); location.reload();
      } }, 'Cerrar sesión'));
    } else {
      el.append(h('button', { class: 'btn ghost', onclick: signIn }, 'Iniciar sesión'));
    }
  }

  function renderFaq() {
    const qa = [
      ['¿Cómo voto?', 'Abre cada categoría, elige un nominado y pulsa «Revisar mis votos». Después confirma el envío.'],
      ['¿Necesito iniciar sesión?', isGoogle()
        ? 'Sí, necesitas iniciar sesión con tu correo institucional para poder emitir tu voto, SOLO puedes votar una vez.'
        : 'Sí, necesitas iniciar sesión con tu correo institucional para poder emitir tu voto, SOLO puedes votar una vez.'],
      ['¿Puedo cambiar mis votos después de enviarlos?', 'No. Revisa bien tus elecciones antes de confirmar.'],
      ['¿Cuándo se sabrán los resultados?', 'En la misma premiación :3']
    ];
    $('faq-list').replaceChildren(...qa.map(([q, a]) => h('details', { class: 'faq-item' }, h('summary', {}, q), h('p', {}, a))));
    $('faq').hidden = false;
  }

  // ---------- Colaboradores ----------
  const NETWORKS = [
    [/instagram\.com/, 'Instagram'], [/tiktok\.com/, 'TikTok'], [/youtube\.com|youtu\.be/, 'YouTube'],
    [/(^|\.)x\.com|twitter\.com/, 'X'], [/facebook\.com|fb\.com/, 'Facebook'], [/linkedin\.com/, 'LinkedIn'],
    [/twitch\.tv/, 'Twitch'], [/kick\.com/, 'Kick'], [/github\.com/, 'GitHub'], [/spotify\.com/, 'Spotify'],
    [/discord\.(gg|com)/, 'Discord'], [/wa\.me|whatsapp\.com/, 'WhatsApp']
  ];
  function parseLinks(text) {
    return String(text || '').split('\n').map((l) => l.trim()).filter((l) => /^https:\/\/\S+$/i.test(l)).map((url) => {
      let host = '';
      try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return null; }
      const known = NETWORKS.find(([re]) => re.test(host));
      return { url, label: known ? known[1] : host };
    }).filter(Boolean);
  }

  async function loadTeam() {
    try {
      const r = await db.from('collaborators').select('*').eq('active', true).order('position').order('name');
      if (!r.error) renderTeam(r.data);
    } catch { /* la sección se queda oculta */ }
  }

  function renderTeam(list) {
    const section = $('team');
    if (!section || !list.length) return;
    $('team-grid').replaceChildren(...list.map(memberCard));
    section.hidden = false;
    if ($('team-link')) $('team-link').hidden = false;
  }

  function memberCard(m) {
    const links = parseLinks(m.links);
    return h('article', { class: 'member' },
      m.photo_url && h('img', {
        class: 'member-photo', src: m.photo_url, alt: `Foto de ${m.name}`, loading: 'lazy',
        onerror: (e) => e.target.remove()   // si la foto no carga, queda solo el nombre
      }),
      h('h3', {}, m.name),
      m.role && h('p', { class: 'member-role' }, m.role),
      m.description && h('p', { class: 'member-text' }, m.description),
      links.length > 0 && h('div', { class: 'member-links' }, links.map((l) => h('a', {
        href: l.url, target: '_blank', rel: 'noopener noreferrer nofollow', 'aria-label': `${l.label} de ${m.name}`
      }, l.label))));
  }

  // ---------- Resultados (solo si la administración los publicó con la votación cerrada) ----------
  async function showResults() {
    const r = await db.rpc('public_results');
    if (r.error) throw r.error;
    const rows = r.data || [];
    if (!rows.length) { $('loading').hidden = true; notice('Los resultados todavía no están disponibles.', 'info'); return; }

    // Agrupa por categoría, en el orden recibido.
    const groups = new Map();
    rows.forEach((x) => groups.set(x.category_id, [...(groups.get(x.category_id) || []), x]));
    const cats = [...groups.values()].map((list) => {
      const total = list.reduce((a, x) => a + Number(x.votes), 0);
      const max = Math.max(...list.map((x) => Number(x.votes)));
      const pct = (x) => (total ? Math.round(100 * Number(x.votes) / total) : 0);
      return { name: list[0].category, list, total, max, pct, winners: max > 0 ? list.filter((x) => Number(x.votes) === max) : [] };
    });
    const ballots = Number(rows[0].total_ballots);
    const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

    $('loading').hidden = true; notice('');
    $('account').replaceChildren(); $('faq').hidden = true;
    $('ballot').hidden = true; $('progress').hidden = true; $('done').hidden = true;
    const nav = document.querySelector('.top nav a[href="#main"]');
    if (nav) nav.textContent = 'Resultados';
    const lead = document.querySelector('.hero p:not(.eyebrow)');
    if (lead) lead.textContent = 'Estos son los resultados de la votación. ¡Gracias por participar!';

    const SHOWN = 5;   // filas visibles antes de «Ver más»
    const catCard = (c) => {
      // Puesto: los empatados comparten número (1, 1, 3…).
      const rank = (x) => 1 + c.list.filter((y) => Number(y.votes) > Number(x.votes)).length;
      const rowEl = (x, i) => {
        const win = c.winners.includes(x);
        const src = thumbnail(x);
        const img = src ? h('img', { class: 'res-img', src, alt: '', loading: 'lazy' }) : null;
        if (img) img.addEventListener('error', () => img.remove());
        return h('li', { class: 'res-row' + (win ? ' win' : ''), hidden: i >= SHOWN },
          h('span', { class: 'res-rank', 'aria-label': `Puesto ${rank(x)}` }, String(rank(x))),
          img,
          h('span', { class: 'res-name' }, x.nominee, win && h('span', { class: 'res-trophy', title: c.winners.length > 1 ? 'Empate' : 'Ganador' }, '🏆')),
          h('span', { class: 'res-score' }, h('strong', {}, String(Number(x.votes))),
            h('small', {}, `${Number(x.votes) === 1 ? 'voto' : 'votos'} · ${c.pct(x)}%`)));
      };
      const rows = c.list.map(rowEl);
      const extra = c.list.length - SHOWN;
      const more = extra > 0 && h('button', { type: 'button', class: 'btn ghost small more', 'aria-expanded': 'false', onclick: (e) => {
        const open = e.currentTarget.getAttribute('aria-expanded') !== 'true';
        rows.slice(SHOWN).forEach((li) => { li.hidden = !open; });
        e.currentTarget.setAttribute('aria-expanded', String(open));
        e.currentTarget.textContent = open ? 'Ver menos' : `Ver ${extra} más`;
      } }, `Ver ${extra} más`);
      return h('article', { class: 'res-card' },
        h('header', {},
          h('p', { class: 'res-label' }, 'Categoría'),
          h('h3', {}, c.name),
          h('p', { class: 'muted res-sub' }, c.total === 0 ? 'Sin votos' : c.winners.length > 1 ? `Empate · ${plural(c.total, 'voto', 'votos')} en total` : `${plural(c.total, 'voto', 'votos')} en total`)),
        h('ol', { class: 'res-list' }, rows),
        more);
    };

    $('results').replaceChildren(
      h('p', { class: 'center muted res-count' }, `Votaciones enviadas: ${ballots}`),
      h('div', { class: 'res-grid' }, cats.map(catCard)));
    $('results').hidden = false;
  }

  const allChosen = () => categories.length > 0 && categories.every((c) => choices[c.id]);

  function renderBallot() {
    const list = $('categories');
    if (!categories.length) {
      list.replaceChildren(h('div', { class: 'panel empty' },
        h('h2', {}, 'Las categorías se anunciarán pronto'),
        h('p', {}, 'Vuelve más adelante para conocer a los nominados.')));
      $('ballot').hidden = false;
      $('progress').hidden = true;
      return;
    }
    list.replaceChildren(...categories.map((cat, i) => h('details', { class: 'category', 'data-id': cat.id, open: i === 0 },
      h('summary', { onclick: (e) => {
        // Una sola categoría abierta a la vez: se controla el clic en lugar del comportamiento por defecto.
        e.preventDefault();
        const d = e.currentTarget.parentElement;
        if (d.open) { d.open = false; updateNav(); } else openCat(i);
      } },
      h('span', { class: 'num', 'aria-hidden': 'true' }, String(i + 1)),
        h('h2', {}, cat.name),
        h('span', { class: 'picked' })),
      h('fieldset', {},
        h('legend', { class: 'sr-only' }, `Elige un nominado en ${cat.name}`),
        cat.description && h('p', { class: 'cat-desc' }, cat.description),
        h('div', { class: 'grid' }, cat.nominees.map((n) => card(cat, n))),
        catButtons(i)))));
    renderNav();
    $('ballot').hidden = false;
    $('progress').hidden = false;
    updateProgress();
  }

  // Abre la categoría i, cierra las demás y baja hasta ella.
  function openCat(i, scroll = true) {
    const kids = [...$('categories').children];
    kids.forEach((d, k) => { d.open = k === i; });
    updateNav();
    if (scroll) kids[i].scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const firstMissing = () => categories.findIndex((c) => !choices[c.id]);
  function finish() {
    const m = firstMissing();
    if (m === -1) openReview(); else openCat(m);
  }

  // Botones «Anterior» y «Siguiente» al final de cada categoría.
  function catButtons(i) {
    const last = i === categories.length - 1;
    return h('div', { class: 'cat-nav' },
      i > 0 && h('button', { type: 'button', class: 'btn ghost', onclick: () => openCat(i - 1) }, '← Anterior'),
      !last
        ? h('button', { type: 'button', class: 'btn next', onclick: () => openCat(i + 1) }, 'Siguiente →')
        : status.is_open && h('button', { type: 'button', class: 'btn next finish', onclick: finish }, 'Ir a la que falta'));
  }

  // Fila de números para saltar a cualquier categoría.
  function renderNav() {
    const nav = $('catnav');
    if (!nav) return;
    nav.replaceChildren(...categories.map((c, i) => h('button', { type: 'button', class: 'chip', onclick: () => openCat(i) }, String(i + 1))));
    nav.hidden = false;
  }
  function updateNav() {
    const nav = $('catnav');
    if (!nav) return;
    [...nav.children].forEach((chip, i) => {
      const cat = categories[i];
      const done = Boolean(choices[cat.id]);
      const current = Boolean($('categories').children[i]?.open);
      chip.classList.toggle('done', done);
      chip.classList.toggle('current', current);
      chip.setAttribute('aria-label', `Ir a la categoría ${i + 1}: ${cat.name}${done ? ' (ya elegida)' : ''}`);
      if (current) chip.setAttribute('aria-current', 'true'); else chip.removeAttribute('aria-current');
      if (current && nav.scrollWidth > nav.clientWidth) {
        nav.scrollTo({ left: chip.offsetLeft - nav.clientWidth / 2 + chip.offsetWidth / 2, behavior: 'smooth' });
      }
    });
  }

  function card(cat, n) {
    const src = thumbnail(n);
    const placeholder = () => h('div', { class: 'thumb placeholder', 'aria-hidden': 'true' }, 'Ψ');
    const img = src ? h('img', { class: 'thumb', src, alt: `Imagen de ${n.name}`, loading: 'lazy' }) : placeholder();
    if (src) img.addEventListener('error', () => img.replaceWith(placeholder()));
    const radio = h('input', {
      type: 'radio', name: 'cat-' + cat.id, value: n.id, class: 'sr-only',
      checked: choices[cat.id] === n.id, disabled: !status.is_open,
      onchange: () => { choices[cat.id] = n.id; store.set('psico-elecciones', choices); updateProgress(); }
    });
    const video = pickVideo(n);
    return h('article', { class: 'card' },
      img,
      h('h3', {}, n.name),
      n.description && h('p', {}, n.description),
      h('div', { class: 'card-actions' },
        video && (video.embed
          ? h('button', { type: 'button', class: 'btn ghost', onclick: () => openVideo(video, n),
            'aria-label': `Ver video de ${n.name}` }, '▶ Ver video')
          : h('a', { class: 'btn ghost', href: video.first, target: '_blank', rel: 'noopener noreferrer' }, 'Ver video')),
        h('label', { class: 'vote' }, radio,
          h('span', { class: 'btn' }, h('span', { class: 'off' }, 'Elegir'), h('span', { class: 'on' }, '✓ Elegido'),
            h('span', { class: 'sr-only' }, ' ' + n.name)))));
  }

  function openVideo(video, n) {
    $('video-title').textContent = n.name;
    const { embed } = video;
    const frame = $('video-frame');
    frame.classList.toggle('vertical', Boolean(embed.vertical));
    frame.replaceChildren(embed.kind === 'file'
      ? h('video', { src: embed.src, controls: true, autoplay: true, playsinline: true, preload: 'metadata' })
      : h('iframe', {
        src: embed.src, title: `Video de ${n.name}`,
        allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
        referrerpolicy: 'strict-origin-when-cross-origin', allowfullscreen: true
      }));
    const target = video.other || video.embedUrl;
    $('video-link').href = target;
    $('video-link').textContent = `¿No carga? Abrir en ${siteName(target)}`;
    $('video-dialog').showModal();
  }
  $('video-dialog').addEventListener('close', () => $('video-frame').replaceChildren());

  function updateProgress() {
    const done = categories.filter((c) => choices[c.id]).length;
    for (const el of $('categories').children) {
      const chosen = Boolean(choices[el.dataset.id]);
      el.classList.toggle('done', chosen);
      el.querySelector('.picked').textContent = chosen ? 'Seleccionado ✓' : '';
    }
    const fin = $('categories').querySelector('.finish');
    if (fin) fin.textContent = allChosen() ? 'Revisar mis votos' : 'Ir a la que falta';
    for (const el of $('categories').children) el.querySelector('.next')?.classList.toggle('primary', Boolean(choices[el.dataset.id]));
    updateNav();
    $('count').textContent = `${done} de ${categories.length} categorías`;
    $('bar').style.width = (100 * done / categories.length) + '%';
    const btn = $('review');
    btn.disabled = !status.is_open || !allChosen();
    btn.textContent = !status.is_open ? 'Votación cerrada' : allChosen() ? 'Revisar mis votos' : 'Completa todo';
  }

  const summaryItems = () => categories.map((c) => {
    const n = c.nominees.find((x) => x.id === choices[c.id]);
    return { category: c.name, nominee: n.name, img: thumbnail(n) };
  });

  function openReview() {
    $('review-list').replaceChildren(...summaryItems().map((i) =>
      h('li', {}, h('span', {}, i.category), h('strong', {}, i.nominee))));
    $('review-error').textContent = '';
    const needsLogin = isGoogle() && !session;
    $('send').textContent = needsLogin ? 'Iniciar sesión con Google' : 'Enviar mi votación';
    $('review-note').textContent = needsLogin
      ? 'Para enviar, inicia sesión con tu cuenta institucional. Tus elecciones se conservan.'
      : 'Después de enviar no podrás cambiar tus votos.';
    $('review-dialog').showModal();
  }
  $('review').addEventListener('click', openReview);

  $('send').addEventListener('click', async () => {
    if (isGoogle() && !session) return signIn();
    const btn = $('send');
    btn.disabled = true; btn.textContent = 'Enviando…';
    const items = summaryItems();
    let error;
    try { ({ error } = await db.rpc('submit_ballot', { p_choices: choices, p_device: device() })); }
    catch (e) { error = e; }
    btn.disabled = false; btn.textContent = 'Enviar mi votación';
    if (error) {
      $('review-error').textContent = errorText(error);
      if (error.message.includes('YA_VOTASTE')) { $('review-dialog').close(); showDone(false); }
      return;
    }
    store.set('psico-recap', { voter: voterId, items });
    store.set('psico-elecciones', {});
    $('review-dialog').close();
    showDone(true);
  });

  async function showDone(justSent) {
    notice('');
    $('ballot').hidden = true; $('progress').hidden = true; $('done').hidden = false;
    $('done-title').textContent = justSent ? '¡Votación enviada!' : 'Tu voto ya está registrado';
    $('done-text').textContent = justSent
      ? 'Gracias por participar. Guarda o comparte tu resumen.'
      : 'Solo se admite un envío. ¡Gracias por participar!';
    $('done-title').focus();

    const saved = store.get('psico-recap');
    if (!saved || saved.voter !== voterId) return;
    $('recap').hidden = false;
    $('recap-status').textContent = 'Preparando tu imagen…';
    try {
      const files = await Recap.create(saved.items);
      $('recap-images').replaceChildren(...files.map((f, i) => {
        const url = URL.createObjectURL(f);
        return h('figure', {},
          h('img', { src: url, alt: 'Resumen de tus votos: ' + saved.items.map((x) => `${x.category}: ${x.nominee}`).join('; ') }),
          h('a', { class: 'btn', href: url, download: f.name }, files.length > 1 ? `Descargar ${i + 1}` : 'Descargar imagen'));
      }));
      $('recap-status').textContent = '';
      if (navigator.canShare?.({ files })) {
        $('share').hidden = false;
        $('share').onclick = () => navigator.share({ files, title: 'Mis votos · PSICO AWARDS 2026' }).catch(() => {});
      }
    } catch {
      $('recap-status').textContent = 'No se pudo crear la imagen en este navegador. Tu voto sí quedó registrado.';
    }
  }

  for (const d of document.querySelectorAll('dialog')) {
    d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
  }

  try { await load(); }
  catch (e) { $('loading').hidden = true; notice(errorText(e), 'warn'); }
})();

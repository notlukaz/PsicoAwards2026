'use strict';
(async () => {
  const { h, thumbnail, errorText } = Psico;
  const $ = (id) => document.getElementById(id);
  const notice = (text, kind = 'info') => {
    const el = $('notice');
    el.textContent = text; el.className = 'notice ' + kind; el.hidden = !text;
  };
  if (!Psico.configured) return notice('Completa js/config.js antes de usar el panel.', 'warn');

  const db = Psico.client({ auth: { storageKey: 'psico-admin' } });
  const BUCKET = 'nominados';
  let tab = 'content', categories = [], nominees = [], collaborators = [], teamError = null, settings;
  const openCats = new Set();

  const must = async (request) => {
    const { data, error } = await request;
    if (error) throw error;
    return data;
  };
  // Ejecuta una acción, muestra errores y vuelve a dibujar.
  const run = async (action, ok) => {
    notice('');
    let failed;
    try { await action(); } catch (e) { failed = e; }
    await render();
    if (failed) notice(errorText(failed), 'warn');
    else if (ok) notice(ok, 'ok');
  };

  async function start() {
    const { data: { session } } = await db.auth.getSession();
    const admin = session ? await must(db.rpc('is_admin')) : false;
    if (session && !admin) {
      await db.auth.signOut({ scope: 'local' });
      notice('Esa cuenta no tiene permisos de administración.', 'warn');
    }
    $('login').hidden = admin; $('panel').hidden = !admin; $('logout').hidden = !admin;
    if (admin) await render();
  }

  $('login').addEventListener('submit', async (e) => {
    e.preventDefault();
    notice('');
    const f = new FormData(e.target);
    const { error } = await db.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
    if (error) return notice(errorText(error), 'warn');
    e.target.reset();
    await start().catch((err) => notice(errorText(err), 'warn'));
  });
  $('logout').addEventListener('click', async () => { await db.auth.signOut({ scope: 'local' }); location.reload(); });
  // Pestaña «Colaboradores» (se agrega desde aquí para no depender de admin.html).
  const tabsBar = document.querySelector('.tabs');
  if (tabsBar && !tabsBar.querySelector('[data-tab=team]')) {
    const teamTab = h('button', { type: 'button', 'data-tab': 'team' }, 'Organizadores');
    const first = tabsBar.querySelector('[data-tab=content]');
    if (first) first.after(teamTab); else tabsBar.append(teamTab);
  }
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab; notice(''); render();
  }));

  async function render() {
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
    try {
      [settings, categories, nominees] = await Promise.all([
        must(db.from('settings').select('*').single()),
        must(db.from('categories').select('*').order('position').order('name')),
        must(db.from('nominees').select('*').order('position').order('name'))
      ]);
      const team = await db.from('collaborators').select('*').order('position').order('name');
      teamError = team.error; collaborators = team.error ? [] : team.data;
      const view = await { content: contentView, team: teamView, voting: votingView, results: resultsView, access: accessView }[tab]();
      $('view').replaceChildren(...view);
    } catch (e) { notice(errorText(e), 'warn'); }
  }

  // ---------- Categorías y nominados ----------
  function contentView() {
    return [
      settings.is_open && h('p', { class: 'notice warn' }, 'La votación está abierta. Cambiar categorías o nominados ahora puede obligar a los votantes a recargar, y quienes ya votaron no verán lo nuevo.'),
      h('button', { class: 'btn primary', type: 'button', onclick: () => editCategory() }, '+ Nueva categoría'),
      !categories.length && h('p', { class: 'panel' }, 'Todavía no hay categorías.'),
      ...categories.map((c, i) => {
        const own = nominees.filter((n) => n.category_id === c.id);
        return h('section', { class: 'panel' + (c.active ? '' : ' inactive') },
          row(c, i, categories, 'categories', () => editCategory(c)),
          h('details', { open: openCats.has(c.id), ontoggle: (e) => (e.target.open ? openCats.add(c.id) : openCats.delete(c.id)) },
            h('summary', {}, `Nominados (${own.length})`),
            own.map((n, j) => row(n, j, own, 'nominees', () => editNominee(c.id, n))),
            h('button', { class: 'btn ghost', type: 'button', onclick: () => editNominee(c.id) }, '+ Añadir nominado')),
          c.active && !own.some((n) => n.active) && h('p', { class: 'muted' }, 'Sin nominados activos: no aparece en la página pública.'));
      })
    ].filter(Boolean);
  }

  function row(item, index, list, table, onEdit) {
    const btn = (label, aria, onclick, disabled) =>
      h('button', { class: 'btn small ghost', type: 'button', 'aria-label': `${aria} ${item.name}`, onclick, disabled }, label);
    return h('div', { class: 'row' + (item.active ? '' : ' inactive') },
      table === 'nominees' && (thumbnail(item)
        ? h('img', { src: thumbnail(item), alt: '', class: 'mini' })
        : h('span', { class: 'mini placeholder', 'aria-hidden': 'true' }, 'Ψ')),
      table === 'collaborators' && item.photo_url && h('img', { src: item.photo_url, alt: '', class: 'mini' }),
      h('strong', {}, item.name, table === 'collaborators' && item.role && h('span', { class: 'muted' }, ' · ' + item.role),
        !item.active && h('em', {}, ' (oculto)')),
      h('div', { class: 'row-actions' },
        btn('↑', 'Subir', () => move(table, list, index, -1), index === 0),
        btn('↓', 'Bajar', () => move(table, list, index, 1), index === list.length - 1),
        btn(item.active ? 'Desactivar' : 'Activar', item.active ? 'Desactivar' : 'Activar',
          () => run(() => must(db.from(table).update({ active: !item.active }).eq('id', item.id)))),
        btn('Editar', 'Editar', onEdit),
        btn('Eliminar', 'Eliminar', () => remove(table, item))));
  }

  const move = (table, list, index, delta) => run(async () => {
    const order = [...list];
    [order[index], order[index + delta]] = [order[index + delta], order[index]];
    for (const [position, item] of order.entries()) {
      if (item.position !== position) await must(db.from(table).update({ position }).eq('id', item.id));
    }
  });

  function remove(table, item) {
    const extra = table === 'categories' ? ' También se eliminarán sus nominados.' : '';
    if (!confirm(`¿Eliminar «${item.name}»?${extra}`)) return;
    const images = table === 'collaborators' ? []
      : (table === 'categories' ? nominees.filter((n) => n.category_id === item.id) : [item]).map((n) => n.image_url).filter(Boolean);
    run(async () => {
      await must(db.from(table).delete().eq('id', item.id));
      await removeImages(images);
      if (table === 'collaborators' && item.photo_url) await removeImages([item.photo_url], 'colaboradores');
    }, 'Eliminado.');
  }

  const removeImages = async (urls, bucket = BUCKET) => {
    const paths = urls.filter((u) => u.includes(`/object/public/${bucket}/`)).map((u) => u.split(`/${bucket}/`)[1]);
    if (paths.length) await db.storage.from(bucket).remove(paths);
  };

  // Reduce la imagen antes de subirla para ahorrar espacio y ancho de banda.
  async function upload(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#10264f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.82));
    const path = `${crypto.randomUUID()}.jpg`;
    await must(db.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
    return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  let onSave = null;
  function openEditor(title, fields, save) {
    $('editor-title').textContent = title;
    $('editor-error').textContent = '';
    $('editor-fields').replaceChildren(...fields);
    onSave = save;
    $('editor').showModal();
  }
  $('editor-x').addEventListener('click', () => $('editor').close());
  $('editor-cancel').addEventListener('click', () => $('editor').close());
  $('editor-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('editor-save').disabled = true;
    try {
      await onSave(new FormData(e.target));
      $('editor').close();
      await render();
    } catch (err) { $('editor-error').textContent = errorText(err); }
    $('editor-save').disabled = false;
  });

  const field = (label, name, value = '', attrs = {}) =>
    h('label', {}, label, h('input', { name, value, maxlength: 120, ...attrs }));
  const area = (label, name, value = '') =>
    h('label', {}, label, h('textarea', { name, maxlength: 500, rows: 3 }, value));
  const nextPosition = (list) => list.reduce((m, x) => Math.max(m, x.position + 1), 0);

  function editCategory(c) {
    openEditor(c ? 'Editar categoría' : 'Nueva categoría',
      [field('Nombre', 'name', c?.name, { required: true }), area('Descripción (opcional)', 'description', c?.description)],
      async (f) => {
        const values = { name: f.get('name').trim(), description: f.get('description').trim() };
        await must(c ? db.from('categories').update(values).eq('id', c.id)
          : db.from('categories').insert({ ...values, position: nextPosition(categories) }));
      });
  }

  function editNominee(categoryId, n) {
    openEditor(n ? 'Editar nominado' : 'Nuevo nominado', [
      field('Nombre', 'name', n?.name, { required: true }),
      area('Descripción (opcional)', 'description', n?.description),
      h('label', {}, 'Subir imagen (opcional)', h('input', { type: 'file', name: 'file', accept: 'image/png,image/jpeg,image/webp' })),
      field('o enlace de imagen (https://)', 'image_url', n?.image_url, { type: 'url', maxlength: 500 }),
      field('Video principal: Google Drive, YouTube o .mp4 (opcional)', 'youtube_url', n?.youtube_url, { type: 'url', maxlength: 300 }),
      field('Enlace alternativo, por ejemplo YouTube (opcional)', 'alt_url', n?.alt_url, { type: 'url', maxlength: 300 })
    ], async (f) => {
      const file = f.get('file');
      const values = {
        name: f.get('name').trim(), description: f.get('description').trim(),
        image_url: f.get('image_url').trim(), youtube_url: f.get('youtube_url').trim(), alt_url: f.get('alt_url').trim()
      };
      const uploaded = file && file.size ? await upload(file) : null;
      if (uploaded) values.image_url = uploaded;
      try {
        await must(n ? db.from('nominees').update(values).eq('id', n.id)
          : db.from('nominees').insert({ ...values, category_id: categoryId,
            position: nextPosition(nominees.filter((x) => x.category_id === categoryId)) }));
      } catch (e) {
        if (uploaded) await removeImages([uploaded]);
        throw e;
      }
      if (n?.image_url && n.image_url !== values.image_url) await removeImages([n.image_url]);
      openCats.add(categoryId);
    });
  }

  // ---------- Colaboradores ----------
  function teamView() {
    if (teamError) return [h('p', { class: 'notice warn' }, 'Falta crear la tabla de organizadores. Ejecuta el comando SQL indicado en Supabase.')];
    return [
      h('button', { class: 'btn primary', type: 'button', onclick: () => editMember() }, '+ Añadir organizador'),
      collaborators.length
        ? h('section', { class: 'panel' }, collaborators.map((m, i) => row(m, i, collaborators, 'collaborators', () => editMember(m))))
        : h('p', { class: 'panel' }, 'Todavía no hay organizadores.')
    ];
  }

  // Los GIF y WebP se suben tal cual para no perder la animación; JPG y PNG se reducen.
  async function uploadPhoto(file) {
    let blob = file, ext = { 'image/gif': 'gif', 'image/webp': 'webp' }[file.type];
    if (ext) {
      if (file.size > 2 * 1024 * 1024) throw new Error('La imagen pesa más de 2 MB. Redúcela o usa un enlace.');
    } else {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 700 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', 0.85));
      ext = blob.type === 'image/webp' ? 'webp' : 'png';
    }
    const path = `${crypto.randomUUID()}.${ext}`;
    await must(db.storage.from('colaboradores').upload(path, blob, { contentType: blob.type || file.type, cacheControl: '31536000' }));
    return db.storage.from('colaboradores').getPublicUrl(path).data.publicUrl;
  }

  function editMember(m) {
    openEditor(m ? 'Editar organizador' : 'Nuevo organizador', [
      field('Nombre', 'name', m?.name, { required: true }),
      field('Rol en el evento (opcional)', 'role', m?.role),
      h('label', {}, 'Mensaje corto (opcional)', h('textarea', { name: 'description', maxlength: 300, rows: 2 }, m?.description || '')),
      h('label', {}, 'Subir foto o GIF (opcional, máx. 2 MB)', h('input', { type: 'file', name: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' })),
      field('o enlace de foto o GIF (https://)', 'photo_url', m?.photo_url, { type: 'url', maxlength: 500 }),
      h('label', {}, 'Redes sociales: un enlace por línea, máx. 6 (https://…)',
        h('textarea', { name: 'links', maxlength: 800, rows: 3, placeholder: 'https://instagram.com/usuario' }, m?.links || ''))
    ], async (f) => {
      const links = f.get('links').split('\n').map((l) => l.trim()).filter(Boolean);
      if (links.length > 6) throw new Error('Máximo 6 enlaces de redes.');
      if (links.some((l) => !/^https:\/\/\S+$/i.test(l))) throw new Error('Cada enlace debe empezar con https:// y no tener espacios.');
      const values = {
        name: f.get('name').trim(), role: f.get('role').trim(), description: f.get('description').trim(),
        photo_url: f.get('photo_url').trim(), links: links.join('\n')
      };
      const file = f.get('file');
      const uploaded = file && file.size ? await uploadPhoto(file) : null;
      if (uploaded) values.photo_url = uploaded;
      try {
        await must(m ? db.from('collaborators').update(values).eq('id', m.id)
          : db.from('collaborators').insert({ ...values, position: nextPosition(collaborators) }));
      } catch (e) {
        if (uploaded) await removeImages([uploaded], 'colaboradores');
        throw e;
      }
      if (m?.photo_url && m.photo_url !== values.photo_url) await removeImages([m.photo_url], 'colaboradores');
    });
  }

  // ---------- Votación ----------
  function votingView() {
    const update = (values, ok) => run(() => must(db.from('settings').update(values).eq('id', 1)), ok);
    const mode = (value, title, text) => h('label', { class: 'choice' },
      h('input', { type: 'radio', name: 'mode', value, checked: settings.access_mode === value }),
      h('span', {}, h('strong', {}, title), h('br'), text));
    return [
      h('section', { class: 'panel' },
        h('h2', {}, settings.is_open ? '🟢 Votación abierta' : '🔴 Votación cerrada'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          if (!settings.is_open) {
            if (settings.access_mode === 'google' && !settings.allowed_domain) return notice('Antes de abrir, guarda el dominio institucional.', 'warn');
            const usable = categories.some((c) => c.active && nominees.some((n) => n.category_id === c.id && n.active));
            if (!usable) return notice('Antes de abrir, crea al menos una categoría con un nominado.', 'warn');
          }
          if (confirm(settings.is_open ? '¿Cerrar la votación?' : '¿Abrir la votación?')) update({ is_open: !settings.is_open });
        } }, settings.is_open ? 'Cerrar votación' : 'Abrir votación')),
      h('form', { class: 'panel', onsubmit: (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const domain = f.get('domain').trim().toLowerCase().replace(/^.*@/, '');
        update({ access_mode: f.get('mode'), allowed_domain: domain }, 'Ajustes guardados.');
      } },
        h('h2', {}, 'Quién puede votar'),
        mode('google', 'Correo institucional', 'Con correo'),
        mode('open', 'Abierta con el enlace', 'Sin correo'),
        field('Dominio institucional', 'domain', settings.allowed_domain, { placeholder: 'ejemplo.edu.pe', maxlength: 100 }),
        h('button', { class: 'btn primary' }, 'Guardar'))
    ];
  }

  // ---------- Resultados ----------
  async function resultsView() {
    if (settings.is_open) return [h('p', { class: 'panel' }, 'Los resultados se muestran solo después de cerrar la votación.')];
    const rows = await must(db.rpc('admin_results'));
    const published = settings.results_public === true;
    const publishPanel = settings.results_public === undefined
      ? h('p', { class: 'notice warn' }, 'Falta ejecutar el SQL «resultados.sql» en Supabase para poder publicar los resultados.')
      : h('section', { class: 'panel' },
        h('h2', {}, published ? '🌐 Resultados publicados' : '🔒 Resultados ocultos al público'),
        h('p', { class: 'muted' }, published
          ? 'Cualquier persona que entre a la página ve los ganadores y los votos de cada nominado.'
          : 'Solo tú ves los resultados. Cuando quieras anunciarlos, publícalos: la página dejará de mostrar la votación y mostrará los ganadores.'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          const msg = published ? '¿Ocultar los resultados de la página?'
            : '¿Publicar los resultados? Cualquier persona podrá verlos en la página.';
          if (confirm(msg)) run(() => must(db.from('settings').update({ results_public: !published }).eq('id', 1)),
            published ? 'Resultados ocultos.' : 'Resultados publicados.');
        } }, published ? 'Ocultar resultados' : 'Publicar resultados'));
    const groups = new Map();
    rows.forEach((r) => groups.set(r.category_id, [...(groups.get(r.category_id) || []), r]));
    const total = rows[0]?.total_ballots ?? 0;
    return [
      publishPanel,
      h('div', { class: 'actions start' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => exportCsv(rows), disabled: !rows.length }, 'Exportar CSV')),
      h('p', {}, `Votaciones enviadas: ${total}`),
      ...[...groups.values()].map((list) => {
        const sum = list.reduce((a, r) => a + Number(r.votes), 0);
        return h('section', { class: 'panel' }, h('h2', {}, list[0].category), h('p', { class: 'muted' }, `${sum} votos`),
          list.map((r) => {
            const pct = sum ? Math.round(100 * r.votes / sum) : 0;
            const bar = h('div');
            bar.style.width = pct + '%';
            return h('div', { class: 'result' }, h('span', {}, r.nominee), h('strong', {}, `${r.votes} · ${pct}%`),
              h('div', { class: 'track', 'aria-hidden': 'true' }, bar));
          }));
      }),
      h('form', { class: 'panel danger', onsubmit: (e) => {
        e.preventDefault();
        const word = new FormData(e.target).get('word');
        run(() => must(db.rpc('admin_reset_votes', { p_confirm: word })), 'Votos borrados.');
      } },
        h('h2', {}, 'Borrar todos los votos'),
        h('p', {}, 'No se puede deshacer'),
        field('Escribe BORRAR', 'word', '', { required: true }),
        h('button', { class: 'btn' }, 'Borrar votos'))
    ];
  }

  function exportCsv(rows) {
    // El apóstrofo evita que una hoja de cálculo ejecute textos como fórmulas.
    const cell = (v) => {
      let s = String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g, '""')}"`;
    };
    // Porcentaje sobre el total de votos de cada categoría (igual que en el panel).
    const sums = new Map();
    rows.forEach((r) => sums.set(r.category_id, (sums.get(r.category_id) || 0) + Number(r.votes)));
    const pct = (r) => { const s = sums.get(r.category_id); return (s ? Math.round(100 * r.votes / s) : 0) + '%'; };
    const csv = [['Categoría', 'Nominado', 'Votos', 'Porcentaje'], ...rows.map((r) => [r.category, r.nominee, r.votes, pct(r)])]
      .map((line) => line.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    h('a', { href: url, download: 'resultados-psico-awards-2026.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- Accesos ----------
  async function accessView() {
    const admins = await must(db.rpc('admin_list'));
    return [
      h('section', { class: 'panel' }, h('h2', {}, 'Administradoras'),
        admins.map((a) => h('div', { class: 'row' }, h('strong', {}, a.email, a.me && h('em', {}, ' (tú)')),
          !a.me && h('button', { class: 'btn small ghost', type: 'button', onclick: () => {
            if (confirm(`¿Quitar el acceso a ${a.email}?`)) run(() => must(db.rpc('admin_remove', { p_user: a.user_id })), 'Acceso retirado.');
          } }, 'Quitar')))),
      h('form', { class: 'panel', onsubmit: (e) => {
        e.preventDefault();
        const email = new FormData(e.target).get('email');
        run(() => must(db.rpc('admin_add', { p_email: email })), 'Administradora añadida.');
      } },
        h('h2', {}, 'Invitar a otra persona'),
        field('Correo', 'email', '', { type: 'email', required: true }),
        h('button', { class: 'btn primary' }, 'Dar acceso')),
      h('form', { class: 'panel', onsubmit: (e) => {
        e.preventDefault();
        const password = new FormData(e.target).get('password');
        run(() => must(db.auth.updateUser({ password })), 'Contraseña actualizada.');
      } },
        h('h2', {}, 'Cambiar mi contraseña'),
        field('Nueva contraseña (mínimo 10 caracteres)', 'password', '', { type: 'password', minlength: 10, required: true, autocomplete: 'new-password' }),
        h('button', { class: 'btn primary' }, 'Cambiar'))
    ];
  }

  await start().catch((e) => notice(errorText(e), 'warn'));
})();

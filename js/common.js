'use strict';
const Psico = (() => {
  const cfg = window.PSICO_CONFIG || {};
  const configured = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_KEY);
  const client = (options) => window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, options);

  // Crea elementos sin innerHTML, para que ningún texto se interprete como código.
  function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return el;
  }

  const youtubeId = (url) => {
    const m = String(url || '').match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})/);
    return m ? m[1] : null;
  };

  // Reconoce el tipo de enlace de video. Devuelve null si no se puede reproducir dentro de la página.
  function videoInfo(url) {
    const u = String(url || '').trim();
    if (!/^https:\/\//i.test(u)) return null;
    const yt = /(?:youtube\.com|youtu\.be)\//i.test(u) ? youtubeId(u) : null;
    if (yt) return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1`, label: 'YouTube' };
    const drive = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([\w-]{10,})/i);
    if (drive) return { kind: 'drive', src: `https://drive.google.com/file/d/${drive[1]}/preview`, label: 'Google Drive',
      thumb: `https://drive.google.com/thumbnail?id=${drive[1]}&sz=w640` };
    const tt = u.match(/tiktok\.com\/@[\w.-]+\/video\/(\d{8,25})/i);
    if (tt) return { kind: 'tiktok', src: `https://www.tiktok.com/embed/v2/${tt[1]}`, label: 'TikTok', vertical: true };
    if (/\.(mp4|webm)(\?.*)?$/i.test(u)) return { kind: 'file', src: u, label: 'el enlace original' };
    return null;
  }
  const thumbnail = (n) => {
    if (n.image_url) return n.image_url;
    for (const url of [n.youtube_url, n.alt_url]) {
      const v = videoInfo(url);
      if (v?.kind === 'youtube') return `https://i.ytimg.com/vi/${youtubeId(url)}/hqdefault.jpg`;
      if (v?.thumb) return v.thumb;
    }
    return '';
  };

  // Nombre legible del sitio de un enlace, para el texto "Abrir en ...".
  function siteName(url) {
    const v = videoInfo(url);
    if (v && v.kind !== 'file') return v.label;
    return /youtube\.com|youtu\.be/i.test(url) ? 'YouTube' : 'el enlace original';
  }

  // Elige qué video se reproduce dentro de la página y cuál enlace queda como alternativa.
  function pickVideo(n) {
    const urls = [n.youtube_url, n.alt_url].map((u) => String(u || '').trim()).filter(Boolean);
    if (!urls.length) return null;
    const embedUrl = urls.find((u) => videoInfo(u));
    const other = urls.find((u) => u !== embedUrl) || null;
    return { embed: embedUrl ? videoInfo(embedUrl) : null, embedUrl, other, first: urls[0] };
  }

  const MESSAGES = {
    VOTACION_CERRADA: 'La votación está cerrada.',
    VOTACION_ABIERTA: 'Primero debes cerrar la votación.',
    YA_VOTASTE: 'Ya se registró un voto con este acceso.',
    BOLETA_DESACTUALIZADA: 'Las categorías o nominados cambiaron. Recarga la página y revisa tus elecciones.',
    BOLETA_INVALIDA: 'No se pudo leer tu votación. Recarga la página.',
    LOGIN_REQUERIDO: 'Inicia sesión para votar.',
    CORREO_NO_PERMITIDO: 'Esa cuenta no es del dominio institucional permitido.',
    NO_AUTORIZADO: 'No tienes permiso para hacer esto.',
    USUARIO_NO_EXISTE: 'Esa cuenta no existe o no está confirmada. Créala primero en Supabase (ver guía).',
    NO_PUEDES_QUITARTE: 'No puedes quitarte tu propio acceso.',
    CONFIRMACION_INCORRECTA: 'Escribe BORRAR para confirmar.',
    HAY_VOTOS: 'No puedes cambiar el modo de acceso cuando ya hay votos.'
  };
  function errorText(err) {
    if (!err) return '';
    const raw = err.message || String(err);
    const key = Object.keys(MESSAGES).find((k) => raw.includes(k));
    if (key) return MESSAGES[key];
    if (err.code === '23503' || err.code === '23001') return 'Ya tiene votos, así que no se puede eliminar. Desactívalo para ocultarlo.';
    if (err.code === '23514') return 'Revisa los datos: hay un texto demasiado largo o un enlace no válido.';
    if (/invalid login credentials/i.test(raw)) return 'Correo o contraseña incorrectos.';
    if (/failed to fetch|network/i.test(raw)) return 'No hay conexión con el servidor. Inténtalo de nuevo.';
    return 'Algo salió mal: ' + raw;
  }

  return { configured, client, h, youtubeId, videoInfo, pickVideo, siteName, thumbnail, errorText };
})();

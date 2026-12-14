'use strict';
// Genera imágenes 1080x1920 (formato historia) con las elecciones.
const Recap = (() => {
  const W = 1080, H = 1920, PER_PAGE = 18;

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(null), 6000);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); resolve(null); };
      // El parámetro evita reutilizar una copia en caché descargada sin permiso CORS.
      img.src = src.startsWith('http') ? src + (src.includes('?') ? '&' : '?') + 'recap=1' : src;
    });
  }

  function box(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
  }

  function lines(ctx, text, maxWidth, maxLines) {
    const out = [''];
    for (const word of String(text).split(/\s+/)) {
      const last = out.length - 1;
      const test = out[last] ? out[last] + ' ' + word : word;
      if (ctx.measureText(test).width <= maxWidth || !out[last]) out[last] = test;
      else out.push(word);
    }
    const kept = out.slice(0, maxLines);
    return kept.map((line, i) => {
      let t = line;
      const cut = i === maxLines - 1 && out.length > maxLines;
      if (!cut && ctx.measureText(t).width <= maxWidth) return t;
      while (t && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
      return t + '…';
    });
  }

  async function page(items, images, logo, pageNo, pages) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const font = (weight, size) => `${weight} ${size}px Outfit, system-ui, sans-serif`;

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0d2a5c'); bg.addColorStop(0.45, '#071634'); bg.addColorStop(1, '#040b1c');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    if (logo) ctx.drawImage(logo, W / 2 - 60, 70, 120, 120);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9cc7ff'; ctx.font = font(600, 36); ctx.fillText('MIS VOTOS EN', W / 2, 250);
    ctx.fillStyle = '#f4f8ff'; ctx.font = font(800, 82); ctx.fillText('PSICO AWARDS', W / 2, 335);
    ctx.fillStyle = '#ffc857'; ctx.font = font(800, 50); ctx.fillText('2026', W / 2, 395);

    const cols = items.length > 7 ? 2 : 1;
    const rows = Math.ceil(items.length / cols);
    const gap = 20, left = 50, top = 450, areaH = 1340;
    const cw = (W - left * 2 - gap * (cols - 1)) / cols;
    const ch = Math.min((areaH - gap * (rows - 1)) / rows, cols === 1 ? 230 : 180);
    const offset = top + (areaH - (ch * rows + gap * (rows - 1))) / 2;

    ctx.textAlign = 'left';
    items.forEach((item, i) => {
      const x = left + (i % cols) * (cw + gap);
      const y = offset + Math.floor(i / cols) * (ch + gap);
      ctx.fillStyle = '#10264f'; box(ctx, x, y, cw, ch, 24); ctx.fill();
      ctx.strokeStyle = '#27508f'; ctx.lineWidth = 2; ctx.stroke();

      const pad = 14, size = ch - pad * 2;
      const img = images[i];
      ctx.save(); box(ctx, x + pad, y + pad, size, size, 16); ctx.clip();
      if (img) {
        const s = Math.max(size / img.width, size / img.height);
        ctx.drawImage(img, x + pad + (size - img.width * s) / 2, y + pad + (size - img.height * s) / 2, img.width * s, img.height * s);
      } else {
        ctx.fillStyle = '#1b4284'; ctx.fillRect(x + pad, y + pad, size, size);
        ctx.fillStyle = '#f4f8ff'; ctx.font = font(800, size * 0.55);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Ψ', x + pad + size / 2, y + pad + size / 2);
      }
      ctx.restore();

      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      const tx = x + pad * 2 + size, tw = cw - size - pad * 3;
      const small = cols === 1 ? 30 : 22, big = cols === 1 ? 46 : 32;
      ctx.font = font(600, small);
      const cat = lines(ctx, item.category.toUpperCase(), tw, 2);
      ctx.font = font(800, big);
      const name = lines(ctx, item.nominee, tw, 2);
      let ty = y + (ch - (cat.length * small * 1.2 + name.length * big * 1.1)) / 2 + small;
      ctx.fillStyle = '#7fb8ff'; ctx.font = font(600, small);
      cat.forEach((l) => { ctx.fillText(l, tx, ty); ty += small * 1.2; });
      ty += big - small;
      ctx.fillStyle = '#f4f8ff'; ctx.font = font(800, big);
      name.forEach((l) => { ctx.fillText(l, tx, ty); ty += big * 1.1; });
    });

    ctx.textAlign = 'center'; ctx.fillStyle = '#9cc7ff'; ctx.font = font(600, 32);
    ctx.fillText('Premios estudiantiles independientes' + (pages > 1 ? ` · ${pageNo}/${pages}` : ''), W / 2, 1855);

    return new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo crear la imagen'))), 'image/png'));
  }

  async function create(items) {
    if (document.fonts) {
      await Promise.all([600, 800].map((w) => document.fonts.load(`${w} 40px Outfit`))).catch(() => {});
    }
    const logo = await loadImage('assets/logo.svg');
    const pages = Math.ceil(items.length / PER_PAGE);
    const files = [];
    for (let p = 0; p < pages; p++) {
      const part = items.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
      const images = await Promise.all(part.map((i) => loadImage(i.img)));
      const blob = await page(part, images, logo, p + 1, pages);
      files.push(new File([blob], `psico-awards-2026-mis-votos${pages > 1 ? '-' + (p + 1) : ''}.png`, { type: 'image/png' }));
    }
    return files;
  }
  return { create };
})();

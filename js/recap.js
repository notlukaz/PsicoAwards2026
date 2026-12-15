'use strict';
// Genera la imagen "Mis votos": 1080 px de ancho, marco azul con esquinas doradas.
// Rejilla: 1 columna (hasta 4 categorías), 2 (hasta 12) o 3 (más de 12).
const Recap = (() => {
  const W = 1080, PER_PAGE = 21, MIN_H = 1080;
  const SERIF = 'Cinzel, Georgia, serif', SANS = 'Outfit, system-ui, sans-serif';
  const BLUE = '#3aa8ff', SOFT = '#8fc3f5', WHITE = '#f4f8ff';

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

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }

  // Parte el texto en hasta maxLines líneas y añade «…» si no cabe.
  function wrap(ctx, text, maxWidth, maxLines) {
    const out = [''];
    for (const word of String(text).split(/\s+/)) {
      const last = out.length - 1;
      const test = out[last] ? out[last] + ' ' + word : word;
      if (ctx.measureText(test).width <= maxWidth || !out[last]) out[last] = test;
      else out.push(word);
    }
    return out.slice(0, maxLines).map((line, i) => {
      const cut = i === maxLines - 1 && out.length > maxLines;
      if (!cut && ctx.measureText(line).width <= maxWidth) return line;
      let t = line;
      while (t && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
      return t + '…';
    });
  }

  function corner(ctx, x, y, dx, dy) {
    ctx.beginPath();
    ctx.moveTo(x + dx * 50, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * 50);
    ctx.stroke();
  }

  function header(ctx, logo, top) {
    const logoSize = 112, gap = 26;
    const f1 = `800 56px ${SERIF}`, f2 = `700 34px ${SERIF}`, f3 = `800 46px ${SERIF}`, f4 = `800 36px ${SERIF}`;
    ctx.font = f1; const w1 = ctx.measureText('MIS VOTOS').width;
    ctx.font = f2; const w2 = ctx.measureText('EN LOS').width;
    ctx.font = f3; const wA = ctx.measureText('#PSICO ').width, wB = ctx.measureText('AWARDS').width;
    const left = Math.max(w1, w2), right = wA + wB;
    const total = logoSize + gap + left + gap * 2 + 2 + right;
    const k = Math.min(1, (W - 150) / total);   // reduce todo si no cabe
    ctx.save();
    ctx.translate(W / 2, top); ctx.scale(k, k); ctx.translate(-total / 2, 0);

    const cx = logoSize / 2, cy = logoSize / 2 + 8;
    const g = ctx.createRadialGradient(cx - 14, cy - 14, 6, cx, cy, logoSize / 2);
    g.addColorStop(0, '#2a78c4'); g.addColorStop(1, '#0b3366');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, logoSize / 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1f5ea0'; ctx.lineWidth = 3; ctx.stroke();
    if (logo) ctx.drawImage(logo, cx - 36, cy - 38, 72, 72);

    const x1 = logoSize + gap;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = WHITE; ctx.font = f1; ctx.fillText('MIS VOTOS', x1, 66);
    ctx.fillStyle = SOFT; ctx.font = f2; ctx.fillText('EN LOS', x1, 112);

    const dx = x1 + left + gap;
    ctx.fillStyle = 'rgba(255,200,87,.55)'; ctx.fillRect(dx, 20, 2, 100);

    const x2 = dx + gap + 2;
    ctx.font = f3; ctx.fillStyle = WHITE; ctx.fillText('#PSICO ', x2, 62);
    ctx.fillStyle = BLUE; ctx.fillText('AWARDS', x2 + wA, 62);
    ctx.font = f4;
    const yw = ctx.measureText('2026').width, mid = x2 + right / 2;
    const gold = ctx.createLinearGradient(0, 80, 0, 116);
    gold.addColorStop(0, '#ffe08a'); gold.addColorStop(1, '#e8a317');
    ctx.fillStyle = gold; ctx.textAlign = 'center'; ctx.fillText('2026', mid, 112);
    ctx.fillStyle = 'rgba(255,200,87,.6)';
    ctx.fillRect(x2, 101, mid - yw / 2 - 16 - x2, 2);
    ctx.fillRect(mid + yw / 2 + 16, 101, x2 + right - (mid + yw / 2 + 16), 2);
    ctx.restore();
  }

  async function page(items, images, logo) {
    const cols = items.length > 12 ? 3 : items.length > 4 ? 2 : 1;
    const rows = Math.ceil(items.length / cols);
    const cardH = [0, 120, 96, 92][cols];
    const catSize = [0, 22, 17, 14.5][cols];
    const nameSize = [0, 36, 28, 23][cols];
    const gap = 16, side = cols === 3 ? 56 : 64;
    const headTop = 78, gridTop = 250, footH = 110;
    const gridH = rows * cardH + (rows - 1) * gap;
    const H = Math.max(MIN_H, gridTop + gridH + footH + 30);

    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, '#0f2f63'); bg.addColorStop(0.5, '#08193a'); bg.addColorStop(1, '#040b1c');
    ctx.fillStyle = bg; rr(ctx, 0, 0, W, H, 40); ctx.fill();
    ctx.strokeStyle = '#1b4f8c'; ctx.lineWidth = 10; rr(ctx, 5, 5, W - 10, H - 10, 36); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,200,87,.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    corner(ctx, 36, 36, 1, 1); corner(ctx, W - 36, 36, -1, 1);
    corner(ctx, 36, H - 36, 1, -1); corner(ctx, W - 36, H - 36, -1, -1);

    header(ctx, logo, headTop);

    // Si hay pocas tarjetas, se centran en vertical.
    const avail = H - footH - gridTop;
    const offset = gridTop + Math.max(0, (avail - gridH) / 2);
    const cw = (W - side * 2 - gap * (cols - 1)) / cols;
    items.forEach((item, i) => {
      const x = side + (i % cols) * (cw + gap);
      const y = offset + Math.floor(i / cols) * (cardH + gap);
      ctx.fillStyle = '#14294e'; rr(ctx, x, y, cw, cardH, cols === 3 ? 22 : 26); ctx.fill();
      ctx.strokeStyle = '#2b5c96'; ctx.lineWidth = 2; ctx.stroke();

      const pad = cols === 3 ? 11 : 12, size = cardH - pad * 2;
      ctx.save(); rr(ctx, x + pad, y + pad, size, size, 16); ctx.clip();
      const img = images[i];
      if (img) {
        const s = Math.max(size / img.width, size / img.height);
        ctx.drawImage(img, x + pad + (size - img.width * s) / 2, y + pad + (size - img.height * s) / 2, img.width * s, img.height * s);
      } else {
        ctx.fillStyle = '#07142e'; ctx.fillRect(x + pad, y + pad, size, size);
        ctx.fillStyle = SOFT; ctx.font = `800 ${size * 0.6}px ${SANS}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Ψ', x + pad + size / 2, y + pad + size / 2 + 2);
      }
      ctx.restore();

      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      const tx = x + pad * 2 + size + 2, tw = cw - size - pad * 3 - 14;
      ctx.font = `600 ${nameSize}px ${SANS}`;
      let name = wrap(ctx, item.nominee, tw, 2);
      const nsz = name.length > 1 ? nameSize * 0.86 : nameSize;
      if (name.length > 1) {
        ctx.font = `600 ${nsz}px ${SANS}`;
        name = wrap(ctx, item.nominee, tw, 2);
      }
      ctx.font = `700 ${catSize}px ${SANS}`;
      const cat = wrap(ctx, item.category.toUpperCase(), tw, name.length === 1 && cols === 3 ? 2 : 1);
      const block = cat.length * catSize * 1.2 + catSize * 0.2 + name.length * nsz * 1.12;
      let ty = y + (cardH - block) / 2 + catSize;
      ctx.fillStyle = BLUE; ctx.font = `700 ${catSize}px ${SANS}`;
      cat.forEach((l) => { ctx.fillText(l, tx, ty); ty += catSize * 1.2; });
      ty += catSize * 0.2 - catSize * 1.2 + nsz + catSize * 1.2 - catSize * 1.2;
      ctx.fillStyle = WHITE; ctx.font = `600 ${nsz}px ${SANS}`;
      name.forEach((l) => { ctx.fillText(l, tx, ty); ty += nsz * 1.12; });
    });

    // Pie: solo la marca, abajo a la derecha.
    ctx.fillStyle = 'rgba(58,168,255,.25)'; ctx.fillRect(side, H - footH + 14, W - side * 2, 2);
    ctx.textAlign = 'right'; ctx.fillStyle = SOFT; ctx.font = `600 26px ${SANS}`;
    ctx.fillText('PSICO AWARDS 2026', W - side, H - 62);

    return new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo crear la imagen'))), 'image/png'));
  }

  async function create(items) {
    if (document.fonts) {
      await Promise.all(['600 20px Outfit', '700 20px Outfit', '800 20px Outfit', '700 20px Cinzel', '800 20px Cinzel']
        .map((f) => document.fonts.load(f))).catch(() => {});
    }
    const logo = await loadImage('assets/logo.svg');
    const pages = Math.ceil(items.length / PER_PAGE);
    const files = [];
    for (let p = 0; p < pages; p++) {
      const part = items.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
      const images = await Promise.all(part.map((i) => loadImage(i.img)));
      const blob = await page(part, images, logo);
      files.push(new File([blob], `psico-awards-2026-mis-votos${pages > 1 ? '-' + (p + 1) : ''}.png`, { type: 'image/png' }));
    }
    return files;
  }
  return { create };
})();

'use strict';
// Imágenes pequeñas que suben o bajan girando despacio por detrás de la página.
// Para agregar más: sube el archivo a assets/flotantes/ y añade su nombre a la lista.
(() => {
  const CARPETA = 'assets/flotantes/';
  const IMAGENES = [
    '1.png', '2.png', '3.png', '4.png', '5.png',
    '7.png', '8.png', '99.png', '10.png', '11.png', '12.png'
  ];

  const AJUSTES = {
    tamano: [36, 64],        // tamaño mínimo y máximo en píxeles
    duracion: [14, 26],      // segundos que tarda en cruzar la pantalla (más alto = más lento)
    giro: [120, 420],        // grados que gira en todo el recorrido (más bajo = más lento)
    maxPC: 10,               // cuántas a la vez en computadora
    maxCelular: 5,           // cuántas a la vez en celular
    anchoContenido: 1100     // ancho de la columna central (igual que en el CSS)
  };

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const azar = (a, b) => a + Math.random() * (b - a);
  const lista = [...IMAGENES];

  // Capa de fondo: no recibe clics y queda debajo del contenido.
  const capa = document.createElement('div');
  capa.setAttribute('aria-hidden', 'true');
  Object.assign(capa.style, {
    position: 'fixed', inset: '0', zIndex: '0', overflow: 'hidden', pointerEvents: 'none'
  });
  document.body.prepend(capa);

  let activas = 0;
  const maximo = () => (innerWidth < 700 ? AJUSTES.maxCelular : AJUSTES.maxPC);

  // En pantallas anchas usa los márgenes laterales; en celulares, todo el ancho.
  function posicionX(tam) {
    const margen = (innerWidth - AJUSTES.anchoContenido) / 2;
    if (margen < 90) return azar(0, innerWidth - tam);
    const izquierda = Math.random() < 0.5;
    const ancho = Math.max(0, margen - tam - 8);
    return izquierda ? azar(4, 4 + ancho) : azar(innerWidth - margen + 4, innerWidth - margen + 4 + ancho);
  }

  function lanzar() {
    if (document.hidden || activas >= maximo() || !lista.length) return;
    const nombre = lista[Math.floor(Math.random() * lista.length)];
    const tam = azar(...AJUSTES.tamano);
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    Object.assign(img.style, {
      position: 'absolute', left: '0', top: '0', width: tam + 'px', height: 'auto',
      opacity: '0.9', willChange: 'transform', userSelect: 'none'
    });
    img.onerror = () => {                         // si el archivo no existe, se descarta
      const i = lista.indexOf(nombre);
      if (i >= 0) lista.splice(i, 1);
      img.remove();
    };
    img.onload = () => {
      activas++;
      const x = posicionX(tam), sube = Math.random() < 0.6;
      const desde = sube ? innerHeight + tam : -tam * 2;
      const hasta = sube ? -tam * 2 : innerHeight + tam;
      const vaiven = azar(-30, 30), giro = azar(...AJUSTES.giro) * (Math.random() < 0.5 ? -1 : 1);
      const anim = img.animate([
        { transform: `translate(${x}px, ${desde}px) rotate(0deg)` },
        { transform: `translate(${x + vaiven}px, ${(desde + hasta) / 2}px) rotate(${giro / 2}deg)` },
        { transform: `translate(${x}px, ${hasta}px) rotate(${giro}deg)` }
      ], { duration: azar(...AJUSTES.duracion) * 1000, easing: 'linear', fill: 'forwards' });
      anim.onfinish = () => { img.remove(); activas--; };
      capa.append(img);
    };
    img.src = CARPETA + nombre;
  }

  setInterval(lanzar, 1400);
  lanzar();
})();

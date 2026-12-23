const MAX_SCALE = 6;
const TAP_SCALE = 2.5;
const CLOSE_DISTANCE = 90;

/** Zeigt ein Bild im Vollbild: zwei Finger, Doppeltipp oder Mausrad vergrößern, Wischen nach unten schließt. */
export function createZoom(dialog) {
  const image = dialog.querySelector('img');
  const pointers = new Map();
  let view = { scale: 1, x: 0, y: 0 };
  let drag = 0; // Weg nach unten bei unvergrößertem Bild
  let moved = false;
  let lastTap = 0;

  const paint = () => {
    image.style.transform = `translate(${view.x}px, ${view.y + drag}px) scale(${view.scale})`;
  };

  function setView(scale, x, y) {
    const limited = Math.min(MAX_SCALE, Math.max(1, scale));
    // Nicht weiter schieben als bis zum Bildrand.
    const { clientWidth: width, clientHeight: height } = dialog;
    const fit = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const range = (size, frame) => Math.max(0, (size * fit * limited - frame) / 2);
    const [maxX, maxY] = [range(image.naturalWidth, width), range(image.naturalHeight, height)];
    view = {
      scale: limited,
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
    paint();
  }

  /** Vergrößert so, dass die Stelle unter dem Finger dort bleibt. */
  function zoomAt(scale, clientX, clientY) {
    const next = Math.min(MAX_SCALE, Math.max(1, scale));
    const [centerX, centerY] = [clientX - dialog.clientWidth / 2, clientY - dialog.clientHeight / 2];
    const factor = next / view.scale;
    setView(next, centerX - (centerX - view.x) * factor, centerY - (centerY - view.y) * factor);
  }

  const middle = () => {
    const points = [...pointers.values()];
    const [a, b = a] = points;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  image.addEventListener('pointerdown', (event) => {
    image.setPointerCapture(event.pointerId);
    if (!pointers.size) moved = false;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size > 1) moved = true;
  });
  image.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    const before = middle();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = middle();
    const [dx, dy] = [after.x - before.x, after.y - before.y];
    if (Math.hypot(dx, dy) > 2) moved = true;
    if (pointers.size > 1) {
      drag = 0;
      zoomAt(view.scale * (after.distance / (before.distance || 1)), after.x, after.y);
      setView(view.scale, view.x + dx, view.y + dy);
    } else if (view.scale > 1) {
      setView(view.scale, view.x + dx, view.y + dy);
    } else {
      drag = Math.max(0, drag + dy);
      paint();
    }
  });
  const release = (event) => {
    if (!pointers.delete(event.pointerId) || pointers.size) return;
    const close = drag > CLOSE_DISTANCE && event.type === 'pointerup';
    drag = 0;
    paint();
    if (close) {
      dialog.close();
      return;
    }
    if (moved || event.type !== 'pointerup') return;
    if (event.timeStamp - lastTap < 350) {
      lastTap = 0;
      zoomAt(view.scale > 1 ? 1 : TAP_SCALE, event.clientX, event.clientY);
    } else {
      lastTap = event.timeStamp;
    }
  };
  image.addEventListener('pointerup', release);
  image.addEventListener('pointercancel', release);
  dialog.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoomAt(view.scale * Math.exp(-event.deltaY / 400), event.clientX, event.clientY);
  }, { passive: false });
  dialog.addEventListener('click', ({ target }) => {
    if (target !== image) dialog.close();
  });

  return (source, alt, drawing) => {
    // Zeichnungen sind oft durchsichtig und wären auf Schwarz unsichtbar.
    image.classList.toggle('drawing', drawing);
    image.src = source;
    image.alt = alt;
    pointers.clear();
    drag = 0;
    lastTap = 0;
    view = { scale: 1, x: 0, y: 0 };
    paint();
    dialog.showModal();
  };
}

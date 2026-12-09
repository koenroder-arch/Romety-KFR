import { useEffect, useRef, useState } from 'react';

const HOLD_MS = 200; // zo lang vasthouden voordat je kunt slepen
const MOVE_TOLERANCE = 8; // beweeg je vóór die tijd meer dan dit, dan is het gewoon scrollen
const SHIFT_TRANSITION = 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1)';

/**
 * Foto's vasthouden en verslepen om de volgorde te veranderen (touch en muis).
 * - Houd een foto even vast: hij komt los en volgt je vinger.
 * - Terwijl je sleept schuiven de andere foto's al naar hun nieuwe plek, zodat je ziet waar hij komt.
 * - Laat los: je foto komt op die plek en de andere schuiven op.
 * - Zolang je sleept scrollt de pagina niet mee.
 *
 * De vinger volgen gebeurt rechtstreeks op het element (zonder de hele pagina opnieuw te tekenen),
 * zodat het slepen vloeiend blijft. Alleen als de doelplek verandert, wordt er opnieuw getekend.
 *
 * onMove(from, to) wordt aangeroepen bij het loslaten op een andere plek.
 */
export function usePhotoReorder({ count, onMove, disabled = false }) {
  const slotRefs = useRef([]);
  const rectsRef = useRef([]); // posities van de plekken bij het begin van het slepen
  const pressRef = useRef(null); // { idx, startX, startY, timer, pointerId, el }
  const [drag, setDrag] = useState(null); // { from, over }
  const dragRef = useRef(null);
  dragRef.current = drag;
  const suppressClickRef = useRef(false);

  // Tijdens het slepen de pagina niet laten scrollen
  const dragging = !!drag;
  useEffect(() => {
    if (!dragging) return undefined;
    const stop = (e) => { e.preventDefault(); };
    document.addEventListener('touchmove', stop, { passive: false });
    return () => document.removeEventListener('touchmove', stop);
  }, [dragging]);

  // Dichtstbijzijnde plek (met foto) bij je vinger
  const slotNear = (x, y) => {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < count; i += 1) {
      const r = rectsRef.current[i];
      if (!r) continue;
      const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
      if (d < bestDist) { bestDist = d; best = i; }
    }
    return best;
  };

  const clearPress = () => {
    if (pressRef.current?.timer) clearTimeout(pressRef.current.timer);
    pressRef.current = null;
  };

  const setDraggedTransform = (el, dx, dy) => {
    if (!el) return;
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.07)`;
  };

  const onPointerDown = (idx) => (e) => {
    if (disabled) return;
    if (e.button !== undefined && e.button !== 0) return;
    // Knoppen op de foto (verwijderen, vervangen) blijven gewoon knoppen
    if (e.target.closest?.('button, label, input')) return;
    clearPress();
    const el = e.currentTarget;
    const press = { idx, startX: e.clientX, startY: e.clientY, pointerId: e.pointerId, el, timer: null };
    press.timer = setTimeout(() => {
      if (pressRef.current !== press) return;
      rectsRef.current = slotRefs.current.map((s) => s?.getBoundingClientRect() || null);
      try { el.setPointerCapture?.(press.pointerId); } catch (err) { /* niet erg */ }
      if (navigator.vibrate) navigator.vibrate(25);
      el.style.transition = 'transform 0.12s ease-out';
      setDraggedTransform(el, 0, 0);
      setDrag({ from: idx, over: idx });
    }, HOLD_MS);
    pressRef.current = press;
  };

  const onPointerMove = (e) => {
    const press = pressRef.current;
    if (!press) return;
    const dx = e.clientX - press.startX;
    const dy = e.clientY - press.startY;
    if (!dragRef.current) {
      if (Math.hypot(dx, dy) > MOVE_TOLERANCE) clearPress();
      return;
    }
    press.el.style.transition = 'none';
    setDraggedTransform(press.el, dx, dy);
    const over = slotNear(e.clientX, e.clientY);
    if (over !== null && over !== dragRef.current.over) {
      if (navigator.vibrate) navigator.vibrate(8);
      setDrag((d) => (d ? { ...d, over } : d));
    }
  };

  const finish = (commit) => (e) => {
    const press = pressRef.current;
    const current = dragRef.current;
    clearPress();
    if (!current) return;
    try { press?.el?.releasePointerCapture?.(e.pointerId); } catch (err) { /* niet erg */ }
    if (press?.el) {
      press.el.style.transition = '';
      press.el.style.transform = '';
    }
    setDrag(null);
    suppressClickRef.current = true;
    setTimeout(() => { suppressClickRef.current = false; }, 50);
    if (commit && current.over !== null && current.over !== current.from) onMove(current.from, current.over);
  };

  /**
   * Stijl voor een plek tijdens het slepen. De vastgehouden foto ligt bovenop; de andere foto's
   * schuiven naar de plek waar ze terechtkomen als je nu loslaat.
   */
  const getSlotStyle = (idx) => {
    if (!drag) return {};
    if (idx === drag.from) {
      return { zIndex: 30, boxShadow: '0 16px 34px rgba(0,0,0,0.45)', cursor: 'grabbing' };
    }
    const { from, over } = drag;
    let target = idx;
    if (from < over && idx > from && idx <= over) target = idx - 1;
    else if (from > over && idx >= over && idx < from) target = idx + 1;
    const a = rectsRef.current[idx];
    const b = rectsRef.current[target];
    if (target === idx || !a || !b) return { transform: 'translate3d(0,0,0)', transition: SHIFT_TRANSITION };
    return {
      transform: `translate3d(${b.left - a.left}px, ${b.top - a.top}px, 0)`,
      transition: SHIFT_TRANSITION,
    };
  };

  const getSlotProps = (idx, hasPhoto) => {
    if (!hasPhoto) {
      return { ref: (el) => { slotRefs.current[idx] = el; } };
    }
    return {
      ref: (el) => { slotRefs.current[idx] = el; },
      onPointerDown: onPointerDown(idx),
      onPointerMove,
      onPointerUp: finish(true),
      onPointerCancel: finish(false),
      onContextMenu: (e) => e.preventDefault(),
      onClickCapture: (e) => {
        if (suppressClickRef.current) { e.preventDefault(); e.stopPropagation(); }
      },
    };
  };

  return { drag, getSlotProps, getSlotStyle };
}

/** Zet het element op plek `from` op plek `to` en schuift de rest op. */
export function moveItem(list, from, to) {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

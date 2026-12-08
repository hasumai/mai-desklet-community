import {occupiedSpan,overlaps,resizeSeparation} from './agenda-availability.mjs';
import { minuteLabel } from './agenda-model.mjs';

// Use viewport coordinates throughout so Windows display scaling and island zoom
// affect the time ruler and pointer by exactly the same factor.
export function bindAgendaDrag(root, { getDay, getRuler, getPlans, place, editAt, signal }) {
  const win = root.ownerDocument.defaultView;
  const scroll = root.querySelector('.ag-scroll');
  let gesture = null;
  let frame = 0;
  let suppressClick = false;

  function geometry(track, y) {
    const rect = track.getBoundingClientRect();
    const ruler=getRuler();
    return ruler.minuteAt((y-rect.top)/rect.height*ruler.height);
  }
  const snap = minutes => Math.round(minutes / 5) * 5;

  function target(g) {
    const rect = g.track.getBoundingClientRect();
    const viewport = scroll.getBoundingClientRect();
    if (g.x < rect.left || g.x > rect.right ||
        g.y < Math.max(rect.top, viewport.top) || g.y > Math.min(rect.bottom, viewport.bottom)) return null;
    const minute = geometry(g.track, g.y);
    const start = g.resize ? g.start : Math.max(0, Math.min(1440 - g.duration, snap(minute - g.offset)));
    const end = g.resize ? Math.min(1440, Math.max(start + Math.min(5, g.duration), snap(minute))) : start + g.duration;
    return {start, end};
  }
  function preview(g) {
    const slot = target(g);
    g.ghost.hidden = !slot;
    if (!slot) return;
    const {toY}=getRuler();
    g.ghost.style.top=toY(slot.start)+'px';
    g.ghost.style.height=(toY(slot.end)-toY(slot.start))+'px';
    const current={...g.original,...slot};
    const conflict = g.occupied.some(b => overlaps(current,b));
    const next=g.resize?g.occupied.filter(b=>b.start>=g.start).sort((a,b)=>occupiedSpan(a).start-occupiedSpan(b).start)[0]:null;
    const detail=next?resizeSeparation(current,next,slot.end):conflict?'时段重叠':'';
    g.ghost.classList.toggle('ag-conflict', conflict);
    g.ghost.textContent = minuteLabel(slot.start) + '–' + minuteLabel(slot.end) + (detail ? ' · '+detail : '');
  }
  function autoScroll() {
    const g = gesture;
    if (!g?.moving) return;
    const rect = scroll.getBoundingClientRect();
    if (g.x >= rect.left && g.x <= rect.right && g.y >= rect.top && g.y <= rect.bottom) {
      const delta = g.y < rect.top + 32 ? -8 : g.y > rect.bottom - 32 ? 8 : 0;
      if (delta) { scroll.scrollTop += delta; preview(g); }
    }
    frame = win.requestAnimationFrame(autoScroll);
  }
  function finish() {
    if (!gesture) return;
    const g = gesture;
    gesture = null;
    win.cancelAnimationFrame(frame);
    g.ghost.remove();
    root.classList.remove('ag-dragging');
    win.officeInteractionBusy = false;
    if (g.source.hasPointerCapture?.(g.pointer)) g.source.releasePointerCapture(g.pointer);
  }
  root.addEventListener('pointerdown', e => {
    suppressClick = false;
    const source = e.target.closest('[data-ag-task]');
    if (!source || gesture || e.button !== 0 || e.isPrimary === false) return;
    const track = root.querySelector('.ag-planned');
    const start = Number(source.dataset.start || 0);
    const ghost = root.ownerDocument.createElement('div');
    ghost.className = 'ag-ghost';
    const id = source.dataset.blockId;
    const plans=getPlans();
    const original=plans.find(b=>b.taskId===source.dataset.agTask&&b.id===id);
    const occupied=plans.filter(b=>b!==original);
    gesture = {source, track, ghost, occupied, original, id, taskId:source.dataset.agTask, day:getDay(),
      pointer:e.pointerId, x:e.clientX, y:e.clientY, originX:e.clientX, originY:e.clientY,
      duration:id ? Number(source.dataset.end) - start : Number(source.dataset.minutes)||30, start,
      offset:id ? geometry(track,e.clientY) - start : 0, resize:!!e.target.closest('.ag-grip'), moving:false};
    win.officeInteractionBusy = true;
    source.setPointerCapture?.(e.pointerId);
  });
  win.addEventListener('pointermove', e => {
    const g = gesture;
    if (!g || g.pointer !== e.pointerId) return;
    g.x=e.clientX; g.y=e.clientY;
    if (!g.moving) {
      if (Math.hypot(g.x-g.originX,g.y-g.originY) < 5) return;
      g.moving = true;
      root.classList.add('ag-dragging');
      g.track.append(g.ghost);
      signal();
      autoScroll();
    }
    preview(g);
  });
  win.addEventListener('pointerup', e => {
    const g = gesture;
    if (!g || g.pointer !== e.pointerId) return;
    g.x=e.clientX; g.y=e.clientY;
    const slot = g.moving && target(g);
    suppressClick = g.moving;
    finish();
    if (slot && g.day === getDay() && root.isConnected) place(g.taskId, g.id, slot,g.resize);
  });
  for (const event of ['pointercancel','lostpointercapture']) win.addEventListener(event, e => {
    if (gesture?.pointer === e.pointerId) finish();
  });
  win.addEventListener('blur', finish);
  win.addEventListener('keydown', e => { if (e.key === 'Escape' && gesture) { suppressClick = true; finish(); } });
  root.addEventListener('click', e => {
    const pointerClick = suppressClick && e.detail > 0;
    suppressClick = false;
    if (pointerClick) { e.stopImmediatePropagation(); return; }
    const track = e.target.closest('.ag-planned');
    if (track && !e.target.closest('button')) editAt(Math.max(0,Math.min(1435,snap(geometry(track,e.clientY)))));
  }, true);
  return {active:()=>!!gesture, cancel:finish};
}

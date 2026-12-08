import { internationalPrefix, recurringPrefix } from './quick-date.mjs';
import { uiText, firstWeekday, regionLocale } from './locale.mjs';
import {normalizeWrap,changeWrap} from './work-wrap-model.mjs';
import {meetingAction,activeWait} from './meeting-inbox-model.mjs';
export {activeWait} from './meeting-inbox-model.mjs';
import {countsFocusRound,focusEdit,lastFocusRound,restoreFocusFields} from './focus-edits.mjs';
export {lastFocusRound} from './focus-edits.mjs';
import {applyTaskRelay,normalizeRelay} from './task-relay-model.mjs';
import {changeDelivery,deliveryReceipts} from './delivery-model.mjs';
import {petTimings,petRecallLabels} from './companion-timings.mjs';
import {publicDay, hasHolidayCalendar, cleanIgnoredSuggestions, historySuggestions, validRule, historyTitle, isValidDateKey, matchesRuleDate} from './recurrence.mjs';
export {suggestionKey,ruleLabel,historySuggestions,ruleWeekdays,isValidDateKey} from './recurrence.mjs';
export {PAGE_TITLES, duplicateTaskPaths} from './office-model.mjs';
import { normalizeOffice, projectDetails, taskDetails, editOfficeTask, SHORTCUTS, PRIMARY_REQUIRED, DEFAULT_PRIMARY } from './office-model.mjs';
import { usagePreferences } from './usage.mjs';
import { commitDayReplan } from './agenda-replan.mjs';
import {commitAdjustment} from './agenda-adjust.mjs';
import { changeSchedule, validTimeBlock } from './agenda-model.mjs';
export {currentPlanBlocks} from './agenda-model.mjs';
export { usageRange, usageIdentity, filteredUsageRecords, usagePreferences, normalizeUsageSnapshot, summarizeUsage, usageDuration, usageLiveDuration, usageAppLabel, usageDashboard, demoUsage } from './usage.mjs';
// Keep the original key so the upgrade reads existing local data in place.
export const STORAGE_KEY = 'island-desktop-v1';
export const STATE_VERSION = 2;
// History has no automatic expiry or record cap. Storage quota errors must be
// surfaced by the caller; never prune old records to make a write succeed.
// The task cap applies only to NEW additions, never to restored saved data.
export const RETENTION_POLICY = Object.freeze({ automaticDeletion: false, records: 'all', todoLimit: 10000, storage: 'localStorage' });
const int = (value, fallback, min, max) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Math.round(Number(value)))) : fallback;
const timestamp = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const boundedMs = (value, fallback) => timestamp(value) ? Math.min(10800000, value) : fallback;
const nullableId = value => typeof value === 'string' && value ? value.slice(0, 100) : null;

export function dateKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dayBounds(key) {
  if (!isValidDateKey(key)) return null;
  const [year, month, day] = key.split('-').map(Number);
  // Construct consecutive LOCAL midnights: DST days are not always 24 hours.
  return [new Date(year, month - 1, day).getTime(), new Date(year, month - 1, day + 1).getTime()];
}
export const PET_RECALL_TARGETS=Object.freeze(Object.keys(petRecallLabels));
export function initialState(now = Date.now()) {
  return { version: STATE_VERSION, workWrap:normalizeWrap(), taskRelay:normalizeRelay(), deliveryReceipts:[], setup:{version:1,status:'pending'},profile:{nickname:''}, settings: { weekStart:'system', timeFormat:'system', waterUnit:'ml', focus: 25, rest: 5, cup: 250, goal: 2000, interval: 45, notifications: false, theme: 'classic', petFocusQuiet:true, petRecallTarget:'assistant', petLongPress:false, petClickPlace:false, petThrowAssist:false, ...petTimings() },
    focus: { mode: 'focus', running: false, remaining: 25 * 60, remainingMs: 25 * 60000, endAt: null, sessions: 0 },
    water: { history:{}, date: dateKey(now), amount: 0, enabled: false, workOnly: false, nextAt: null }, projects: [], office: {pins:[...DEFAULT_PRIMARY],aiEnabled:false,quietUntil:0},
    todos: [], taskTrash:[], dailyTemplates: [], ignoredRecurringSuggestions: [],
    focusTaskId: null, activeFocus: null, focusRecords: [], taskCompletions: [], legacySessions: 0, taskPlan: {placements:[],queue:[]},
    usage: {preferences: usagePreferences()}, finance: {monthlyCents:0,entries:[],schedules:{}} };
}
function uniqueId(prefix, now, existing) {
  const used = new Set(existing.map(item => item.id));
  const base = `${prefix}-${now}`;
  let id = base, suffix = 1;
  while (used.has(id)) id = `${base}-${suffix++}`;
  return id;
}
function cleanSegments(raw, startedAt, endedAt, active, preserveSeams = false) {
  if (!Array.isArray(raw)) return [];
  const segments = raw.filter(s => s && timestamp(s.startedAt) && (timestamp(s.endedAt) || (active && s.endedAt === null)))
    .map(s => ({ startedAt: Math.max(startedAt, s.startedAt), endedAt: s.endedAt === null ? null : Math.min(endedAt ?? Infinity, s.endedAt) }))
    .filter(s => s.endedAt === null || s.endedAt >= s.startedAt)
    .sort((a, b) => a.startedAt - b.startedAt);
  const result = [];
  for (const segment of segments) {
    const previous = result.at(-1);
    if (previous?.endedAt === null) break;
    if (previous && (segment.startedAt < previous.endedAt || !preserveSeams && segment.startedAt === previous.endedAt)) previous.endedAt = segment.endedAt === null ? null : Math.max(previous.endedAt, segment.endedAt);
    else result.push(segment);
  }
  return result;
}
function closedElapsed(session) {
  return session.segments.reduce((sum, segment) => sum + (segment.endedAt === null ? 0 : Math.max(0, segment.endedAt - segment.startedAt)), 0);
}
const pauseReasons = new Set(['电话','会议','临时事务','其他']);
function finishPause(session, now) {
  const pause = session.pauses?.at(-1);
  if (pause?.endedAt === null) pause.endedAt = Math.max(pause.startedAt, now);
}
function normalizeSession(raw, active = false) {
  if (!raw || !nullableId(raw.id) || !timestamp(raw.startedAt)) return null;
  if (!active && (!timestamp(raw.endedAt) || raw.endedAt < raw.startedAt || !['completed', 'interrupted'].includes(raw.status))) return null;
  const session = { id: nullableId(raw.id), taskId: nullableId(raw.taskId),
    taskTitle: typeof raw.taskTitle === 'string' && raw.taskTitle.trim() ? raw.taskTitle.trim().slice(0, 140) : null,
    startedAt: raw.startedAt, endedAt: active ? null : raw.endedAt,
    ...(raw.timing === 'up' ? {timing:'up'} : {}), plannedMs: boundedMs(raw.plannedMs, 0), elapsedMs: 0,
    status: active ? (raw.status === 'paused' ? 'paused' : 'running') : raw.status,
    reason: active ? null : raw.status === 'completed' ? (raw.reason==='finished-early'?'finished-early':'completed') : ['reset', 'mode-switch', 'task-change'].includes(raw.reason) ? raw.reason : 'reset',
    partial: raw.partial === true,
    segments: cleanSegments(raw.segments, raw.startedAt, active ? null : raw.endedAt, active, raw.extended === true) };
  if (Array.isArray(raw.pauses)) {
    const pauses = [];
    for (const p of raw.pauses) {
      if (!p || !timestamp(p.startedAt) || p.startedAt < session.startedAt || p.startedAt < (pauses.at(-1)?.endedAt ?? session.startedAt) || pauses.at(-1)?.endedAt === null) continue;
      if (p.endedAt === null ? !(active && session.status === 'paused') : !timestamp(p.endedAt) || p.endedAt < p.startedAt || p.endedAt > (session.endedAt ?? Infinity)) continue;
      pauses.push({startedAt:p.startedAt, endedAt:p.endedAt, ...(pauseReasons.has(p.reason) ? {reason:p.reason} : {}), ...(typeof p.note==='string'&&p.note.trim()?{note:p.note.trim().slice(0,120)}:{})});
    }
    if (pauses.length) session.pauses = pauses;
  }
  if(session.taskId&&validTimeBlock(raw.planSlot)){
    const {id,date,start,end}=raw.planSlot;session.planSlot={id,date,start,end};
  }
  if(typeof raw.reflection==='string'&&raw.reflection.trim())session.reflection=raw.reflection.trim().slice(0,800);
  restoreFocusFields(raw,session);
  if(raw.extended===true){session.extended=true;if(Number.isSafeInteger(raw.plannedMs)&&raw.plannedMs>10800000)session.plannedMs=raw.plannedMs;}
  session.elapsedMs = closedElapsed(session);
  return session;
}
function newSession(state, now, partial = false) {
  const task = state.todos.find(todo => todo.id === state.focusTaskId);
  if (!task) state.focusTaskId = null;
  const block=task?.timeBlocks?.find(b=>b.id===state.focus.pendingSlotId);
  delete state.focus.pendingSlotId;
  const planSlot=block&&{id:block.id,date:block.date,start:block.start,end:block.end};
  return { ...(planSlot?{planSlot}:{}), id: uniqueId('focus', now, state.focusRecords), taskId: task?.id ?? null, taskTitle: task?.text ?? null,
    ...(isCountUp(state) ? {timing:'up'} : {}), startedAt: now, endedAt: null, plannedMs: isCountUp(state) ? 0 : state.focus.remainingMs, elapsedMs: 0,
    status: state.focus.running ? 'running' : 'paused', reason: null, partial,
    segments: state.focus.running ? [{ startedAt: now, endedAt: null }] : [] };
}
export function normalizeState(raw, now = Date.now()) {
  const state = initialState(now);
  if (!raw || typeof raw !== 'object' || ![1, STATE_VERSION].includes(raw.version)) return state;
  if(typeof raw.restoreReceipt==='string'&&/^[a-f0-9-]{36}$/.test(raw.restoreReceipt))state.restoreReceipt=raw.restoreReceipt;
  state.setup={version:1,status:raw.setup?.version===1&&['pending','completed','skipped'].includes(raw.setup.status)?raw.setup.status:'legacy'};
  state.profile={nickname:typeof raw.profile?.nickname==='string'?raw.profile.nickname.trim().slice(0,24):''};
  const s = raw.settings || {};
  for (const [key, lo, hi] of [['focus', 1, 180], ['rest', 1, 60], ['cup', 50, 1000], ['goal', 250, 10000], ['interval', 1, 240]]) {
    state.settings[key] = int(s[key], state.settings[key], lo, hi);
  }
  if (['monday','sunday'].includes(s.weekStart)) state.settings.weekStart=s.weekStart;
  if (['12h','24h'].includes(s.timeFormat)) state.settings.timeFormat=s.timeFormat;
  if (s.waterUnit==='oz') state.settings.waterUnit='oz';
  state.settings.notifications = s.notifications === true;
  state.settings.theme = ['classic','paper','graphite'].includes(s.theme)?s.theme:'classic';
  for(const key of ['petLongPress','petClickPlace','petThrowAssist'])state.settings[key]=s[key]===true;
  state.settings.petFocusQuiet=s.petFocusQuiet!==false;
  state.settings.petRecallTarget=PET_RECALL_TARGETS.includes(s.petRecallTarget)?s.petRecallTarget:'assistant';
  Object.assign(state.settings,petTimings(s));
  state.usage.preferences = usagePreferences(raw.usage?.preferences);
  const f = raw.focus || {};
  state.focus.mode = f.mode === 'rest' ? 'rest' : 'focus';
  if (f.timing === 'up') state.focus.timing = 'up';
  state.focus.remaining = int(f.remaining, state.settings[state.focus.mode] * 60, 0, 10800);
  state.focus.remainingMs = raw.version === STATE_VERSION ? boundedMs(f.remainingMs, state.focus.remaining * 1000) : state.focus.remaining * 1000;
  state.focus.remaining = Math.ceil(state.focus.remainingMs / 1000);
  state.focus.sessions = int(f.sessions, 0, 0, Number.MAX_SAFE_INTEGER);
  state.focus.endAt = Number.isFinite(f.endAt) && f.endAt > 0 ? f.endAt : null;
  state.focus.running = f.running === true && (isCountUp(state) ? Boolean(raw.activeFocus) : state.focus.endAt !== null);
  if (!state.focus.running || isCountUp(state)) state.focus.endAt = null;
  const w = raw.water || {};
  state.water.enabled = w.enabled === true;
  state.water.workOnly = w.workOnly === true;
  for(const [day,ml] of Object.entries(w.history||{})){
    if(isValidDateKey(day)&&Number.isInteger(ml)&&ml>0&&ml<=20000)state.water.history[day]=ml;
  }
  if(isValidDateKey(w.date)){state.water.date=w.date;state.water.amount=int(w.amount,0,0,20000);}
  rollWaterDay(state.water,dateKey(now));
  state.water.nextAt = state.water.enabled ? (Number.isFinite(w.nextAt) && w.nextAt > 0 ? w.nextAt : now + state.settings.interval * 60000) : null;
  if (Array.isArray(raw.todos)) {
    const ids = new Set();
    state.todos = raw.todos.filter(t => t && typeof t.text === 'string' && t.text.trim()).map((t, i) => {
      let id = String(t.id || `restored-${i}`).slice(0, 100);
      if (ids.has(id)) { const base = `restored-${i}`; id = base; let suffix = 1; while (ids.has(id)) id = `${base}-${suffix++}`; }
      ids.add(id);
      return { id, ...(isDailyOrigin(t) ? {templateId:t.templateId, occurrenceDate:t.occurrenceDate} : {}), text: t.text.trim().slice(0, 140), done: t.done === true,
        dueDate: isValidDateKey(t.dueDate) ? t.dueDate : null, createdAt: timestamp(t.createdAt) ? t.createdAt : null };
    });
  }
  state.taskTrash=(Array.isArray(raw.taskTrash)?raw.taskTrash:[]).filter(batch=>batch&&typeof batch.id==='string'&&Array.isArray(batch.items)&&batch.items.length&&batch.items.every(row=>row?.task&&typeof row.task.id==='string'&&typeof row.task.text==='string'&&Number.isSafeInteger(row.index)&&row.index>=0));
  state.ignoredRecurringSuggestions=cleanIgnoredSuggestions(raw.ignoredRecurringSuggestions);
  const templates = Array.isArray(raw.dailyTemplates) ? raw.dailyTemplates : [];
  const templateIds = new Set();
  state.dailyTemplates = templates.filter(template => {
    if (!validDailyTemplate(template) || templateIds.has(template.id)) return false;
    templateIds.add(template.id);
    return true;
  }).map(({id, text, lastDate, rule,adopted,sourceTitle,projectId,estimateMinutes}) => ({id,...(projectId?{projectId}:{}),...estimateField(estimateMinutes),...(sourceTitle?{sourceTitle}:{}), text: text.trim(), lastDate, rule:rule || {unit:"day"},...(adopted?{adopted:{date:adopted.date,id:adopted.id}}:{})}));
  normalizeOffice(state,raw);state.workWrap=normalizeWrap(raw.workWrap);state.taskRelay=normalizeRelay(raw.taskRelay);
  state.deliveryReceipts=deliveryReceipts(raw.deliveryReceipts);
  state.taskPlan = priorityPlan({...state, taskPlan:raw.taskPlan});
  const finance=raw.finance || {};
  state.finance.monthlyCents=Number.isSafeInteger(finance.monthlyCents)&&finance.monthlyCents>=0&&finance.monthlyCents<=10000000000?finance.monthlyCents:0;
  if(validSalaryHistory(finance.salaryHistory))state.finance.salaryHistory={...finance.salaryHistory};
  if(validWeeklySchedule(finance.weeklySchedule))state.finance.weeklySchedule=finance.weeklySchedule.map(slots=>slots.map(pair=>[...pair]));
  if(finance.schedules&&typeof finance.schedules==='object'&&!Array.isArray(finance.schedules))for(const [date,slots] of Object.entries(finance.schedules)){if(isValidDateKey(date)&&validWorkSlots(slots))state.finance.schedules[date]=slots.map(pair=>[...pair]);}
  const moneyIds=new Set();
  if(Array.isArray(finance.entries))state.finance.entries=finance.entries.filter(e=>e&&nullableId(e.id)&&!moneyIds.has(e.id)&&moneyIds.add(e.id)&&['income','expense'].includes(e.type)&&Number.isSafeInteger(e.cents)&&e.cents>0&&e.cents<=10000000000&&isValidDateKey(e.date))
    .map(e=>({id:nullableId(e.id),type:e.type,cents:e.cents,date:e.date,category:typeof e.category==='string'?e.category.slice(0,20):'其他',note:typeof e.note==='string'?e.note.slice(0,100):'',...ledgerMetadata(e)}));
  if (raw.version === STATE_VERSION) {
    const completionIds = new Set();
    if (Array.isArray(raw.taskCompletions)) state.taskCompletions = raw.taskCompletions.filter(r => {
      if (!r || !nullableId(r.id) || !nullableId(r.taskId) || typeof r.taskTitle !== 'string' || !(timestamp(r.completedAt) || (r.completedAt === null && isValidDateKey(r.completedDate))) || completionIds.has(r.id)) return false;
      completionIds.add(r.id); return true;
    }).map(r => ({ id: nullableId(r.id), taskId: nullableId(r.taskId), taskTitle: r.taskTitle.slice(0, 140), ...estimateField(r.estimateMinutes), ...(typeof r.projectId==='string'?{projectId:r.projectId.slice(0,100)}:{}), completedAt: r.completedAt,
      completedDate: timestamp(r.completedAt) ? dateKey(r.completedAt) : r.completedDate,
      undoneAt: timestamp(r.undoneAt) && r.undoneAt >= (r.completedAt ?? dayBounds(r.completedDate)[0]) ? r.undoneAt : null }));
    const ids = new Set();
    if (Array.isArray(raw.focusRecords)) state.focusRecords = raw.focusRecords.map(r => normalizeSession(r)).filter(record => {
      if (!record || ids.has(record.id)) return false;
      ids.add(record.id); return true;
    });
    state.legacySessions = int(raw.legacySessions, 0, 0, Number.MAX_SAFE_INTEGER);
    state.focusTaskId = nullableId(raw.focusTaskId);
    state.activeFocus = state.focus.mode === 'focus' ? normalizeSession(raw.activeFocus, true) : null;
    if (isCountUp(state) && !state.activeFocus) state.focus.running = false;
    if (state.activeFocus && ids.has(state.activeFocus.id)) {
      // A saved completion and stale active pointer must never create a second record.
      state.activeFocus = null;
      Object.assign(state.focus, { running: false, remaining: 0, remainingMs: 0, endAt: null });
    }
    if (state.activeFocus) {
      state.focusTaskId = state.activeFocus.taskId;
      state.activeFocus.status = state.focus.running ? 'running' : 'paused';
      if (!state.focus.running) {
        state.activeFocus.segments = state.activeFocus.segments.filter(s => s.endedAt !== null);
        // Older versions and imported backups can contain a paused run with no pause log.
        if(state.activeFocus.pauses?.at(-1)?.endedAt!==null){
          const start=Math.max(state.activeFocus.segments.at(-1)?.endedAt??state.activeFocus.startedAt,state.activeFocus.pauses?.at(-1)?.endedAt??0);
          (state.activeFocus.pauses??=[]).push({startedAt:start,endedAt:null});
        }
      }
      if (state.focus.running && !state.activeFocus.segments.some(s => s.endedAt === null) && (isCountUp(state) || now < state.focus.endAt)) {
        state.activeFocus.segments.push({ startedAt: now, endedAt: null });
        state.activeFocus.partial = true;
      }
      state.activeFocus.elapsedMs = closedElapsed(state.activeFocus);
    }
  } else {
    // v1 only retained an all-time counter. Do not invent historical session dates.
    state.legacySessions = state.focus.sessions;
  }
  if (!state.activeFocus && !state.todos.some(t => t.id === state.focusTaskId)) state.focusTaskId = null;
  if(!state.activeFocus&&f.pendingSlotId&&state.todos.find(t=>t.id===state.focusTaskId)?.timeBlocks?.some(b=>b.id===f.pendingSlotId))
    state.focus.pendingSlotId=f.pendingSlotId;
  if (!state.activeFocus && state.focus.mode === 'focus' && state.focus.running && now < state.focus.endAt) {
    // An old running timer is tracked from migration onwards, not backdated.
    state.focus.remainingMs = state.focus.endAt - now;
    state.focus.remaining = Math.ceil(state.focus.remainingMs / 1000);
    state.activeFocus = newSession(state, now, true);
  } else if (raw.version === 1 && state.focus.mode === 'focus' && !state.focus.running && state.focus.remainingMs > 0 && state.focus.remainingMs < state.settings.focus * 60000) {
    state.activeFocus = newSession(state, now, true);
  }
  state.focus.sessions = Math.max(state.focus.sessions, state.legacySessions + state.focusRecords.filter(record => record.status === 'completed'&&countsFocusRound(record)).length);
  // A task created today and already done must have been completed today.
  // Preserve only that defensible date; the old format did not record a time.
  for (const todo of state.todos) {
    if (!todo.done || !timestamp(todo.createdAt) || todo.createdAt > now || dateKey(todo.createdAt) !== dateKey(now) || state.taskCompletions.some(r => r.taskId === todo.id && r.undoneAt === null)) continue;
    state.taskCompletions.push({ id: uniqueId('done-day', now, state.taskCompletions), taskId: todo.id, taskTitle: todo.text, projectId:todo.projectId||'',
      completedAt: null, completedDate: dateKey(now), undoneAt: null });
  }
  const back=f.returnTo;
  if(back&&state.focusRecords.some(r=>r.id===back.recordId&&r.status==='interrupted')&&typeof back.insertId==='string'){
    state.focus.returnTo={recordId:back.recordId,insertId:back.insertId,running:back.running===true,remainingMs:boundedMs(back.remainingMs,0)};
  }
  if(state.water.enabled&&state.water.workOnly)state.water.nextAt=waterReminderAt(state,state.water.nextAt);
  return state;
}
export function isCountUp(state) {
  return state.focus.mode === 'focus' && state.focus.timing === 'up';
}
export function configureFocus(state, timing, minutes) {
  if (state.focus.running || state.activeFocus || state.focus.mode !== 'focus') return false;
  if (!['up','down'].includes(timing) || (timing === 'down' && (!Number.isInteger(minutes) || minutes < 1 || minutes > 180))) return false;
  if (timing === 'up') state.focus.timing = 'up'; else delete state.focus.timing;
  if (timing === 'down') state.settings.focus = minutes;
  resetClock(state);
  return true;
}
export function endCountUp(state, now = Date.now()) {
  return isCountUp(state)&&endFocusSession(state,now);
}
export function endFocusSession(state, now = Date.now()) {
  if(state.focus.mode!=='focus'||!state.activeFocus)return false;
  if(completeTimer(state,now))return true;
  const reason=isCountUp(state)?'completed':'finished-early';
  if(finishSession(state,now,'completed',reason))state.focus.sessions++;
  Object.assign(state.focus, {running:false, remaining:0, remainingMs:0, endAt:null});
  return true;
}
export function remainingSeconds(state, now = Date.now()) {
  if (isCountUp(state)) {
    if (state.activeFocus) return Math.floor(segmentElapsed(state.activeFocus, null, now) / 1000);
    const last = lastFocusRound(state);
    return state.focus.remainingMs === 0 && last?.timing === 'up' && last.status === 'completed' ? Math.floor(last.elapsedMs / 1000) : 0;
  }
  return state.focus.running ? Math.max(0, Math.ceil((state.focus.endAt - now) / 1000)) : state.focus.remaining;
}
function closeActiveSegment(state, now) {
  const session = state.activeFocus;
  if (!session) return;
  const segment = session.segments.at(-1);
  if (segment && segment.endedAt === null) segment.endedAt = Math.max(segment.startedAt, Math.min(now, state.focus.endAt ?? now));
  session.elapsedMs = closedElapsed(session);
}
function finishSession(state, endedAt, status, reason) {
  const session = state.activeFocus;
  if (!session) return false;
  closeActiveSegment(state, endedAt);
  session.endedAt = session.segments.reduce((end, segment) => Math.max(end, segment.endedAt ?? segment.startedAt), Math.max(endedAt, session.startedAt));
  finishPause(session, session.endedAt);
  session.status = status; session.reason = reason;
  const isNew = !state.focusRecords.some(record => record.id === session.id);
  if (isNew) state.focusRecords.push(session);
  state.activeFocus = null;
  if (!state.todos.some(todo => todo.id === state.focusTaskId)) state.focusTaskId = null;
  return isNew;
}
function completeTimer(state, now) {
  const f = state.focus;
  if (!f.running || isCountUp(state) || now < f.endAt) return null;
  const mode = f.mode, endedAt = f.endAt;
  if (mode === 'focus') {
    if (state.activeFocus) { if (finishSession(state, endedAt, 'completed', 'completed')) f.sessions += 1; }
    else { f.sessions += 1; state.legacySessions += 1; }
  }
  Object.assign(f, { running: false, remaining: 0, remainingMs: 0, endAt: null });
  return mode === 'focus' ? 'focus-complete' : 'rest-complete';
}
export function toggleTimer(state, now = Date.now()) {
  const f = state.focus;
  // A click after expiry settles the old session once, rather than resuming it.
  const completion = completeTimer(state, now);
  if (completion) return [completion];
  if (f.running) {
    closeActiveSegment(state, now);
    f.remainingMs = isCountUp(state) ? 0 : Math.max(0, f.endAt - now); f.remaining = Math.ceil(f.remainingMs / 1000);
    f.endAt = null; f.running = false;
    if (state.activeFocus) {
      state.activeFocus.status = 'paused';
      (state.activeFocus.pauses ??= []).push({startedAt:now, endedAt:null});
    }
  } else {
    if (f.remaining <= 0) { f.remaining = state.settings[f.mode] * 60; f.remainingMs = f.remaining * 1000; }
    f.remainingMs = boundedMs(f.remainingMs, f.remaining * 1000);
    f.endAt = isCountUp(state) ? null : now + f.remainingMs; f.running = true;
    if (f.mode === 'focus') {
      if (!state.activeFocus) state.activeFocus = newSession(state, now);
      else { finishPause(state.activeFocus, now); state.activeFocus.status = 'running'; state.activeFocus.segments.push({ startedAt: now, endedAt: null }); }
    }
  }
  return [];
}
function resetClock(state) {
  Object.assign(state.focus, { running: false, remaining: state.settings[state.focus.mode] * 60, remainingMs: state.settings[state.focus.mode] * 60000, endAt: null });
}
export function resetTimer(state, now = Date.now()) {
  const completion = completeTimer(state, now);
  if (state.activeFocus) finishSession(state, now, 'interrupted', 'reset');
  resetClock(state);
  return completion ? [completion] : [];
}
export function selectMode(state, mode, now = Date.now()) {
  const selected = mode === 'rest' ? 'rest' : 'focus';
  if (state.focus.mode === selected) return [];
  const completion = completeTimer(state, now);
  if (state.activeFocus) finishSession(state, now, 'interrupted', 'mode-switch');
  state.focus.mode = selected; resetClock(state);
  return completion ? [completion] : [];
}
export function beginInsertedTask(state,id,now=Date.now()){
  const task=state.todos.find(t=>t.id===id&&!t.done);
  if(!task)return {ok:false,error:'待办已完成或已移除'};
  completeTimer(state,now);
  if(state.focus.returnTo)return {ok:false,error:'请先接回上一项专注'};
  if(state.activeFocus?.taskId===id)return {ok:false,error:'已经在处理这项任务'};
  if(state.activeFocus){
    const recordId=state.activeFocus.id,running=state.focus.running;
    const remainingMs=running?Math.max(0,(state.focus.endAt??now)-now):state.focus.remainingMs;
    finishSession(state,now,'interrupted','task-change');
    state.focus.returnTo={recordId,insertId:id,running,remainingMs};
  }
  delete state.focus.pendingSlotId;
  state.focus.mode='focus';state.focus.timing='up';state.focusTaskId=id;
  resetClock(state);toggleTimer(state,now);return {ok:true};
}
export function resumeEarlierFocus(state,now=Date.now()){
  const back=state.focus.returnTo;
  if(!back)return {ok:false,error:'没有待接回的专注'};
  if(state.activeFocus&&state.activeFocus.taskId!==back.insertId)return {ok:false,error:'请先结束当前专注'};
  const index=state.focusRecords.findIndex(r=>r.id===back.recordId&&r.status==='interrupted'),record=state.focusRecords[index];
  if(!record)return {ok:false,error:'原专注记录已移除'};
  if(record.taskId&&!state.todos.some(t=>t.id===record.taskId&&!t.done)){
    delete state.focus.returnTo;return {ok:true,message:'原待办已完成或移除'};
  }
  if(state.activeFocus){if(isCountUp(state))endCountUp(state,now);else resetTimer(state,now);}
  state.focusRecords.splice(index,1);
  state.activeFocus={...record,endedAt:null,status:'paused',reason:null};
  state.focusTaskId=record.taskId;delete state.focus.returnTo;
  if(record.timing==='up')state.focus.timing='up';else delete state.focus.timing;
  Object.assign(state.focus,{mode:'focus',running:false,endAt:null,remainingMs:back.remainingMs,remaining:Math.ceil(back.remainingMs/1000)});
  if(back.running)toggleTimer(state,now);
  else (state.activeFocus.pauses??=[]).push({startedAt:now,endedAt:null});
  return {ok:true};
}
export function assignFocusTask(state, id, now = Date.now(), { interrupt = false, blockId } = {}) {
  const taskId = id === null || id === '' ? null : String(id);
  if (taskId !== null && !state.todos.some(todo => todo.id === taskId)) return { ok: false, error: '这条待办已不存在。' };
  const block=blockId&&state.todos.find(t=>t.id===taskId)?.timeBlocks?.find(b=>b.id===blockId);
  if(blockId&&!block)return {ok:false,error:'这个时段已移除，请重新选择'};
  if(state.focusTaskId===taskId&&state.activeFocus){
    if(block&&state.activeFocus.planSlot?.id!==block.id)return {ok:false,error:'请先结束当前专注，再开始这个时段'};
    return {ok:true};
  }
  if(state.focusTaskId!==taskId)completeTimer(state,now);
  if (state.activeFocus && !interrupt) return { ok: false, error: '请先结束或重置当前专注，再切换关联待办。' };
  if (state.activeFocus) { finishSession(state, now, 'interrupted', 'task-change'); resetClock(state); }
  state.focusTaskId = taskId;
  if(block)state.focus.pendingSlotId=block.id;else delete state.focus.pendingSlotId;
  return { ok: true };
}
// Recognize a leading deadline only. Unrecognized text stays in the task title.
export function parseQuickTask(input, now=Date.now()){
  const original=String(input||'').trim();
  const recurring=recurringPrefix(original);
  if(recurring){const parsed=parseOneTimeTask(recurring.tail,now);return {...parsed,rule:recurring.rule};}
  return parseOneTimeTask(original,now);
}
function parseOneTimeTask(original,now){
  const base=new Date(now);let tail=original,day=new Date(base.getFullYear(),base.getMonth(),base.getDate(),12);
  // The original Chinese parser also handles ISO dates and delimiters without spaces.
  const foreign = original.startsWith('今日') && !/^今日\s*(?:午[前後]|\d{1,2}時)/u.test(original) ? null : internationalPrefix(original, base);
  if (foreign?.invalid) return {text:original,dueDate:dateKey(base),dueTime:''};
  if (foreign) {
    day.setDate(day.getDate()+foreign.offset);
    return {text:foreign.tail,dueDate:dateKey(day),dueTime:foreign.dueTime};
  }
  const date=tail.match(/^(今天|今日|明天|后天|下周[一二三四五六日天]|周[一二三四五六日天]|\d{4}-\d{2}-\d{2})/);
  if(date){
    const token=date[0];tail=tail.slice(token.length).trimStart();
    if(token.includes('-')){
      if(!isValidDateKey(token))return {text:original,dueDate:dateKey(base),dueTime:''};
      day=new Date(token+'T12:00:00');
    }else if(token.includes('周')){
      const target='一二三四五六日'.indexOf(token.at(-1).replace('天','日')),today=(day.getDay()+6)%7;
      day.setDate(day.getDate()+(token.startsWith('下周')?7+target-today:(target-today+7)%7));
    }else day.setDate(day.getDate()+({'明天':1,'后天':2}[token]||0));
  }
  let dueTime='';
  const time=tail.match(/^(上午|下午|晚上|中午|早上)?\s*(\d{1,2}|[零一二两三四五六七八九十]{1,3})(?:[:：](\d{2})|[点时](半|[零一二两三四五六七八九十\d]{1,3}分?)?)/);
  if(time){
    const number=s=>{
      s=s.replace('两','二');if(/^\d+$/.test(s))return Number(s);
      const n=c=>'零一二三四五六七八九'.indexOf(c);
      if(s.includes('十')){const [a,b]=s.split('十');return (a?n(a):1)*10+(b?n(b):0);}
      return n(s);
    };
    let hour=number(time[2]);const minute=time[3]?Number(time[3]):time[4]==='半'?30:time[4]?number(time[4].replace('分','')):0;
    if(['下午','晚上'].includes(time[1])&&hour<12||time[1]==='中午'&&hour<10)hour+=12;
    if(time[1]==='上午'&&hour===12)hour=0;
    if(hour>=0&&hour<24&&minute>=0&&minute<60){
      dueTime=String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');tail=tail.slice(time[0].length).replace(/^前|^之前/,'').trimStart();
    }
  }
  return {text:(date||dueTime)?tail.replace(/^[，,、：:\s]+/,''):original,dueDate:dateKey(day),dueTime};
}
export function captureQuickTasks(state,items,now=Date.now()){
  if(!items.length||items.length>10)return {ok:false,error:'请选择 1 至 10 条新待办'};
  const draft=structuredClone(state),todos=[];
  for(const item of items){
    if(!item.rule){const result=officeAction(draft,'task',item);if(!result.ok)return result;todos.push(result.todo);continue;}
    const rule={...item.rule,...(item.dueDate?{startDate:item.dueDate}:{}),...(item.dueTime?{dueTime:item.dueTime}:{})};
    const result=saveDailyTemplate(draft,item.text,null,now,rule);
    if(!result.ok)return result;
    const template=draft.dailyTemplates.at(-1);
    const occurrence=draft.todos.find(t=>t.templateId===template.id&&t.occurrenceDate===dateKey(now));
    if(occurrence){Object.assign(occurrence,{notes:item.notes||'',contact:item.contact||''});todos.push(occurrence);}
  }
  state.todos=draft.todos;state.dailyTemplates=draft.dailyTemplates;
  return {ok:true,todos};
}
export function addTodo(state, text, dueDate = null, now = Date.now()) {
  const value = typeof text === 'string' ? text.trim() : '';
  if (!value) return { ok: false, error: '请先填写待办内容。' };
  if (dueDate !== null && dueDate !== '' && !isValidDateKey(dueDate)) return { ok: false, error: '请选择有效日期。' };
  if (state.todos.length >= RETENTION_POLICY.todoLimit) return { ok: false, error: '当前最多新建 10,000 条任务；已有资料不会删除，请先导出备份再整理。' };
  const usedTaskIds = [...state.todos,...(state.taskTrash||[]).flatMap(batch=>batch.items.map(row=>row.task)), ...state.focusRecords.map(record => ({ id: record.taskId })), ...state.taskCompletions.map(record => ({ id: record.taskId })), { id: state.activeFocus?.taskId }];
  const todo = { id: uniqueId('todo', now, usedTaskIds), text: value.slice(0, 140), done: false, dueDate: dueDate || null, createdAt: now };
  Object.assign(todo,taskDetails()); state.todos.push(todo); return { ok: true, todo };
}
const dailyTemplateId = id => typeof id === 'string' && /^daily-[a-zA-Z0-9-]{1,60}$/.test(id);
export function validDailyTemplate(template) {
  return template && dailyTemplateId(template.id) && (template.projectId===undefined||typeof template.projectId==='string'&&template.projectId.length<=100) && typeof template.text === 'string' &&
    template.text.trim().length > 0 && template.text.length <= 140 && (template.sourceTitle===undefined || typeof template.sourceTitle==='string' && template.sourceTitle.length<=140) && (template.rule === undefined || validRule(template.rule)) &&
    (template.lastDate === null || isValidDateKey(template.lastDate)) && (template.adopted === undefined || (template.adopted && isValidDateKey(template.adopted.date) && typeof template.adopted.id==='string' && template.adopted.id.length>0 && template.adopted.id.length<=100));
}
export function isDailyOrigin(todo) {
  return dailyTemplateId(todo.templateId) && isValidDateKey(todo.occurrenceDate) &&
    todo.id === taskOccurrenceId(todo.templateId, todo.occurrenceDate);
}
export function taskOccurrenceId(templateId, date) {
  return templateId + '-' + date;
}
function estimateField(minutes){return Number.isInteger(minutes)&&minutes>=5&&minutes<=480?{estimateMinutes:minutes}:{};}
export function saveDailyTemplate(state, text, id = null, now = Date.now(), rule, fromHistory=false, minutes) {
  if(minutes!=null&&!estimateField(minutes).estimateMinutes)return {ok:false,error:'预计时长为 5–480 分钟'};
  const title = typeof text === 'string' ? text.trim() : '';
  if (!title || title.length > 140) return {ok:false, error:'请输入 1 至 140 字的任务标题'};
  if(rule!==undefined&&!validRule(rule)){
    const error=rule?.interval===2&&!isValidDateKey(rule.anchor)?'请选择隔周起始日':
      rule?.interval===2&&rule.endDate&&rule.endDate<rule.anchor?'截止日不能早于起始日':
      rule?.unit==='week'&&Array.isArray(rule.on)&&!rule.on.length?'请至少选择一个星期':'请选择有效周期';
    return {ok:false,error};
  }
  const projectId=(id?state.dailyTemplates.find(t=>t.id===id)?.projectId:fromHistory?.projectId)||'';
  if (state.dailyTemplates.some(t => t.id !== id && t.text === title && (t.projectId||'')===projectId)) return {ok:false, error:'已有同名每日任务'};
  if (id !== null) {
    const template = state.dailyTemplates.find(t => t.id === id);
    if (!template) return {ok:false, error:'每日任务已移除'};
    template.text = title;
    if(minutes!==undefined){delete template.estimateMinutes;Object.assign(template,estimateField(minutes));}
    if (rule) template.rule = {...rule};
    const day=dateKey(now), todayId=template.adopted?.date===day?template.adopted.id:taskOccurrenceId(id,day);
    const today = state.todos.find(t => t.id === todayId);
    if (today && !today.done){today.text=title;if(minutes!==undefined){delete today.estimateMinutes;Object.assign(today,estimateField(minutes));}}
  } else {
    if (state.todos.length >= RETENTION_POLICY.todoLimit) return {ok:false, error:'待办已满，请先整理后再添加'};
    const day=dateKey(now);
    const sourceTitle=typeof fromHistory==='string'?fromHistory:(fromHistory?.text||title);
    const matches=text=>historyTitle(text,day)===sourceTitle;
    const existingTask=fromHistory && state.todos.find(t=>t.dueDate===day && (t.projectId||'')===projectId && matches(t.text));
    const existingCompletion=fromHistory && state.taskCompletions.find(r=>r.undoneAt===null && r.completedDate===day && matches(r.taskTitle) && (r.projectId??state.todos.find(t=>t.id===r.taskId)?.projectId??'')===projectId);
    const originalId=recurrenceDue({rule},state.finance,day) && (existingTask?.id || existingCompletion?.taskId);
    state.dailyTemplates.push({id:'daily-' + crypto.randomUUID(), text:title, ...(projectId?{projectId}:{}), ...estimateField(minutes), lastDate:originalId?day:null,
      rule:rule||{unit:'day'},...(fromHistory?{sourceTitle}:{}),...(originalId?{adopted:{id:originalId,date:day}}:{})});
  }
  generateDailyTodos(state, now);
  return {ok:true};
}
export function recurrenceDue(template,finance,date) {
  const rule=template.rule||{unit:'day'};
  if(!matchesRuleDate(rule,date))return false;
  return rule.unit==='calendar-day'||rule.calendarDays===true||scheduleForDate(finance,date).length>0;
}
// Apply only local, explicitly selected historical titles. Commit the returned draft atomically.
export function recurrencePreview(rule,finance,from){
  if(!validRule(rule)||!isValidDateKey(from))return {dates:[],uncovered:''};
  const start=rule.interval===2&&rule.anchor>from?rule.anchor:from;
  const cursor=new Date(start+'T12:00:00Z'),dates=[];let uncovered='';
  for(let i=0;i<366&&dates.length<3;i++,cursor.setUTCDate(cursor.getUTCDate()+1)){
    if(cursor.getUTCFullYear()>9999)break;
    const day=cursor.toISOString().slice(0,10);
    if(rule.endDate&&day>rule.endDate)break;
    if(!matchesRuleDate(rule,day))continue;
    if(rule.unit!=='calendar-day'&&!rule.calendarDays&&!uncovered&&!hasHolidayCalendar(day)&&!Object.hasOwn(finance?.schedules||{},day))uncovered=day;
    if(recurrenceDue({rule},finance,day))dates.push(day);
  }
  return {dates,uncovered};
}

export function prepareHistoryImport(state, selections, now=Date.now()) {
  if(!Array.isArray(selections) || !selections.length || selections.length>100)throw Error('无效的历史任务选择');
  const known=historySuggestions(state,true);
  const draft=JSON.parse(JSON.stringify(state));
  let added=0;
  for(const selection of selections){
    const {text,rule}=selection||{};
    const choices=known.filter(c=>c.text===text&&(selection.projectId===undefined||c.projectId===selection.projectId));
    if(choices.length>1)throw Error('同名任务属于多个项目，请分别选择');
    if(!validRule(rule)||choices.length!==1)throw Error('所选任务与本机完成记录不一致');
    if(draft.dailyTemplates.some(t=>(t.text===text||t.sourceTitle===text)&&(t.projectId||'')===choices[0].projectId))continue;
    const result=saveDailyTemplate(draft,text,null,now,rule,choices[0]);
    if(!result.ok)throw Error(result.error);
    added++;
  }
  return {draft,added};
}
export function generateDailyTodos(state, now = Date.now()) {
  const day = dateKey(now);
  let changed = false, existing;
  for (const template of state.dailyTemplates) {
    if (template.lastDate && template.lastDate >= day) continue;
    if (!recurrenceDue(template,state.finance,day)) continue;
    const id = taskOccurrenceId(template.id, day);
    existing ??= new Set(state.todos.map(t => t.id));
    if (!existing.has(id)) {
      if (state.todos.length >= RETENTION_POLICY.todoLimit) break;
      state.todos.push({id, text:template.text, done:false, dueDate:day, createdAt:now,
        templateId:template.id, occurrenceDate:day, ...taskDetails({projectId:state.projects.some(p=>p.id===template.projectId)?template.projectId:''}), ...estimateField(template.estimateMinutes),...(template.rule?.dueTime?{dueTime:template.rule.dueTime}:{})});
    }
    template.lastDate = day;
    changed = true;
  }
  return changed;
}

export function updateTaskDate(state, id, dueDate) {
  const todo = state.todos.find(item => item.id === id);
  if (!todo) return { ok: false, error: '这条待办已不存在。' };
  if (dueDate !== null && dueDate !== '' && !isValidDateKey(dueDate)) return { ok: false, error: '请选择有效日期。' };
  todo.dueDate = dueDate || null;if(!todo.dueDate)delete todo.dueTime;return { ok: true };
}
export function removeTodo(state, id) {
  if (!state.todos.some(todo => todo.id === id)) return { ok: false, error: '这条待办已不存在。' };
  removeTodos(state,[id]);
  return { ok: true };
}
export function removeTodos(state,ids,archive=true){
 const removed=new Set(ids),byId=new Map(state.todos.map(t=>[t.id,t])),resolved=new Map();
 const parentFor=id=>{const chain=[],seen=new Set();let p=id;while(p&&removed.has(p)&&!resolved.has(p)&&!seen.has(p)){seen.add(p);chain.push(p);p=byId.get(p)?.parentId||'';}if(resolved.has(p))p=resolved.get(p);else if(seen.has(p))p='';for(const key of chain)resolved.set(key,p);return p;};
 if(archive){
  const items=state.todos.flatMap((task,index)=>removed.has(task.id)?[{task:structuredClone(task),index}]:[]);
  if(items.length){
   const links=state.todos.filter(t=>!removed.has(t.id)&&(removed.has(t.parentId)||t.dependencies?.some(id=>removed.has(id)))).map(t=>({id:t.id,parent:t.parentId,after:parentFor(t.parentId),deps:t.dependencies?.filter(id=>removed.has(id))||[]}));
   const plan=priorityPlan(state);
   state.taskTrash.push({id:uniqueId('trash',Date.now(),state.taskTrash),items,links,placements:plan.placements.filter(p=>removed.has(p.taskId)),queue:plan.queue.flatMap((id,index)=>removed.has(id)?[{id,index}]:[])});
  }
 }
 state.todos=state.todos.filter(t=>!removed.has(t.id));for(const t of state.todos){if(removed.has(t.parentId))t.parentId=parentFor(t.parentId);if(t.dependencies)t.dependencies=t.dependencies.filter(id=>!removed.has(id));}
 state.taskPlan=priorityPlan(state);if(removed.has(state.focusTaskId)&&!state.activeFocus)state.focusTaskId=null;return {ok:true};
}
export function restoreDeletedTasks(state,id){
 const batch=state.taskTrash.find(b=>b.id===id);
 if(!batch)return {ok:false,error:'这条待办已不存在。'};
 const existing=new Set(state.todos.map(t=>t.id));
 if(batch.items.some(r=>existing.has(r.task.id)))return {ok:false,error:'任务编号冲突，原记录仍在回收站'};
 for(const {index,task} of batch.items)state.todos.splice(index,0,structuredClone(task));
 const byId=new Map(state.todos.map(t=>[t.id,t]));
 for(const link of Array.isArray(batch.links)?batch.links:[]){
  const task=byId.get(link?.id);if(!task)continue;
  if(task.parentId===link.after)task.parentId=link.parent;
  task.dependencies=[...new Set([...(task.dependencies||[]),...(Array.isArray(link.deps)?link.deps:[])])];
 }
 normalizeOffice(state,state);
 const plan=priorityPlan(state);
 if(Array.isArray(batch.placements))plan.placements.push(...batch.placements);
 for(const row of Array.isArray(batch.queue)?batch.queue:[])if(row&&Number.isSafeInteger(row.index))plan.queue.splice(row.index,0,row.id);
 state.taskPlan=priorityPlan({...state,taskPlan:plan});state.taskTrash=state.taskTrash.filter(b=>b!==batch);
 return {ok:true};
}
export function todosForDate(state, key) {
  return isValidDateKey(key) ? state.todos.filter(todo => todo.dueDate === key || todo.timeBlocks?.some(b=>b.date===key)) : [];
}
export function setTodoDone(state, id, done, now = Date.now()) {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return { ok: false, error: '这条待办已不存在。' };
  done = Boolean(done);
  if (todo.done === done) return { ok: true };
  todo.done = done;
  state.taskPlan = priorityPlan(state);
  if (done) state.taskCompletions.push({ id: uniqueId('done', now, state.taskCompletions), taskId: id, taskTitle: todo.text, projectId:todo.projectId||'', ...estimateField(todo.estimateMinutes), completedAt: now, completedDate: dateKey(now), undoneAt: null });
  else for (const record of state.taskCompletions) if (record.taskId === id && record.undoneAt === null) record.undoneAt = Math.max(now, record.completedAt);
  return { ok: true };
}

export function todayDashboard(state, now = Date.now()) {
  const key = dateKey(now), bounds = dayBounds(key), summary = dailySummary(state, key, now);
  const completions = state.taskCompletions.filter(r => (timestamp(r.completedAt) ? dateKey(r.completedAt) : r.completedDate) === key);
  const timeline = completions.filter(r => timestamp(r.completedAt)).map(r => ({ kind: 'task', startedAt: r.completedAt, endedAt: r.completedAt, title: r.taskTitle, status: r.undoneAt === null ? 'completed' : 'undone' }));
  for (const session of [...state.focusRecords, ...(state.activeFocus ? [state.activeFocus] : [])]) {
    for (const segment of session.segments) {
      const startedAt = Math.max(segment.startedAt, bounds[0]);
      const endedAt = Math.min(segment.endedAt ?? Math.min(now, state.focus.endAt ?? now), bounds[1]);
      if (endedAt <= startedAt) continue;
      timeline.push({ kind: 'focus', startedAt, endedAt, title: session.taskTitle || uiText('自由专注'), status: session.status, partial: session.partial });
    }
  }
  timeline.sort((a, b) => b.startedAt - a.startedAt || b.endedAt - a.endedAt);
  const completedIds=new Set(state.taskCompletions.filter(record=>record.undoneAt===null).map(record=>record.taskId));
  return { date: key, dayStart: bounds[0], dayEnd: bounds[1], completedTasks: new Set(completions.filter(r => r.undoneAt === null).map(r => r.taskId)).size,
    plannedTasks: summary.todosCount, plannedDone: summary.doneTodosCount,
    untimedCompletions: completions.filter(r => r.completedAt === null && r.undoneAt === null).map(r => ({taskId:r.taskId, title:r.taskTitle})),
    waterMl: state.water.date === key ? state.water.amount : 0, waterGoalMl: state.settings.goal,
    focusMs: summary.elapsedMs, completedSessions: summary.completedCount, timeline,
    unknownCompletedTasks: state.todos.filter(t => t.done && t.dueDate === key && !completedIds.has(t.id)).length };
}
function segmentElapsed(session, bounds, now, deadline = now) {
  return session.segments.reduce((sum, segment) => {
    const start = Math.max(segment.startedAt, bounds?.[0] ?? -Infinity);
    const end = Math.min(segment.endedAt ?? Math.min(now, deadline), bounds?.[1] ?? Infinity);
    return sum + Math.max(0, end - start);
  }, 0);
}
// Retain one entry per session, with only the elapsed time attributable to each local date.
export function focusReviewRange(records,endDate,days,now=Date.now(),deadline=now){
 const rows=[],entries=[],cursor=new Date(endDate+'T12:00:00');
 if(!isValidDateKey(endDate)||![1,7,30].includes(days))return {rows,entries};
 for(let i=0;i<days;i++){
  const date=dateKey(cursor);
  rows.push({date,bounds:dayBounds(date),elapsedMs:0,completedCount:0,interruptedCount:0,activeMs:0});
  cursor.setDate(cursor.getDate()-1);
 }
 const low=rows.at(-1).bounds[0],high=rows[0].bounds[1];
 for(const record of records){
  const active=record.endedAt==null,end=active?now:record.endedAt;
  if(record.startedAt>=high||end<low)continue;
  const parts=[];
  for(const row of rows){
   const [from,to]=row.bounds;
   if(record.startedAt>=to||end<from)continue;
   const elapsedMs=segmentElapsed(record,row.bounds,end,active?deadline:end);
   const finishedHere=!active&&end>=from&&end<to;
   if(!elapsedMs&&!finishedHere)continue;
   parts.push({date:row.date,elapsedMs});
   row.elapsedMs+=elapsedMs;
   if(active)row.activeMs+=elapsedMs;
   if(finishedHere&&countsFocusRound(record))row[record.status==='interrupted'?'interruptedCount':'completedCount']++;
  }
  if(parts.length)entries.push({record,parts,elapsedMs:parts.reduce((sum,p)=>sum+p.elapsedMs,0)});
 }
 return {rows,entries};
}

export function focusRecordsForDate(state, key) {
  const bounds = dayBounds(key);
  if (!bounds) return [];
  return state.focusRecords.map(record => ({ ...record, dayElapsedMs: segmentElapsed(record, bounds, record.endedAt) }))
    .filter(record => record.dayElapsedMs > 0 || dateKey(record.endedAt) === key);
}
export function dailySummary(state, key = null, now = Date.now()) {
  key ??= dateKey(now);
  const bounds = dayBounds(key), todos = todosForDate(state, key);
  const summary = { date: key, elapsedMs: 0, focusMinutes: 0, completedCount: 0, interruptedCount: 0, activeMs: 0, todosCount: todos.length, doneTodosCount: todos.filter(t => t.done).length };
  if (!bounds) return summary;
  for (const record of state.focusRecords) {
    summary.elapsedMs += segmentElapsed(record, bounds, record.endedAt);
    if (countsFocusRound(record)&&dateKey(record.endedAt) === key) summary[record.status === 'completed' ? 'completedCount' : 'interruptedCount'] += 1;
  }
  if (state.activeFocus) summary.activeMs = segmentElapsed(state.activeFocus, bounds, now, state.focus.endAt ?? now);
  summary.elapsedMs += summary.activeMs;
  summary.focusMinutes = summary.elapsedMs / 60000;
  return summary;
}
export function taskFocusSummary(state, id, now = Date.now()) {
  const summary = { elapsedMs: 0, focusMinutes: 0, completedCount: 0, interruptedCount: 0, activeMs: 0 };
  for (const record of state.focusRecords) if (record.taskId === id) {
    summary.elapsedMs += record.elapsedMs;
    if(countsFocusRound(record))summary[record.status === 'completed' ? 'completedCount' : 'interruptedCount'] += 1;
  }
  if (state.activeFocus?.taskId === id) summary.activeMs = segmentElapsed(state.activeFocus, null, now, state.focus.endAt ?? now);
  summary.elapsedMs += summary.activeMs;
  summary.focusMinutes = summary.elapsedMs / 60000;
  return summary;
}

export function waterReminderAt(state, target) {
  if (!state.water.workOnly) return target;
  const day = beijingDate(target);
  const midnight = Date.parse(day+'T00:00:00+08:00');
  for (const [start,end] of scheduleForDate(state.finance,day)) {
    if (target < midnight+end*1000) return Math.max(target,midnight+start*1000);
  }
  const next = nextWorkDate(state.finance,day);
  return next ? Date.parse(next+'T00:00:00+08:00')+scheduleForDate(state.finance,next)[0][0]*1000 : null;
}
export function setWaterEnabled(state, enabled, now = Date.now()) {
  state.water.enabled = Boolean(enabled);
  state.water.nextAt = enabled ? waterReminderAt(state,now + state.settings.interval * 60000) : null;
}
function rollWaterDay(water,today){
  if(water.date===today){delete water.history?.[today];return false;}
  const history=water.history??={};
  if(water.amount>0)history[water.date]=water.amount;else delete history[water.date];
  water.date=today;water.amount=history[today]||0;delete history[today];
  return true;
}
export function addWater(state, now = Date.now(), milliliters) {
  const amount=milliliters===undefined?state.settings.cup:milliliters;
  if(!Number.isSafeInteger(amount)||amount<=0)return false;
  const todayAmount=state.water.date===dateKey(now)?state.water.amount:(state.water.history?.[dateKey(now)]||0);
  if(milliliters!==undefined&&amount>20000-todayAmount)return false;
  rollWaterDay(state.water,dateKey(now));
  state.water.amount = Math.min(20000, state.water.amount + amount);
  if (state.water.enabled) state.water.nextAt = waterReminderAt(state,now + state.settings.interval * 60000);
}
export function tick(state, now = Date.now()) {
  const events = [];
  if(rollWaterDay(state.water,dateKey(now)))events.push('new-day');
  const completion = completeTimer(state, now);
  if (completion) events.push(completion);
  if (state.water.enabled && state.water.workOnly) {
    const target = state.water.nextAt ?? now+state.settings.interval*60000;
    const allowed = waterReminderAt(state,target);
    if (allowed !== state.water.nextAt || (allowed !== null && allowed <= now && !isScheduledWorkTime(state.finance,now))) {
      state.water.nextAt = waterReminderAt(state,Math.max(now,target));
      events.push('water-rescheduled');
    }
  }
  if (state.water.enabled && state.water.nextAt !== null && now >= state.water.nextAt) {
    state.water.nextAt = waterReminderAt(state,now + state.settings.interval * 60000);
    if (state.water.amount < state.settings.goal) events.push('water-due');
    else events.push('water-rescheduled');
  }
  return events;
}
export function formatTime(seconds) {
  const n = Math.max(0, Math.ceil(seconds)); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}

export const SHELF_LIMITS = Object.freeze({ count: 10, fileBytes: 20 * 1024 * 1024, totalBytes: 50 * 1024 * 1024 });
// Read entries during drop while Chromium still grants access to the data store.
export function shelfDropEntries(transfer) {
  const items=Array.from(transfer?.items||[]).filter(item=>item.kind==='file');
  if(!items.length)return Array.from(transfer?.files||[]);
  return items.map(item=>{
    const entry=item.webkitGetAsEntry?.();
    return entry?.isDirectory?{name:entry.name,isDirectory:true}:item.getAsFile();
  });
}
export function validateShelfFile(existing, file) {
  if(!file)return '未能读取拖入的文件。';
  if(file.isDirectory)return '暂不支持文件夹。';
  if (existing.length >= SHELF_LIMITS.count) return '最多暂存 10 个文件，请先移除一些。';
  if (!Number.isFinite(file.size) || file.size < 0) return '无法读取文件大小。';
  if (file.size > SHELF_LIMITS.fileBytes) return '单个文件不能超过 20 MiB。';
  if (existing.reduce((sum, item) => sum + item.size, 0) + file.size > SHELF_LIMITS.totalBytes) return '暂存总量不能超过 50 MiB。';
  return null;
}
export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}
export function monthDays(year, month, startDay = 1) {
  const start = (new Date(year, month, 1).getDay() - startDay + 7) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const length = Math.ceil((start + count) / 7) * 7;
  return Array.from({ length }, (_, index) => index >= start && index < start + count ? index - start + 1 : null);
}

// Planning changes never reschedule tasks or modify completion history.
export const PRIORITY_ZONES = ['schedule','do','later','delegate'];
export function priorityPlan(state) {
  const pending = new Set(state.todos.filter(t=>!t.done).map(t=>t.id));
  const seen = new Set(), raw = state.taskPlan || {};
  const placements = (Array.isArray(raw.placements) ? raw.placements : []).filter(p=>{
    if(!p || !pending.has(p.taskId) || !PRIORITY_ZONES.includes(p.quadrant) || seen.has(p.taskId)) return false;
    seen.add(p.taskId);return true;
  }).map(p=>({taskId:p.taskId,quadrant:p.quadrant}));
  const waiting=new Set(state.todos.filter(activeWait).map(t=>t.id));
  const queue = [...new Set((Array.isArray(raw.queue)?raw.queue:[]).filter(id=>pending.has(id)&&!waiting.has(id)))];
  return {placements,queue};
}
export function queueClaimPreview(state,now=Date.now()){
  const date=dateKey(now),head=priorityPlan(state).queue[0];
  const task=head&&state.todos.find(t=>t.id===head);
  if(!task)return null;
  const slots=(task.timeBlocks||[]).filter(b=>b.date===date).map(({id,start,end})=>({id,start,end}));
  slots.sort((a,b)=>a.start-b.start||a.end-b.end||a.id.localeCompare(b.id));
  return {date,id:task.id,title:task.text,project:state.projects.find(p=>p.id===task.projectId)?.name||'',projectId:task.projectId||'',slots};
}
export function validateQueueClaim(state,preview,slotId,now=Date.now()){
  const current=queueClaimPreview(state,now);
  if(!current||!preview||current.date!==preview.date||current.id!==preview.id||
     current.title!==preview.title||current.projectId!==preview.projectId||current.project!==preview.project)
    return {ok:false,changed:true,error:'队首已变化，请重新确认'};
  if(current.slots.length!==preview.slots.length||current.slots.some((s,i)=>{
    const old=preview.slots[i];return s.id!==old.id||s.start!==old.start||s.end!==old.end;
  }))return {ok:false,changed:true,error:'今天的安排已变化，请重新选时段'};
  if(current.slots.length?!current.slots.some(s=>s.id===slotId):Boolean(slotId))
    return {ok:false,error:'请选择本次专注的时段'};
  return {ok:true};
}
export function placeTask(state,id,quadrant) {
  if(!state.todos.some(t=>t.id===id&&!t.done) || (quadrant!==null&&!PRIORITY_ZONES.includes(quadrant)))return false;
  const plan=priorityPlan(state);plan.placements=plan.placements.filter(p=>p.taskId!==id);
  if(quadrant!==null)plan.placements.push({taskId:id,quadrant});
  state.taskPlan=plan;return true;
}
export function queueTask(state,id,beforeId=null) {
  if(!state.todos.some(t=>t.id===id&&!t.done&&!activeWait(t)))return false;
  const plan=priorityPlan(state);
  if(beforeId===id)return false;
  if(beforeId!==null&&!plan.queue.includes(beforeId))return false;
  plan.queue=plan.queue.filter(item=>item!==id);
  const index=beforeId===null?plan.queue.length:plan.queue.indexOf(beforeId);
  plan.queue.splice(index,0,id);state.taskPlan=plan;return true;
}
export function unqueueTask(state,id) {
  const plan=priorityPlan(state);plan.queue=plan.queue.filter(item=>item!==id);state.taskPlan=plan;
}

export function weeklyReview(state, anchor = Date.now()) {
  const start = new Date(anchor); start.setHours(0,0,0,0);
  start.setDate(start.getDate() - (start.getDay()-firstWeekday(state.settings?.weekStart)+7)%7);
  const days = Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return {date:dateKey(d),tasks:[]};});
  // Use effective completion snapshots, retaining titles even after task deletion.
  const effective = new Map(), estimates=new Map(state.todos.map(t=>[t.id,t.estimateMinutes])), elapsed=new Map();
  for(const r of state.focusRecords)if(r.taskId)elapsed.set(r.taskId,(elapsed.get(r.taskId)||0)+r.elapsedMs);
  for(const r of state.taskCompletions) {
    if(r.undoneAt !== null)continue;
    const date=timestamp(r.completedAt)?dateKey(r.completedAt):r.completedDate;
    if(!isValidDateKey(date))continue;
    const previous=effective.get(r.taskId);
    if(!previous || date>previous.date || (date===previous.date&&(r.completedAt??0)>(previous.completedAt??0)))effective.set(r.taskId,{taskId:r.taskId,title:r.taskTitle,date,completedAt:r.completedAt,...estimateField(r.estimateMinutes??estimates.get(r.taskId))});
  }
  for(const task of effective.values()){
    if(task.estimateMinutes)task.actualMinutes=Math.round((elapsed.get(task.taskId)||0)/60000);
    days.find(d=>d.date===task.date)?.tasks.push(task);
  }
  for(const day of days)day.tasks.sort((a,b)=>(a.completedAt??Infinity)-(b.completedAt??Infinity)||a.taskId.localeCompare(b.taskId));
  // Only settled segments enter the report. A break or an insertion leaves a gap.
  const records=[...(state.focusRecords||[]),...(state.activeFocus?[state.activeFocus]:[])];
  for(const day of days){
    const bounds=dayBounds(day.date),totals=new Map();
    for(const r of records){
      const last=r.reflection&&r.segments.findLast(segment=>segment.endedAt>segment.startedAt);
      const noteAt=r.reflection&&r.endedAt!=null?(last?last.endedAt-1:r.endedAt):null;
      const includeNote=noteAt!=null&&noteAt>=bounds[0]&&noteAt<bounds[1];
      if(!includeNote&&(r.startedAt>=bounds[1]||(r.endedAt!=null&&r.endedAt<=bounds[0])))continue;
      const ms=segmentElapsed(r,bounds,0);if(!ms&&!includeNote)continue;
      const key=r.taskId||'',entry=totals.get(key)||{title:r.taskTitle||'自由专注',elapsedMs:0};
      if(includeNote)(entry.reflections??=[]).push(r.reflection);
      entry.elapsedMs+=ms;totals.set(key,entry);
    }
    if(totals.size)day.focus=[...totals.values()].sort((a,b)=>b.elapsedMs-a.elapsedMs);
  }
  const tasks=days.flatMap(d=>d.tasks);
  return {start:days[0].date,end:days[6].date,days,count:tasks.length,activeDays:days.filter(d=>d.tasks.length).length,untimed:tasks.filter(t=>t.completedAt===null).length,
    unknownDates:state.todos.filter(t=>t.done&&!effective.has(t.id)).length};
}
export function estimateComparison(task){
  return task.estimateMinutes?uiText('预计 {0} 分钟 · 累计专注 {1} 分钟',task.estimateMinutes,task.actualMinutes):'';
}
export function weeklyReviewText(review) {
  const date=key=>new Date(key+'T12:00:00').toLocaleDateString(regionLocale());
  const lines=[uiText('每周完成任务总结｜{0} — {1}',date(review.start),date(review.end)),uiText('完成 {0} 项任务，分布在 {1} 天。',review.count,review.activeDays),''];
  const weekdays=['周日','周一','周二','周三','周四','周五','周六'];
  review.days.forEach((day,i)=>{if(!day.tasks.length)return;lines.push(uiText('{0} {1} · {2} 项',date(day.date),uiText(weekdays[new Date(day.date+'T12:00:00').getDay()]),day.tasks.length));for(const task of day.tasks)lines.push(`- ${task.title.replace(/[\r\n]+/g,' ')}${task.completedAt===null?uiText('（具体时间未记录）'):''}${task.estimateMinutes?' · '+estimateComparison(task):''}`);lines.push('');});
  for(const day of review.days)if(day.focus?.length)lines.push(day.date+' '+uiText('专注用时'),...day.focus.flatMap(t=>['- '+t.title+' · '+(t.elapsedMs<60000?Math.floor(t.elapsedMs/1000)+uiText(' 秒'):Math.round(t.elapsedMs/60000)+uiText(' 分钟')),...(t.reflections||[]).map(note=>'  '+note.replace(/\n/g,'\n  '))]),'');
  if(!review.count)lines.push(uiText('本周暂无有完成日期的任务记录。'),'');
  lines.push(uiText('统计口径：按本机完成日期统计，已撤销的完成记录不计入。'));
  if(review.unknownDates)lines.push(uiText('另有 {0} 项历史已完成任务缺少可确认的完成日期，未计入周统计。',review.unknownDates));
  return lines.join('\n');
}
// Weekly schedule plus date overrides in Beijing time; scheduled hours, not attendance.
export function workCountdown(now = Date.now(), finance = null) {
  const local = new Date(Number(now) + 8 * 60 * 60 * 1000);
  const day = local.getUTCDay();
  const second = local.getUTCHours() * 3600 + local.getUTCMinutes() * 60 + local.getUTCSeconds() + local.getUTCMilliseconds() / 1000;
  const key=beijingDate(now),custom=Object.hasOwn(finance?.schedules||{},key);
  const slots = scheduleForDate(finance,key);
  const total = slots.reduce((n,[a,b]) => n+b-a,0);
  const remaining = slots.reduce((n,[a,b]) => n+Math.max(0,b-Math.max(a,second)),0);
  const active = slots.some(([a,b]) => second >= a && second < b);
  const before = slots.length > 0 && second < slots[0][0];
  const finished = slots.length === 0 || second >= slots.at(-1)[1];
  let target, label, status, breakText='';
  if (before) { target=slots[0][0];label='距离上班';status='尚未上班'; }
  else if (active) { target=slots.at(-1)[1];label='距离下班';status='工作中'; }
  else if (!finished) {
    const nextIndex=slots.findIndex(([start])=>start>second);
    const previousEnd=slots[nextIndex-1][1],nextStart=slots[nextIndex][0];
    target=nextStart;label='距离回岗';
    status=previousEnd>=11*3600&&nextStart<=14.5*3600?'午休中':'班间休息';
    breakText=slotTime(nextStart)+' 回岗 · '+slotTime(slots.at(-1)[1])+' 下班';
  }
  else {
    const next=nextWorkDate(finance,key);
    const days=next?(Date.parse(next+'T00:00:00Z')-Date.parse(key+'T00:00:00Z'))/86400000:0;
    target=next?days*86400+scheduleForDate(finance,next)[0][0]:null;label=next?'距离下次上班':'暂无后续排班';
    status=custom||publicDay(key)||validWeeklySchedule(finance?.weeklySchedule)?(slots.length?'今日已下班':'今天休息'):day===0?'周日休息':day===6?'周六下午休息':'今日已下班';
  }
  const targetDate=target===null?null:new Date(local.getTime()+(target-second)*1000);
  const targetText=targetDate?`${targetDate.getUTCMonth()+1}月${targetDate.getUTCDate()}日 ${String(targetDate.getUTCHours()).padStart(2,'0')}:${String(targetDate.getUTCMinutes()).padStart(2,'0')}`:'';
  return {day,status,label,targetText,breakText,seconds:target===null?null:Math.max(0,Math.ceil(target-second)),remaining:Math.ceil(remaining),total,progress:total?(total-remaining)/total:0,
    schedule:slots.length?slots.map(pair=>pair.map(slotTime).join('–')).join(' / '):'今天休息',
    hint:custom?'已应用当日工作时间':validWeeklySchedule(finance?.weeklySchedule)?'按每周排班计算':!finished&&!before?(active&&day!==6&&second<44100?'12:15 午休 · 13:45 继续':'按排班计算，不含午休'):'按北京时间自动切换'};
}

export function formatWorkTime(seconds) {
  if(seconds===null)return '—';
  const n=Math.max(0,Math.ceil(seconds));
  return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
}

export function beijingDate(now=Date.now()) { return new Date(Number(now)+28800000).toISOString().slice(0,10); }
export function moneyCents(value) {
  const text=String(value).trim();
  if(!/^\d+(\.\d{1,2})?$/.test(text))return null;
  const [whole,decimal='']=text.split('.'), cents=Number(whole)*100+Number(decimal.padEnd(2,'0'));
  return Number.isSafeInteger(cents)&&cents<=10000000000?cents:null;
}
const salaryMonthKey = key=>/^\d{4}-(0[1-9]|1[0-2])$/.test(key);
export function validSalaryHistory(history){
  return history && typeof history==='object' && !Array.isArray(history) && Object.hasOwn(history,'base') &&
    Object.entries(history).every(([key,value])=>(key==='base'||salaryMonthKey(key)) && Number.isSafeInteger(value)&&value>=0&&value<=1e10);
}
export function salaryForMonth(finance,month){
  const history=finance.salaryHistory;
  if(!history)return finance.monthlyCents;
  const latest=Object.keys(history).filter(key=>key!=='base'&&key<=month).sort().at(-1);
  return history[latest||'base'];
}
export function setMonthlySalary(finance,cents,month=beijingDate().slice(0,7),now=Date.now()){
  const current=beijingDate(now).slice(0,7);
  if(!salaryMonthKey(month)||month>current||!Number.isSafeInteger(cents)||cents<0||cents>1e10)return false;
  if(salaryForMonth(finance,month)===cents)return true;
  finance.salaryHistory??={base:finance.monthlyCents};
  finance.salaryHistory[month]=cents;
  finance.monthlyCents=salaryForMonth(finance,current);
  return true;
}
export function salaryMonthBasis(finance,now) {
  const date=new Date(Number(now)+28800000), year=date.getUTCFullYear(),month=date.getUTCMonth();
  let monthSeconds=0,weekdays=0,saturdays=0,adjustedDays=0;
  for(let d=1;d<=new Date(Date.UTC(year,month+1,0)).getUTCDate();d++){
    const day=new Date(Date.UTC(year,month,d)).getUTCDay();
    const key=new Date(Date.UTC(year,month,d)).toISOString().slice(0,10);
    if(Object.hasOwn(finance.schedules||{},key))adjustedDays++;
    const slots=scheduleForDate(finance,key);
    if(slots.length){if(day===6&&publicDay(key)!=='work')saturdays++;else weekdays++;}
    monthSeconds+=slots.reduce((sum,[start,end])=>sum+end-start,0);
  }
  return {monthSeconds,weekdays,saturdays,adjustedDays};
}
export function dailySalary(state,now=Date.now(),basis=salaryMonthBasis(state.finance,now),work=workCountdown(now,state.finance)) {
  const {monthSeconds,weekdays,saturdays,adjustedDays}=basis;
  const elapsed=work.total-work.remaining,salary=salaryForMonth(state.finance,beijingDate(now).slice(0,7));
  return {month:beijingDate(now).slice(0,7),weekdays,saturdays,adjustedDays,monthSeconds,secondCents:monthSeconds?salary/monthSeconds:0,hours:monthSeconds/3600,hourlyCents:monthSeconds?salary/(monthSeconds/3600):0,
    todayCents:monthSeconds?Math.floor(salary*elapsed/monthSeconds+1e-7):0,
    dailyCents:monthSeconds?Math.floor(salary*work.total/monthSeconds+1e-7):0};
}
export function ledgerAmount(value) {
  const terms=String(value).split(/[+＋]/);
  if(terms.length>32)return null;
  let sum=0;
  for(const term of terms){
    const amount=moneyCents(term);
    if(amount===null)return null;
    sum+=amount;
  }
  return sum<=1e10?sum:null;
}
function ledgerMetadata(entry){
  const result={};
  if(timestamp(entry.createdAt)&&entry.createdAt<=8640000000000000)result.createdAt=entry.createdAt;
  for(const field of ['projectId','expenseId'])if(nullableId(entry[field]))result[field]=nullableId(entry[field]);
  if(salaryMonthKey(entry.salaryMonth))result.salaryMonth=entry.salaryMonth;
  return result;
}
export function putLedgerEntry(state,input,now=Date.now()) {
  const cents=ledgerAmount(input.amount);
  if(cents===null||cents<=0)return {ok:false,error:'请输入大于 0 的金额，最多两位小数'};
  if(!['income','expense'].includes(input.type)||!isValidDateKey(input.date))return {ok:false,error:'请选择收支类型和有效日期'};
  if(input.date>beijingDate(now))return {ok:false,error:'请记录今天或过去已发生的收支'};
  const existing=input.id?state.finance.entries.find(e=>e.id===input.id):null;
  if(input.id&&!existing)return {ok:false,error:'这条记录已不存在'};
  const entry={id:existing?.id||uniqueId('money',now,state.finance.entries),type:input.type,cents,date:input.date,category:String(input.category||'其他').trim().slice(0,20)||'其他',note:String(input.note||'').trim().slice(0,100)};
  Object.assign(entry,ledgerMetadata({...existing,...input,createdAt:existing?existing.createdAt:now}));
  if(entry.expenseId&&(!state.finance.entries.some(e=>e.id===entry.expenseId&&e.type==='expense')||entry.type!=='income'))return {ok:false,error:'原支出已改变，请重新选择报销记录'};
  if(existing&&existing.type==='expense'&&entry.type!=='expense'&&state.finance.entries.some(e=>e.expenseId===existing.id))return {ok:false,error:'此支出已关联报销'};
  if(existing){delete existing.projectId;Object.assign(existing,entry);}else state.finance.entries.push(entry);
  return {ok:true,entry};
}
export function ledgerSummary(state,month=beijingDate().slice(0,7)) {
  const entries=state.finance.entries.filter(e=>e.date.startsWith(month)).slice().sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
  const income=entries.filter(e=>e.type==='income').reduce((s,e)=>s+e.cents,0),expense=entries.filter(e=>e.type==='expense').reduce((s,e)=>s+e.cents,0);
  return {entries,income,expense,balance:income-expense};
}

export function dailySavings(state,now=Date.now(),basis,work) {
  const salary=dailySalary(state,now,basis,work),today=beijingDate(now);
  let incomeCents=0,expenseCents=0;
  for(const entry of state.finance.entries){
    if(entry.date!==today)continue;
    if(entry.type==='income')incomeCents+=entry.cents;else expenseCents+=entry.cents;
  }
  return {...salary,incomeCents,expenseCents,savedCents:salary.todayCents+incomeCents-expenseCents};
}

export function monthlySavings(state,month=beijingDate().slice(0,7),now=Date.now()){
  if(!isValidDateKey(month+'-01'))return null;
  const today=beijingDate(now),[year,monthNumber]=month.split('-').map(Number);
  const clock=new Date(Number(now)+28800000),second=clock.getUTCHours()*3600+clock.getUTCMinutes()*60+clock.getUTCSeconds();
  let totalSeconds=0,elapsedSeconds=0;
  for(let day=1;day<=new Date(Date.UTC(year,monthNumber,0)).getUTCDate();day++){
    const date=`${month}-${String(day).padStart(2,'0')}`;
    for(const [start,end] of scheduleForDate(state.finance,date)){
      totalSeconds+=end-start;
      elapsedSeconds+=date<today?end-start:date===today?Math.max(0,Math.min(end,second)-start):0;
    }
  }
  const entries=ledgerSummary(state,month).entries.filter(e=>e.date<=today);
  const income=entries.filter(e=>e.type==='income').reduce((sum,e)=>sum+e.cents,0);
  const expense=entries.filter(e=>e.type==='expense').reduce((sum,e)=>sum+e.cents,0);
  const monthlyCents=salaryForMonth(state.finance,month);
  const salaryCents=totalSeconds?Math.floor(monthlyCents*elapsedSeconds/totalSeconds+1e-7):0;
  return {month,monthlyCents,totalSeconds,elapsedSeconds,salaryCents,income,expense,balance:income-expense,savedCents:salaryCents+income-expense,entries};
}

function workSlots(day){return day===0?[]:day===6?[[9*3600,12.5*3600]]:[[9*3600,12.25*3600],[13.75*3600,18.5*3600]];}

export function validWorkSlots(slots){
  return Array.isArray(slots)&&slots.length<=3&&slots.every((pair,i)=>Array.isArray(pair)&&pair.length===2&&pair.every(n=>Number.isInteger(n)&&n>=0&&n<=86400&&n%60===0)&&pair[0]<pair[1]&&(i===0||slots[i-1][1]<=pair[0]));
}
export function validWeeklySchedule(value){return Array.isArray(value)&&value.length===7&&value.every(validWorkSlots);}
export function weeklyWorkSchedule(finance){return (validWeeklySchedule(finance?.weeklySchedule)?finance.weeklySchedule:Array.from({length:7},(_,day)=>workSlots(day))).map(slots=>slots.map(pair=>[...pair]));}
export function setWeeklySchedule(state,weekly){
  if(!validWeeklySchedule(weekly))return {ok:false,error:'每周需填写七天；每天最多三段，结束须晚于开始，且不能重叠'};
  state.finance.weeklySchedule=weekly.map(slots=>slots.map(pair=>[...pair]));return {ok:true};
}
export function scheduleForDate(finance,date){
  const override=finance?.schedules?.[date];
  if(validWorkSlots(override))return override.map(pair=>[...pair]);
  const official=publicDay(date);
  if(official==='rest')return [];
  const week=weeklyWorkSchedule(finance),weekday=new Date(date+'T00:00:00Z').getUTCDay();
  if(official==='work'){
    // Use a normal weekday's shifts for a substituted workday, including evening shifts.
    return week.slice(1,6).find(slots=>slots.length) || week.find(slots=>slots.length) || [];
  }
  return week[weekday]||[];
}
export function nextWorkDate(finance,after){
  if(!isValidDateKey(after))return null;
  if(!weeklyWorkSchedule(finance).some(slots=>slots.length)){
    return Object.keys(finance?.schedules||{}).filter(d=>d>after&&isValidDateKey(d)&&scheduleForDate(finance,d).length).sort()[0]||null;
  }
  for(let t=Date.parse(after+'T00:00:00Z')+86400000;t<=Date.UTC(9999,11,31);t+=86400000){
    const day=new Date(t).toISOString().slice(0,10);
    if(scheduleForDate(finance,day).length)return day;
  }
  return null;
}
export function isScheduledWorkTime(finance,now=Date.now()){
 const clock=new Date(Number(now)+28800000);
 const second=clock.getUTCHours()*3600+clock.getUTCMinutes()*60+clock.getUTCSeconds();
 return scheduleForDate(finance,clock.toISOString().slice(0,10)).some(([start,end])=>start<=second&&second<end);
}
export function slotTime(second){return `${String(Math.floor(second/3600)).padStart(2,'0')}:${String(second%3600/60).padStart(2,'0')}`;}
export function setWorkSchedule(state,date,slots){
  if(!isValidDateKey(date)||date<'1900-01-01'||date>'9998-12-31')return {ok:false,error:'请选择有效日期'};
  if(slots!==null&&!validWorkSlots(slots))return {ok:false,error:'时段须按顺序填写，结束晚于开始，且不能重叠'};
  state.finance.schedules??={};
  if(slots===null)delete state.finance.schedules[date];else state.finance.schedules[date]=slots.map(pair=>[...pair]);
  return {ok:true};
}
export function financeBackup(state,now=Date.now()){
  return {app:'island-finance',version:1,exportedAt:new Date(now).toISOString(),finance:JSON.parse(JSON.stringify(state.finance))};
}
export function parseFinanceBackup(raw){
  const fail=error=>({ok:false,error});
  if(!raw||raw.app!=='island-finance'||raw.version!==1)return fail('请选择灵动岛账本备份文件');
  const f=raw.finance;
  if(!f||!Number.isSafeInteger(f.monthlyCents)||f.monthlyCents<0||f.monthlyCents>10000000000||!Array.isArray(f.entries))return fail('备份的底薪或流水格式无效');
  const ids=new Set();
  for(const e of f.entries){
    if(!e||typeof e.id!=='string'||!e.id||e.id.length>100||ids.has(e.id)||!['income','expense'].includes(e.type)||!Number.isSafeInteger(e.cents)||e.cents<=0||e.cents>10000000000||!isValidDateKey(e.date)||typeof e.category!=='string'||e.category.length>20||typeof e.note!=='string'||e.note.length>100)return fail('备份含无效或重复的流水，请检查文件');
    ids.add(e.id);
  }
  const schedules=f.schedules??{};
  if(!schedules||typeof schedules!=='object'||Array.isArray(schedules))return fail('备份的工作时间格式无效');
  for(const [date,slots] of Object.entries(schedules))if(!isValidDateKey(date)||date<'1900-01-01'||date>'9998-12-31'||!validWorkSlots(slots))return fail('备份包含无效工作时段');
  const finance={monthlyCents:f.monthlyCents,entries:f.entries.map(e=>({id:e.id,type:e.type,cents:e.cents,date:e.date,category:e.category,note:e.note,...ledgerMetadata(e)})),schedules:Object.fromEntries(Object.entries(schedules).map(([date,slots])=>[date,slots.map(p=>[...p])]))};
  if(f.salaryHistory!==undefined){if(!validSalaryHistory(f.salaryHistory))return fail('备份的历史底薪格式无效');finance.salaryHistory={...f.salaryHistory};}
  if(f.weeklySchedule!==undefined){if(!validWeeklySchedule(f.weeklySchedule))return fail('备份的每周排班格式无效');finance.weeklySchedule=weeklyWorkSchedule(f);}
  const dates=finance.entries.map(e=>e.date).sort();
  return {ok:true,finance,count:dates.length,from:dates[0]||null,to:dates.at(-1)||null};
}

export function officeAction(state,action,p={}) {
  if(action.startsWith('meeting-'))return meetingAction(state,action,p,dateKey());
  if(action.startsWith('wrap-'))return changeWrap(state,action,p,{addTodo,nextWorkDate,scheduleForDate});
  if(action.startsWith('fx-'))return focusEdit(state,action,p);
  if(action.startsWith('relay-'))return applyTaskRelay(state,action,p);
  if(action==='delivery-link'||action==='delivery-undo')return changeDelivery(state,action,p);
  if(action==='focus-pause-reason'){
    const session=state.activeFocus,pause=session?.pauses?.at(-1);
    if(!session || session.id!==p.id || session.status!=='paused' || pause?.endedAt!==null || pause.startedAt!==p.startedAt)return {ok:false,error:'本次暂停已结束'};
    if(!pauseReasons.has(p.reason))return {ok:false,error:'请选择暂停原因'};
    pause.reason=p.reason;return {ok:true};
  }
  if(action==='focus-reflection'){
    const record=state.activeFocus?.id===p.id?state.activeFocus:state.focusRecords.find(r=>r.id===p.id);
    if(!record)return {ok:false,error:'本轮记录已不存在'};
    if(typeof p.text!=='string'||p.text.length>800)return {ok:false,error:'本轮小结最多 800 字'};
    if(p.expected!==(record.reflection||''))return {ok:false,error:'小结已变化，请重新打开记录'};
    const text=p.text.trim();
    if(text)record.reflection=text;else delete record.reflection;
    return {ok:true};
  }
  if(action==='schedule-create-task'){
    const draft={...state,todos:state.todos.slice()};
    if(p.projectId&&!state.projects.some(project=>project.id===p.projectId))return {ok:false,error:'项目已不存在'};
    const added=addTodo(draft,p.text,p.block?.date);
    if(!added.ok)return added;
    if(p.projectId)added.todo.projectId=p.projectId;
    const result=changeSchedule(draft,'schedule-set',{taskId:added.todo.id,block:p.block});
    if(!result.ok)return result;
    state.todos=draft.todos;return added;
  }
  if(action==='schedule-adjust')return commitAdjustment(state,p,scheduleForDate(state.finance,p.date));
  if(action==='schedule-day-hours'){
    if(JSON.stringify(scheduleForDate(state.finance,p.date))!==JSON.stringify(p.expected))return {ok:false,error:'当天作息已经变更，请重新打开'};
    return setWorkSchedule(state,p.date,p.slots);
  }
  if(action==='schedule-replan')return commitDayReplan(state,p,scheduleForDate(state.finance,dateKey()),Date.now());
  if(['schedule-set','schedule-remove','schedule-batch','schedule-copy','schedule-split'].includes(action))return changeSchedule(state,action,p);
  if(action==='reschedule-tasks'){
    if(!isValidDateKey(p.dueDate))return {ok:false,error:'请选择有效日期'};
    if(!Array.isArray(p.items)||!p.items.length)return {ok:false,error:'请先选择待办'};
    const byId=new Map(state.todos.map(task=>[task.id,task]));
    const conflicts=p.items.filter(item=>{
      const task=byId.get(item?.id);
      return !task||task.done||task.dueDate!==item.dueDate;
    });
    if(conflicts.length)return {ok:false,error:'部分待办已更新，请重新核对',conflicts:conflicts.map(item=>item?.id)};
    const selected=new Set(p.items.map(item=>item.id));
    state.todos=state.todos.map(task=>selected.has(task.id)?{...task,dueDate:p.dueDate}:task);
    return {ok:true,count:selected.size};
  }
  if(action==='task-batch'){
    if(!Array.isArray(p.items)||!p.items.length||p.items.length>10||p.items.some(item=>!item||item.id))return {ok:false,error:'请选择 1 至 10 条新待办'};
    if(p.items.some(item=>item.sourceImageId&&state.todos.some(t=>t.sourceImageId===item.sourceImageId)))return {ok:false,error:'这张截图已添加过待办，可先撤销后重新添加'};
    const draft=JSON.parse(JSON.stringify(state)),added=[];
    for(const item of p.items){const previous=added.at(-1);if(p.chain&&previous&&(!item.projectId||previous.projectId!==item.projectId))return {ok:false,error:'请为依次执行的任务选择同一项目'};const result=officeAction(draft,'task',p.chain&&previous?{...item,dependencies:[previous.id]}:item);if(!result.ok)return result;added.push(result.todo);}
    state.todos=draft.todos;return {ok:true,todos:added};
  }
  if(action==='delete-batch'){
    if(!Array.isArray(p.ids)||p.ids.length>10||p.ids.some(id=>typeof id!=='string'))return {ok:false,error:'待办列表无效'};
    const draft=JSON.parse(JSON.stringify(state));removeTodos(draft,p.ids,false);Object.assign(state,draft);return {ok:true};
  }
  if(action==='task'){
    if(p.estimateMinutes!=null&&!estimateField(p.estimateMinutes).estimateMinutes)return {ok:false,error:'预计时长为 5–480 分钟'};
    if(p.dueTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.dueTime))return {ok:false,error:'截止时间无效'};
    if(p.dueDate && !isValidDateKey(p.dueDate))return {ok:false,error:'请选择有效日期'};
    let result=p.id?{ok:true,todo:state.todos.find(t=>t.id===p.id)}:addTodo(state,p.text,p.dueDate||null);
    if(!result.ok)return result;if(!result.todo)return {ok:false,error:'任务已不存在'};
    // A cached task editor must not overwrite schedules edited in another view.
    const next=editOfficeTask(state,result.todo.id,{...p,timeBlocks:result.todo.timeBlocks||[]});
    if(!next.ok){if(!p.id)removeTodos(state,[result.todo.id],false);return next;}
    if(p.dueDate!==undefined)result.todo.dueDate=p.dueDate||null;if(!result.todo.dueDate)delete result.todo.dueTime;return next;
  }
  if(action==='project-layout'){
    if(!state.projects.some(x=>x.id===p.projectId))return {ok:false,error:'项目不存在'};
    const previous=[];
    for(const t of state.todos)if(t.projectId===p.projectId&&t.position){
      previous.push({id:t.id,x:t.position.x,y:t.position.y});t.position=null;
    }
    return {ok:true,previous};
  }
  if(action==='project-layout-undo'){
    if(!state.projects.some(x=>x.id===p.projectId))return {ok:false,error:'项目不存在'};
    if(!Array.isArray(p.positions)||p.positions.some(row=>!row||typeof row.id!=='string'||![row.x,row.y].every(v=>Number.isFinite(v)&&v>=0&&v<=10000)))return {ok:false,error:'布局记录无效'};
    const byId=new Map(p.positions.map(row=>[row.id,row]));let restored=0;
    for(const t of state.todos){
      const saved=byId.get(t.id);
      if(saved&&t.projectId===p.projectId&&!t.position){t.position={x:saved.x,y:saved.y};restored++;}
    }
    return {ok:true,restored};
  }
  if(action==='done')return setTodoDone(state,p.id,p.done);
  if(action==='restore-trash')return restoreDeletedTasks(state,p.id);
  if(action==='clear-done')return removeTodos(state,state.todos.filter(t=>t.done).map(t=>t.id));
  if(action==='delete')return removeTodo(state,p.id);
  if(action==='project'){
    const name=typeof p.name==='string'?p.name.trim().slice(0,80):'';
    if(!name)return {ok:false,error:'请填写项目名称'};
    const project=p.id?state.projects.find(x=>x.id===p.id):{id:uniqueId('project',Date.now(),state.projects)};
    if(!project)return {ok:false,error:'项目不存在'};
    const merged={...project,...p},details=projectDetails(merged);
    if(['startDate','dueDate'].some(k=>merged[k]&&!isValidDateKey(merged[k]))||details.startDate&&details.dueDate&&details.startDate>details.dueDate)return {ok:false,error:'请检查项目起止日期'};
    const view=['tree','canvas','board'].includes(p.view)?p.view:project.view||'tree';
    Object.assign(project,{name,background:String(merged.background||'').slice(0,2000),...details,archived:merged.archived===true,view});if(!p.id)state.projects.push(project);
    return {ok:true,project};
  }
  if(action==='setup-skip'){state.setup={version:1,status:'skipped'};return {ok:true};}
  if(action==='setup-complete'){
    if(!Array.isArray(p.pins)||p.pins.length>5||new Set(p.pins).size!==p.pins.length||p.pins.some(x=>!SHORTCUTS.includes(x)))return {ok:false,error:'请检查快捷功能'};
    if(!validWeeklySchedule(p.weekly))return {ok:false,error:'请检查每周工作时间'};
    if(!Number.isSafeInteger(p.monthlyCents)||p.monthlyCents<0||p.monthlyCents>10000000000)return {ok:false,error:'请输入有效底薪'};
    if(!['classic','paper','graphite'].includes(p.theme)||typeof p.notifications!=='boolean'||typeof p.waterEnabled!=='boolean'||typeof p.nickname!=='string'||p.nickname.length>24)return {ok:false,error:'请检查基础设置'};
    state.office.pins=[...p.pins];state.office.navigationVersion=2;setWeeklySchedule(state,p.weekly);setMonthlySalary(state.finance,p.monthlyCents);
    state.settings.theme=p.theme;state.settings.notifications=p.notifications;state.profile={nickname:p.nickname.trim()};
    if(state.water.enabled!==p.waterEnabled)setWaterEnabled(state,p.waterEnabled);
    state.setup={version:1,status:'completed'};return {ok:true};
  }
  if(action==='weekly-schedule')return setWeeklySchedule(state,p.weekly);
  if(action==='preferences'){
    if(p.navigationVersion===2){if(!Array.isArray(p.pins)||p.pins.length>5||new Set(p.pins).size!==p.pins.length||p.pins.some(x=>!SHORTCUTS.includes(x)))return {ok:false,error:'最多选择五个不同的快捷功能'};state.office.pins=[...p.pins];state.office.navigationVersion=2;}

    if(p.navigationVersion!==2&&Array.isArray(p.pins)){const pins=[...new Set(p.pins)];if(pins.length!==DEFAULT_PRIMARY.length||pins.some(x=>!SHORTCUTS.includes(x))||!PRIMARY_REQUIRED.every(x=>pins.includes(x)))return {ok:false,error:'一级入口保留专注、工作倒计时、喝水和文件架，请选择另一个常用功能'};state.office.pins=pins;}
    if(typeof p.aiEnabled==='boolean')state.office.aiEnabled=p.aiEnabled;
    if(typeof p.resumeSubview==='boolean')state.office.resumeSubview=p.resumeSubview;
    if(Number.isFinite(p.quietUntil))state.office.quietUntil=Math.max(0,Math.min(p.quietUntil,Date.now()+86400000));
    return {ok:true};
  }
  return {ok:false,error:'未知操作'};
}

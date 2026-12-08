'use strict';

const EDGES = Object.freeze(['top', 'right', 'bottom', 'left']);
const TRIAL_MS = 60_000;
const ONCE_MS = 180_000;
const modeIsValid = value => value === 'top' || value === 'stroll';
function validEdges(value) {
  return Array.isArray(value) && value.length > 0 && value.length <= EDGES.length &&
    value.every(edge => EDGES.includes(edge)) && new Set(value).size === value.length;
}
function readPetPreferences(saved = {}) {
  const legacy = typeof saved?.strollEnabled === 'boolean';
  const pet = saved?.petPreferences;
  return {
    mode: modeIsValid(pet?.mode) ? pet.mode : saved?.strollEnabled === true ? 'stroll' : 'top',
    chosen: typeof pet?.chosen === 'boolean' ? pet.chosen : legacy,
    invitationDismissed: pet?.invitationDismissed === true,
    edges: validEdges(pet?.edges) ? [...pet.edges] : [...EDGES],
    workOnly: pet?.workOnly === true,
    returnOnFold: typeof pet?.returnOnFold === 'boolean' ? pet.returnOnFold : saved?.returnPetOnFold === true
  };
}

// Only explicit choices reach disk. A trial or a one-off visit ends on restart.
function createPetPreferences({saved, save, changed = () => {}, now = Date.now, schedule = setTimeout, unschedule = clearTimeout}) {
  let prefs = readPetPreferences(saved);
  let temporary = null, expiresAt = 0, timer = null;
  const snapshot = () => ({...prefs, edges: [...prefs.edges], temporary, expiresAt});
  function stop() {
    if (timer !== null) unschedule(timer);
    timer = null;
    temporary = null;
    expiresAt = 0;
  }
  function command(action = 'get', value) {
    if (temporary && now() >= expiresAt && action !== 'cancel') command('cancel');
    if (action === 'get') return snapshot();
    let next, duration = 0;
    switch (action) {
      case 'trial':
      case 'once':
        if (temporary === action) return snapshot();
        duration = action === 'trial' ? TRIAL_MS : ONCE_MS;
        break;
      case 'keep':
        if (temporary !== 'trial') return snapshot();
        next = {...prefs, mode: 'stroll', chosen: true, invitationDismissed: true};
        break;
      case 'choose':
        if (!modeIsValid(value)) throw new TypeError('显示模式无效');
        next = {...prefs, mode: value, chosen: true, invitationDismissed: true};
        break;
      case 'cancel':
        if (!temporary) return snapshot();
        break;
      case 'dismiss':
        next = {...prefs, invitationDismissed: true};
        break;
      case 'reset':
        next = {...readPetPreferences(), chosen: true, invitationDismissed: true};
        break;
      case 'import': {
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('桌宠设置无效');
        const keys = Object.keys(value);
        if (!keys.length || keys.some(key => !['mode', 'edges', 'workOnly', 'returnOnFold'].includes(key)) ||
          (Object.hasOwn(value, 'mode') && !modeIsValid(value.mode)) ||
          (Object.hasOwn(value, 'edges') && !validEdges(value.edges)) ||
          ['workOnly', 'returnOnFold'].some(key => Object.hasOwn(value, key) && typeof value[key] !== 'boolean'))
          throw new TypeError('桌宠设置无效');
        next = {...prefs, ...value};
        if (value.edges) next.edges = [...value.edges];
        if (value.mode) { next.chosen = true; next.invitationDismissed = true; }
        break;
      }
      default: throw new TypeError('桌宠操作无效');
    }
    if (next) {
      save(next);
      prefs = next;
    }
    // Changing a patrol option while trying the pet must not terminate its preview.
    if (action !== 'dismiss' && !(action === 'import' && !value.mode)) stop();
    if (duration) {
      temporary = action;
      expiresAt = now() + duration;
      timer = schedule(() => command('cancel'), duration);
      timer?.unref?.();
    }
    const result = snapshot();
    changed(result, action);
    return result;
  }
  return {command, snapshot, close: stop};
}
module.exports = {createPetPreferences, readPetPreferences};


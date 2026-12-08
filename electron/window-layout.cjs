'use strict';
const GOLDEN = (Math.sqrt(5) - 1) / 2;
const shell = {compact:{width:184*.5412,height:56*.5412},clock:{width:132*.5412,height:56*.5412},alarm:{width:462*.5412,height:56*.5412/GOLDEN},expanded:{width:462*.5412/GOLDEN,height:284*.5412}};
// Geometry above is the visible shell; native bounds additionally reserve its transparent fringe.
const expandedBounds = {width:Math.ceil(shell.expanded.width+32),height:170};
const alarmBounds = {width:270,height:Math.ceil(shell.alarm.height+12)};
function displayPreferences(value) {
  return { scale: [1, 1.25, 1.5].includes(value?.scale) ? value.scale : 1,
    displayId: Number.isInteger(value?.displayId) ? value.displayId : null };
}
function windowLayout(area, mode, requestedScale = 1, petAway = false) {
  // Electron work areas already use device-independent pixels. Do not multiply by DPI.
  const desired = displayPreferences({scale: requestedScale}).scale;
  const compactWidth=Math.ceil((petAway?shell.clock:shell.compact).width)+20;
  const baseWidth = mode === 'alarm' ? alarmBounds.width : mode === 'expanded' ? expandedBounds.width : compactWidth;
  const baseHeight = mode === 'alarm' ? alarmBounds.height : mode === 'expanded' ? expandedBounds.height : 42;
  const scale = Math.min(desired, area.width / (mode === 'dashboard' ? 320 : baseWidth), area.height / (mode === 'dashboard' ? 160 : baseHeight));
  const width = Math.min(Math.round((mode === 'dashboard' ? 992 : baseWidth) * scale), area.width);
  // Reserve enough scaled height for navigation, metrics and both chart lanes.
  // On larger displays retain the half-screen presentation; never cross the work area.
  const height = Math.min(mode === 'dashboard' ? Math.max(Math.round(area.height / 2 + 14 * scale), Math.round(474 * scale)) : Math.round(baseHeight * scale), area.height);
  return { mode, scale, ...(mode==='compact'?{compactWidth}:{}), bounds: { width, height, x: Math.round(area.x + (area.width - width) / 2), y: area.y },
    dashboardSize: { width: Math.max(1, width - 32 * scale), height: Math.max(1, height - 14 * scale) } };
}
module.exports = { windowLayout, displayPreferences, GOLDEN, shell, expandedBounds, alarmBounds };

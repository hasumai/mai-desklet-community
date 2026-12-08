'use strict';
const {createHash} = require('node:crypto');

function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

// Sorting stable IDs keeps group enumeration order outside the digest.
function buildManifest({actionBook}) {
  const entries = [];
  for (const [group, actions] of Object.entries(actionBook)) {
    actions.forEach((action, index) => {
      const id = group + '-' + String(index + 1).padStart(2, '0');
      entries.push([id, digest(action)]);
    });
  }
  entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return {algorithm: 'sha256', digest: digest(entries), actions: Object.fromEntries(entries)};
}

module.exports = {buildManifest, digest};

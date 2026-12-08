import { uiText } from './locale.mjs';

// Both the chat and screenshot draft editors use the same confirmation fields.
export function appendDraftSchedule(row, draft, index, {dateLabel, onEdit}) {
  const doc = row.ownerDocument;
  for (const [key, flag, type, label, clearLabel] of [
    ['dueDate', 'inferredDate', 'date', dateLabel, '清除推断日期'],
    ['dueTime', 'inferredTime', 'time', '草稿时间', '清除推断时间']
  ]) {
    const control = doc.createElement('input');
    control.type = type;
    control.value = draft[key] || '';
    control.setAttribute('aria-label', uiText(label) + ' ' + (index + 1));
    const clear = doc.createElement('button');
    clear.type = 'button';
    clear.className = 'ow-text-button';
    clear.textContent = uiText(clearLabel);
    function update(value) {
      draft[key] = value;
      draft[flag] = false;
      control.value = value;
      clear.remove();
      onEdit?.();
    }
    control.onchange = () => update(control.value);
    clear.onclick = () => { update(''); control.focus(); };
    row.append(control);
    if (draft[flag] && draft[key]) row.append(clear);
  }
}

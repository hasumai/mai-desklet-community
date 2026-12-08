import { isLanguage, languageKey, uiLocale, uiText } from './locale.mjs';

function translateStatic(root) {
  for (const element of root.querySelectorAll('[data-i18n]')) {
    for (const part of element.dataset.i18n.split(' ')) {
      if (part === 'text') {
        for (const node of element.childNodes) {
          if (node.nodeType === Node.TEXT_NODE) node.data = uiText(node.data);
        }
      } else if (element.hasAttribute(part)) {
        element.setAttribute(part, uiText(element.getAttribute(part)));
      }
    }
  }
  for (const template of root.querySelectorAll('template')) translateStatic(template.content);
}

document.documentElement.lang = uiLocale();
translateStatic(document);
for (const picker of document.querySelectorAll('[data-language-picker]')) picker.value = uiLocale();
window.islandDesktop?.setMenuLanguage?.(uiLocale());

document.addEventListener('change', event => {
  const picker = event.target;
  if (!picker.matches?.('[data-language-picker]') || !isLanguage(picker.value)) return;
  if (picker.value === uiLocale()) return;
  // A reload updates module-level labels too. Let the user finish unsaved edits first.
  const question = uiText('切换语言会重新加载。请先保存编辑并取出临时文件架里的文件。继续切换？');
  if (!window.confirm(question)) { picker.value = uiLocale(); return; }
  try { localStorage.setItem(languageKey, picker.value); }
  catch { picker.value = uiLocale(); window.alert(uiText('无法保存语言设置。')); return; }
  window.location.reload();
});

// Other open renderer windows share this preference. Refresh their labels on change.
window.addEventListener('storage', event => {
  if (event.key === languageKey && isLanguage(event.newValue) &&
      document.documentElement.lang !== event.newValue) window.location.reload();
});

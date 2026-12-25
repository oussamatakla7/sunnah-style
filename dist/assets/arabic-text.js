(() => {
  const clean = value => String(value ?? '').normalize('NFC').replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g, '');
  window.sunnahPlainArabic = clean;
  const attributes = ['aria-label', 'title', 'alt', 'placeholder'];
  function visit(node) {
    if (node.nodeType === 3) {
      if (node.parentElement?.closest('script,style,textarea,input,[contenteditable=true]')) return;
      const next = clean(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
      return;
    }
    if (node.nodeType !== 1) return;
    if (node.matches('script,style,textarea,input,[contenteditable=true]')) {
      for (const name of attributes) { const value = node.getAttribute(name); if (value && clean(value) !== value) node.setAttribute(name, clean(value)); }
      return;
    }
    for (const name of attributes) { const value = node.getAttribute(name); if (value && clean(value) !== value) node.setAttribute(name, clean(value)); }
    for (const child of node.childNodes) visit(child);
  }
  function init() {
    visit(document.body);
    document.title = clean(document.title);
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'childList') for (const node of record.addedNodes) visit(node);
        else visit(record.target);
      }
    }).observe(document.body, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attributes});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

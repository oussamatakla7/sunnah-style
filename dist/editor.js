const $ = id => document.getElementById(id);
let products;
let collectionDefs = window.storeCollections || [{id:1,name:"فساتين سهرة",nameEn:"Evening dresses",type:"category"},{id:2,name:"فساتين يومية",nameEn:"Everyday dresses",type:"category"},{id:3,name:"أطقم رياضية",nameEn:"Sportswear sets",type:"category"},{id:4,name:"حقائب",nameEn:"Bags",type:"category"},{id:5,name:"تشكيلة الشتاء",nameEn:"Winter Collection",type:"collection"}];
let pages;
let revision;
let currentSku = '';
let image = '';
let activePage;
let publishedPages = [];
const basePages = {index:['الرئيسية','/'],shop:['المتجر','/shop'],contact:['تواصلي معنا','/contact']};
const parsePage = html => new DOMParser().parseFromString(html, 'text/html');
const sectionSelector = 'main > section, main > div, main > article';
const layoutSelector = part => part === 'header' ? 'body > header.bar' : 'body > footer';
const isLayout = () => activePage?.startsWith('layout-');
const pageName = key => basePages[key]?.[0] || parsePage(pages[key]).title.split(' | Sunnah Style')[0];
let openRequest = 0;
let loadedPage;
let originalLayout;
const frame = $('preview');
const builder = frame.closest('.builder');
const mobileTabs = document.createElement('div');
mobileTabs.className = 'mobile-builder-tabs';
builder.before(mobileTabs);
function mobilePane(pane) {
  builder.dataset.pane = pane;
  for (const button of mobileTabs.children) button.setAttribute('aria-pressed', String(button.dataset.pane === pane));
}
for (const [pane, label] of [['preview','المعاينة'],['tools','أدوات التعديل']]) {
  const button = document.createElement('button');
  button.textContent = label;
  button.dataset.pane = pane;
  button.onclick = () => mobilePane(pane);
  mobileTabs.append(button);
}
mobilePane('preview');
function labelCells(row, labels) {
  labels.forEach((label, index) => { row.cells[index].dataset.label = label; });
}
const status = message => {
  $('status').textContent = message;
  const feedback = $('product-feedback');
  if (feedback) feedback.textContent = message;
};
function validateProduct() {
  const invalid = $('product-form').querySelector(':invalid');
  if (!invalid) return true;
  const label = invalid.closest('label')?.firstChild.textContent.trim() || 'بيانات المنتج';
  status('راجعي خانة «' + label + '» قبل الحفظ.');
  $('status').scrollIntoView({block:'nearest',behavior:'smooth'});
  invalid.focus();
  invalid.reportValidity();
  return false;
}
function upload(file, callback) {
  if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
    status('اختاري صورة JPEG أو PNG أو WebP أو GIF.');
    return;
  }
  if (file.size > 32 * 1024 * 1024) return status('اختاري صورة بحجم 32 MB أو أقل.');
  status('جارٍ تجهيز الصورة وضغطها تلقائيًا…');
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = .86;
      let data = canvas.toDataURL('image/jpeg', quality);
      while (data.length > 200000 && quality > .5) {
        quality -= .08;
        data = canvas.toDataURL('image/jpeg', quality);
      }
      if (data.length > 200000) {
        const smaller = document.createElement('canvas');
        const ratio = Math.sqrt(200000 / data.length) * .95;
        smaller.width = Math.max(1, Math.round(canvas.width * ratio));
        smaller.height = Math.max(1, Math.round(canvas.height * ratio));
        smaller.getContext('2d').drawImage(canvas, 0, 0, smaller.width, smaller.height);
        data = smaller.toDataURL('image/jpeg', .78);
      }
      while (Math.ceil((data.length - data.indexOf(',') - 1) * 3 / 4) > 150000) {
        const next = document.createElement('canvas');
        next.width = Math.max(1, Math.floor(canvas.width * .8));
        next.height = Math.max(1, Math.floor(canvas.height * .8));
        next.getContext('2d').drawImage(canvas, 0, 0, next.width, next.height);
        canvas.width = next.width; canvas.height = next.height;
        canvas.getContext('2d').drawImage(next, 0, 0);
        data = canvas.toDataURL('image/jpeg', .78);
      }
      callback(data);
      status('الصورة جاهزة. احفظي المنتج لنشرها على المتجر.');
    };
    img.onerror = () => status('تعذّر قراءة الصورة.');
    img.src = reader.result;
  };
  reader.onerror = () => status('تعذّر قراءة الصورة.');
  reader.readAsDataURL(file);
}

let view = 'pages';
let productsOnly = false;
const userTab = document.createElement('button');
userTab.type = 'button';
userTab.dataset.tab = 'users';
userTab.textContent = '♙ المستخدمون';
userTab.hidden = true;
document.querySelector('.side').append(userTab);
const ordersTab = document.createElement('button');
ordersTab.type = 'button';
ordersTab.dataset.tab = 'orders';
ordersTab.textContent = 'الطلبات';
ordersTab.hidden = true;
userTab.before(ordersTab);
function showView(next) {
  if (productsOnly && !next.startsWith('product') && next !== 'collections') return;
  if (view === 'page-editor' && next !== view && !applyInspector()) return;
  view = next;
  for (const id of ['pages','products','layout','menu-editor','page-editor','product-editor','users','orders','collections']) $(id).hidden = id !== next;
  for (const button of document.querySelectorAll('.side [data-tab]')) {
    if (button.dataset.tab === (['users','orders','collections'].includes(next) ? next : next.startsWith('product') ? 'products' : next === 'menu-editor' || next === 'layout' || (next === 'page-editor' && $('page').value.startsWith('layout-')) ? 'layout' : 'pages')) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  const target = {'page-editor':'page-actions','product-editor':'product-actions',products:'list-actions',collections:'collection-list-actions',layout:'layout-actions','menu-editor':'menu-actions'}[next];
  $('actions').hidden = !target;
  if (target) $(target).append($('actions'));
  if (next === 'collections') listCollections();
  if (next === 'users') refreshUsers();
  if (next === 'orders') loadOrders();
}
for (const button of document.querySelectorAll('[data-tab]')) button.onclick = () => showView(button.dataset.tab);
function editPage(key, title) {
  if (!pages) return;
  $('page').value = key;
  $('page-title').textContent = title;
  $('editor-back').textContent = key.startsWith('layout-') ? 'الهيدر والفوتر' : 'الصفحات';
  showView('page-editor');
  mobilePane(key.startsWith('/pages/') && !parsePage(pages[key]).querySelector('main').children.length ? 'tools' : 'preview');
  openPage();
}
$('editor-back').onclick = () => showView(isLayout() ? 'layout' : 'pages');
function listPages() {
  $('page-rows').replaceChildren(...[...Object.keys(basePages), ...Object.keys(pages).filter(key => key.startsWith('/pages/'))].map(key => {
    const row = document.createElement('tr');
    row.insertCell().textContent = pageName(key);
    const link = row.insertCell();
    if (basePages[key] || publishedPages.includes(key)) {
      const a = document.createElement('a');
      Object.assign(a, {href:basePages[key]?.[1] || key, target:'_blank', rel:'noopener', textContent:'عرض الصفحة'});
      link.append(a);
    } else link.textContent = key + ' · مسودّة';
    const edit = document.createElement('button');
    edit.textContent = 'تعديل بصري';
    edit.onclick = () => editPage(key, pageName(key));
    row.insertCell().append(edit);
    labelCells(row, ['','الرابط','']);
    return row;
  }));
}
$('new-page').onclick = () => { $('new-page-form').hidden = false; $('new-title').focus(); };
$('cancel-page').onclick = () => { $('new-page-form').hidden = true; };
async function sourceFor(key) {
  if (pages[key]) return pages[key];
  const response = await fetch('/' + key + '.html');
  if (!response.ok) throw Error();
  return response.text();
}
$('new-page-form').onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const name = $('new-title').value.trim();
  const key = '/pages/' + $('new-slug').value;
  if (!name || Object.hasOwn(pages, key)) return status('أدخلي اسمًا ورابطًا غير مستخدم.');
  const submit = form.querySelector('button');
  submit.disabled = true;
  try {
    const doc = parsePage(await sourceFor('contact'));
    doc.title = name + ' | Sunnah Style';
    doc.querySelector('meta[name=description]')?.remove();
    doc.querySelector('main').replaceChildren();
    doc.querySelectorAll('[aria-current=page]').forEach(node => node.removeAttribute('aria-current'));
    const base = doc.createElement('base');
    base.href = '/';
    doc.head.prepend(base);
    pages[key] = '<!doctype html>\n' + doc.documentElement.outerHTML;
    form.reset();
    form.hidden = true;
    listPages();
    editPage(key, name);
    status('أضيفت الصفحة. اختاري العناصر لبنائها ثم احفظي المسودّة أو انشريها.');
  } catch { status('تعذّر إنشاء الصفحة.'); }
  finally { submit.disabled = false; }
};
for (const button of document.querySelectorAll('[data-layout]')) button.onclick = () =>
  editPage('layout-' + button.dataset.layout, button.textContent);
for (const button of document.querySelectorAll('[data-width]')) button.onclick = () => {
  frame.dataset.width = button.dataset.width;
  for (const choice of document.querySelectorAll('[data-width]')) choice.setAttribute('aria-pressed', String(choice === button));
};

const nodes = () => {
  const doc = frame.contentDocument;
  const root = isLayout() ? doc.querySelector(layoutSelector(activePage.slice(7))) : doc.querySelector('main');
  if (!root) return [];
  const targets = 'h1,h2,h3,h4,p,a:not(:has(img,svg)),img,iframe,hr,[data-builder-widget],.campaign';
  return [...(isLayout() ? [root] : root.querySelectorAll(sectionSelector)), ...root.querySelectorAll(targets)];
};
let highlighted;
let hoverNode;
function mark(node, style) {
  if (!node) return;
  node.style.setProperty('outline', style);
  node.style.setProperty('outline-offset','-2px');
}
const originalOutlines = new WeakMap();
function outline(node, color) {
  if (!node) return;
  if (!originalOutlines.has(node)) originalOutlines.set(node, node.getAttribute('style'));
  mark(node, '2px solid ' + color);
}
function restoreOutline(node) {
  if (!node || !originalOutlines.has(node)) return;
  const old = originalOutlines.get(node);
  if (old === null) node.removeAttribute('style');
  else node.setAttribute('style',old);
  originalOutlines.delete(node);
}
function clearOutlines() {
  restoreOutline(hoverNode);
  restoreOutline(highlighted);
}
function highlight() {
  clearOutlines();
  hoverNode = null;
  highlighted = selectedNode();
  outline(highlighted, '#a02562');
}
function listElements(selected) {
  if (!applyInspector(false)) return;
  const items = nodes();
  $('element').replaceChildren(...items.map((node, index) => {
    const label = {HR:'فاصل',HEADER:'الهيدر',FOOTER:'الفوتر',SECTION:'قسم',IMG:'صورة',IFRAME:'الخريطة'}[node.tagName];
    return new Option(label || (node.classList.contains('campaign') ? 'صورة الغلاف' : node.textContent.trim().slice(0, 60) || 'عنصر'), index);
  }));
  if (selected) $('element').value = items.indexOf(selected);
  loadElement();
}
const selectedNode = () => nodes()[$('element').selectedIndex];
let inspectorNode;
const inspectorChanges = new Set();
for (const id of ['content','element-link','ink','fill','font','padding']) {
  $(id).addEventListener('input', () => {
    inspectorChanges.add(id);
    status('في تعديلات بانتظار الحفظ أو النشر.');
  });
}
function loadElement() {
  inspectorChanges.clear();
  const node = selectedNode();
  inspectorNode = node;
  highlight();
  $('apply').disabled = !node;
  $('section-tools').hidden = isLayout() || !node;
  if (!node) return;
  const isSection = node.matches('header,footer,' + sectionSelector + ',hr,[data-builder-widget=space]');
  const isCover = node.classList.contains('campaign');
  $('content').disabled = isSection || isCover || node.matches('a:has(*), p:has(*)');
  $('content').value = isSection || isCover ? '' : node.matches('img,iframe') ? node.getAttribute('src') : node.textContent.trim();
  $('element-link-field').hidden = !node.matches('a');
  $('element-link').value = node.getAttribute('href') || '';
  $('page-image').disabled = !isCover && !node.matches('img');
  const style = frame.contentWindow.getComputedStyle(node);
  const hex = value => '#' + (value.match(/\d+/g) || []).slice(0,3).map(n => Number(n).toString(16).padStart(2,'0')).join('');
  $('ink').value = hex(style.color);
  $('fill').value = hex(style.backgroundColor);
  $('font').value = parseFloat(node.style.fontSize) || '';
  $('padding').value = parseFloat(node.style.padding) || '';
  $('page-image').value = '';
  delete $('ink').dataset.changed;
  delete $('fill').dataset.changed;
}
for (const id of ['ink','fill']) $(id).oninput = () => { $(id).dataset.changed = '1'; };
function savePage() {
  clearOutlines();
  const doc = frame.contentDocument;
  const copy = doc.documentElement.cloneNode(true);
  delete copy.dataset.editorRequest;
  copy.querySelectorAll('[data-editor-only]').forEach(node => node.remove());
  if (!isLayout() && originalLayout) {
    for (const part of ['header','footer']) {
      const original = originalLayout.querySelector(layoutSelector(part));
      if (original) copy.querySelector(layoutSelector(part))?.replaceWith(original.cloneNode(true));
    }
  }
  const target = isLayout() ? copy.querySelector(layoutSelector(activePage.slice(7))) : copy;
  pages[activePage] = '<!doctype html>\n' + target.outerHTML;
  outline(highlighted, '#a02562');
  status('تعديلات بانتظار الحفظ.');
}
async function openPage() {
  const page = $('page').value;
  const request = ++openRequest;
  activePage = page;
  loadedPage = null;
  originalLayout = null;
  $('widget-panel').hidden = true;
  $('apply').disabled = true;
  try {
    let html;
    let original;
    if (page.startsWith('layout-') || Object.keys(pages).some(key => key.startsWith('layout-'))) {
      const doc = parsePage(await sourceFor(page.startsWith('layout-') ? 'index' : page));
      original = doc.cloneNode(true);
      for (const part of ['header','footer']) {
        const fragment = pages['layout-' + part];
        if (!fragment) continue;
        const template = doc.createElement('template');
        template.innerHTML = fragment.slice('<!doctype html>'.length);
        doc.querySelector(layoutSelector(part))?.replaceWith(template.content);
      }
      if (page.startsWith('layout-')) {
        doc.body.replaceChildren(doc.querySelector(layoutSelector(page.slice(7))));
      }
      html = '<!doctype html>\n' + doc.documentElement.outerHTML;
    } else html = await sourceFor(page);
    if (request === openRequest) {
      originalLayout = original;
      const doc = parsePage(html);
      doc.documentElement.dataset.editorRequest = String(request);
      frame.srcdoc = '<!doctype html>\n' + doc.documentElement.outerHTML;
    }
  } catch { if (request === openRequest) status('تعذّر تحميل الصفحة للمعاينة.'); }
}
function addHandles() {
  const doc = frame.contentDocument;
  doc.querySelectorAll('[data-editor-handle]').forEach(node => node.remove());
  for (const section of doc.querySelectorAll(sectionSelector)) {
    const handle = doc.createElement('button');
    handle.type = 'button';
    handle.textContent = 'تعديل القسم';
    handle.dataset.editorOnly = '';
    handle.dataset.editorHandle = '';
    Object.assign(handle.style, {display:'block', margin:'0', padding:'3px 8px', border:'0', font:'12px system-ui', color:'white', background:'#96265c', position:'absolute', zIndex:'3'});
    handle.onclick = event => {
      event.stopPropagation();
      listElements(section);
      if (matchMedia('(max-width:700px)').matches) mobilePane('tools');
    };
    section.prepend(handle);
  }
}
frame.onload = () => {
  const doc = frame.contentDocument;
  if (!activePage || doc?.documentElement.dataset.editorRequest !== String(openRequest)) return;
  loadedPage = activePage;
  clearOutlines();
  highlighted = hoverNode = null;
  $('widget-panel').hidden = isLayout();
  if (!isLayout()) addHandles();
  listElements();
  doc.addEventListener('click', event => {
    if (event.target.closest('a,button,summary')) event.preventDefault();
    const node = nodes().filter(item => item.contains(event.target)).reduce((closest, item) =>
      !closest || closest.contains(item) ? item : closest, null);
    if (node) {
      listElements(node);
      if (matchMedia('(max-width:700px)').matches) mobilePane('tools');
    }
  });
  doc.addEventListener('submit', event => event.preventDefault());
  doc.addEventListener('dragover', event => {
    if (!isLayout() && event.target.closest('main')) event.preventDefault();
  });
  doc.addEventListener('drop', event => {
    if (isLayout() || !event.target.closest('main')) return;
    event.preventDefault();
    const type = event.dataTransfer.getData('text/plain').split(':');
    if (type[0] === 'sunnah-widget' && ['section','h2','p','img','a','hr','space'].includes(type[1])) {
      insertWidget(type[1], event.target.closest('[data-builder-widget], ' + sectionSelector));
    }
  });
};
function insertWidget(type, target = selectedNode()) {
  if (!applyInspector(false)) return;
  const doc = frame.contentDocument;
  const main = doc.querySelector('main');
  if (!main || isLayout() || loadedPage !== activePage) return;
  let section = target?.closest(sectionSelector);
  if (!section || type === 'section') {
    const next = doc.createElement('section');
    next.dataset.builderWidget = 'section';
    next.style.cssText = 'padding:32px max(5vw, 16px);min-height:70px';
    if (section) section.after(next);
    else main.append(next);
    section = next;
  }
  let node = section;
  if (type !== 'section') {
    node = doc.createElement(type === 'space' ? 'div' : type);
    node.dataset.builderWidget = type;
    const content = {h2:'عنوان جديد',p:'اكتبي النص هنا',a:'تسوّقي الآن'};
    if (content[type]) node.textContent = content[type];
    if (type === 'a') { node.className = 'button'; node.href = '/shop'; }
    if (type === 'img') { node.src = '/assets/logo.jpg'; node.alt = ''; node.style.cssText = 'max-width:100%;height:auto'; }
    if (type === 'space') node.style.padding = '24px';
    if (target?.matches('[data-builder-widget]:not(section)') && target.parentElement === section) target.after(node);
    else section.append(node);
  }
  addHandles();
  listElements(node);
  savePage();
}
for (const button of document.querySelectorAll('[data-widget]')) {
  button.onclick = () => insertWidget(button.dataset.widget);
  button.draggable = true;
  button.ondragstart = event => event.dataTransfer.setData('text/plain', 'sunnah-widget:' + button.dataset.widget);
}
for (const id of ['duplicate-node','remove-node']) $(id).onclick = () => {
  if (!applyInspector(false)) return;
  const node = selectedNode();
  if (!node || isLayout() || !node.closest('main')) return;
  clearOutlines();
  if (id === 'remove-node') {
    if (!confirm('حذف هذا العنصر من الصفحة؟')) { highlight(); return; }
    node.remove();
    listElements();
  } else {
    const copy = node.cloneNode(true);
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach(child => child.removeAttribute('id'));
    node.after(copy);
    addHandles();
    listElements(copy);
  }
  savePage();
};
$('element').onchange = () => {
  const next = selectedNode();
  if (applyInspector(false)) listElements(next);
  else $('element').selectedIndex = nodes().indexOf(inspectorNode);
};
$('page').onchange = openPage;
function applyInspector(refresh = true) {
  if (!inspectorChanges.size) return true;
  const node = inspectorNode;
  if (!node || loadedPage !== activePage) return false;
  let href;
  if (inspectorChanges.has('element-link')) {
    href = $('element-link').value.trim();
    try {
      if (!href || !['https:', 'http:', 'tel:', 'mailto:'].includes(new URL(href, location.origin).protocol)) throw Error();
    } catch { status('أدخلي رابطًا صالحًا.'); return false; }
  }
  for (const id of ['font','padding']) {
    if (inspectorChanges.has(id) && !$(id).reportValidity()) return false;
  }
  if (inspectorChanges.has('content') && !$('content').disabled) {
    const value = $('content').value;
    if (node.matches('img,iframe')) {
      if (node.matches('iframe') && !/^https:\/\/(?:maps\.google\.com|www\.google\.com)\//.test(value)) {
        status('أدخلي رابط خريطة Google صالحًا.');
        return false;
      }
      if (node.matches('img') && !/^(https:\/\/|\/?assets\/|data:image\/jpeg;base64,)/.test(value)) {
        status('أدخلي رابط صورة صالحًا.');
        return false;
      }
      node.setAttribute('src', value);
    } else node.textContent = value;
  }
  if (href !== undefined) node.setAttribute('href', href);
  clearOutlines();
  if ($('ink').dataset.changed) node.style.color = $('ink').value;
  if ($('fill').dataset.changed) node.style.backgroundColor = $('fill').value;
  if (inspectorChanges.has('font')) node.style.fontSize = $('font').value ? $('font').value + 'px' : '';
  if (inspectorChanges.has('padding')) node.style.padding = $('padding').value ? $('padding').value + 'px' : '';
  inspectorChanges.clear();
  savePage();
  if (refresh) listElements(node);
  return true;
}
$('apply').onclick = () => applyInspector();
$('page-image').onchange = event => {
  if (!applyInspector(false)) return;
  const node = selectedNode();
  const page = activePage;
  upload(event.target.files[0], data => {
    if (!node?.isConnected || page !== activePage) return;
    clearOutlines();
    if (node.matches('img')) node.setAttribute('src', data);
    else node.style.backgroundImage = 'url("' + data + '")';
    savePage();
    loadElement();
  });
};
for (const direction of ['up','down']) $(direction).onclick = () => {
  if (!applyInspector(false)) return;
  const section = selectedNode()?.closest(sectionSelector);
  const sibling = direction === 'up' ? section?.previousElementSibling : section?.nextElementSibling;
  if (!sibling) return;
  if (direction === 'up') sibling.before(section);
  else sibling.after(section);
  listElements(section);
  savePage();
};

function addVariant(variant = [['','#242323'],null,'']) {
  const row = document.createElement('div');
  row.className = 'variant';
  row.innerHTML = '<div class="row"><label>اسم اللون<input class="color-name" required></label><label>درجة اللون<input class="color-value" type="color"></label><label>القياسات (مثال: 38، 40، 42)<input class="size-values"></label></div><label>صورة هذا اللون<input class="color-file" type="file" accept="image/*"></label><img alt=""><button type="button">إزالة اللون</button>';
  const field = key => row.querySelector('.'+key);
  field('color-name').value = variant[0][0];
  field('color-value').value = variant[0][1];
  field('size-values').value = (variant[1] || []).map(v => v === 'One Size' ? 'قياس موحّد' : v).join('، ');
  const thumb = row.querySelector('img');
  if (variant[2]) thumb.setAttribute('src', variant[2]);
  field('color-file').onchange = event => upload(event.target.files[0], data => thumb.src = data);
  row.querySelector('button').onclick = () => row.remove();
  $('variants').append(row);
}
function loadProduct(sku) {
  currentSku = sku;
  const item = products.find(p => p.sku === sku);
  for (const id of ['sku','name','nameEn','description','descriptionEn','price','quantity']) $(id).value = item?.[id] ?? '';
  $('sku').readOnly = Boolean(item);
  refreshCollectionOptions();
  $('category').value = item?.category ?? 0;
  renderProductCollections(item);
  $('temporary').checked = Boolean(item?.temporary);
  image = item?.image || '';
  $('thumb').hidden = !image;
  if (image) $('thumb').src = image;
  $('image').value = '';
  $('variants').replaceChildren();
  (item?.variants || [[['','#242323'],null,'']]).forEach(addVariant);
  $('delete').disabled = !item;
}

function listProducts() {
  if (!products) return;
  const query = $('product-search').value.trim().toLowerCase();
  const visible = products.filter(item => (item.name + ' ' + item.sku).toLowerCase().includes(query));
  $('product-count').textContent = visible.length + ' من ' + products.length;
  $('product-rows').replaceChildren(...visible.map(item => {
    const row = document.createElement('tr');
    const photo = document.createElement('img');
    photo.className = 'table-photo';
    photo.src = item.image;
    photo.alt = '';
    photo.loading = 'lazy';
    row.insertCell().append(photo);
    for (const value of [item.name,item.sku,collectionDefs.find(g=>g.id===item.category)?.name || 'غير مصنّف','$'+item.price,item.quantity ?? '—']) row.insertCell().textContent = value;
    const edit = document.createElement('button');
    edit.textContent = 'تعديل';
    edit.setAttribute('aria-label','تعديل '+item.name);
    edit.onclick = () => openProduct(item.sku);
    row.insertCell().append(edit);
    labelCells(row, ['','','الرمز','الفئة','السعر','الكمية','']);
    return row;
  }));
}
function openProduct(sku) {
  if (!products) return;
  loadProduct(sku);
  $('product-title').textContent = sku ? 'تعديل المنتج' : 'إضافة منتج';
  showView('product-editor');
}
$('product-search').oninput = listProducts;
$('new').onclick = () => openProduct('');

$('add-color').onclick = () => addVariant();
$('image').onchange = event => upload(event.target.files[0], data => {
  image = data;
  $('thumb').src = data;
  $('thumb').hidden = false;
});
function applyProduct() {
  if (!validateProduct()) return false;
  const sku = $('sku').value.trim().toUpperCase();
  if (sku !== currentSku && products.some(p => p.sku === sku)) return status('رمز القطعة مستخدم.');
  if (!image || !$('variants').children.length) return status('أضيفي صورة ولونًا واحدًا على الأقل.');
  const variants = [...$('variants').children].map(row => {
    const val = key => row.querySelector('.'+key).value.trim();
    const sizes = val('size-values').split(/[,،]/).map(v => v.trim()).filter(Boolean).map(v => v === 'قياس موحّد' ? 'One Size' : v);
    return [[val('color-name'),val('color-value')],sizes.length ? sizes : null,row.querySelector('img').getAttribute('src') || ''];
  });
  if (variants.some(([,sizes]) => sizes?.some(size => size !== 'One Size' && !/^[0-9٠-٩۰-۹]+$/.test(size)))) return status('اكتبي القياسات بالأرقام أو «قياس موحّد».');
  const product = {sku,collectionIds:Array.from($('product-collections').querySelectorAll('input:checked')).map(i=>Number(i.value)),nameEn:$('nameEn').value.trim(),descriptionEn:$('descriptionEn').value.trim(),name:$('name').value.trim(),category:Number($('category').value),description:$('description').value.trim(),price:Number($('price').value),quantity:$('quantity').value === '' ? null : Number($('quantity').value),temporary:$('temporary').checked,image,variants};
  if (!product.name || variants.some(([color]) => !color[0])) return status('أدخلي اسم القطعة وأسماء الألوان.');
  const index = products.findIndex(p => p.sku === currentSku);
  if (index < 0) products.push(product);
  else products[index] = product;
  status('تعديلات بانتظار الحفظ.');
  listProducts();
  loadProduct(sku);
  return true;
}
$('product-form').noValidate = true;
$('product-form').onsubmit = event => {
  event.preventDefault();
  commit('publish');
};
$('delete').onclick = () => {
  if (!currentSku || !confirm('حذف القطعة من المسودة؟')) return;
  products = products.filter(p => p.sku !== currentSku);
  showView('products');
  status('تعديلات بانتظار الحفظ.');
  listProducts();
};

let menuHeader;
let accountList;
let editingAccount;
function editAccount(account) {
  editingAccount = account;
  $('account-name').value = account?.username || '';
  $('account-name').readOnly = Boolean(account);
  $('account-role').value = account?.role || 'products';
  $('account-role').disabled = account?.username === 'admin' || account?.username === accountList.current;
  $('account-password').value = '';
  $('account-password').required = !account;
  $('password-hint').textContent = account ? 'اتركي كلمة المرور فارغة لتبقى كما هي.' : 'اختاري كلمة مرور من 8 أحرف على الأقل.';
  $('user-form').hidden = false;
  $(account ? 'account-password' : 'account-name').focus();
}
$('new-user').onclick = () => { if (accountList) editAccount(null); };
$('cancel-user').onclick = () => { $('user-form').hidden = true; $('account-password').value = ''; };
async function refreshUsers() {
  try {
    const response = await fetch('/api/admin/users');
    if (!response.ok) throw Error();
    accountList = await response.json();
    $('user-rows').replaceChildren(...accountList.users.map(account => {
      const row = document.createElement('tr');
      row.insertCell().textContent = account.username;
      row.insertCell().textContent = account.role === 'admin' ? 'إدارة كاملة' : 'إدارة المنتجات فقط';
      const cell = row.insertCell();
      const edit = document.createElement('button');
      edit.textContent = 'تعديل';
      edit.onclick = () => editAccount(account);
      cell.append(edit);
      if (account.username !== 'admin' && account.username !== accountList.current) {
        const remove = document.createElement('button');
        remove.textContent = 'حذف';
        remove.className = 'danger';
        remove.onclick = async () => {
          if (confirm('حذف حساب ' + account.username + '؟')) await changeAccount({action:'delete', username:account.username});
        };
        cell.append(remove);
      }
      labelCells(row, ['','الصلاحية','']);
      return row;
    }));
  } catch { status('تعذّر تحميل المستخدمين.'); }
}
async function changeAccount(input) {
  try {
    const response = await fetch('/api/admin/users', {
      method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)
    });
    if (response.status === 409) return status('اسم المستخدم مستخدم أو تغيّرت القائمة. حدّثيها وحاولي مجدّدًا.');
    if (!response.ok) return status('تعذّر تعديل الحساب. تحقّقي من البيانات والصلاحية.');
    $('user-form').reset();
    $('user-form').hidden = true;
    if (input.username === accountList.current && input.password) {
      location.assign('/admin-login');
      return;
    }
    status(input.action === 'delete' ? 'حُذف الحساب.' : 'حُفظ الحساب.');
    await refreshUsers();
  } catch { status('تعذّر حفظ الحساب.'); }
}
$('user-form').onsubmit = async event => {
  event.preventDefault();
  $('save-user').disabled = true;
  try {
    await changeAccount({action:editingAccount ? 'update' : 'create',username:$('account-name').value,
      role:$('account-role').value,password:$('account-password').value});
  } finally { $('save-user').disabled = false; }
};
function appendMenuRow(text = '', href = '') {
  const row = document.createElement('div');
  row.className = 'menu-row';
  row.innerHTML = '<label>اسم الرابط<input required maxlength="100"></label><label>وجهة الرابط<input dir="ltr" required></label><button aria-label="رفع الرابط">↑</button><button aria-label="خفض الرابط">↓</button><button class="danger">حذف</button>';
  const [name, url] = row.querySelectorAll('input');
  name.value = text;
  url.value = href;
  const [up,down,remove] = row.querySelectorAll('button');
  up.onclick = () => row.previousElementSibling?.before(row);
  down.onclick = () => row.nextElementSibling?.after(row);
  remove.onclick = () => row.remove();
  $('menu-rows').append(row);
}
$('add-menu-link').onclick = () => appendMenuRow();
$('edit-menu').onclick = async () => {
  if (!pages) return;
  try {
    const html = pages['layout-header'] || await sourceFor('index');
    menuHeader = parsePage(html).querySelector(layoutSelector('header'));
    menuHeader.querySelectorAll('[aria-current]').forEach(node => node.removeAttribute('aria-current'));
    $('menu-rows').replaceChildren();
    for (const a of menuHeader.querySelectorAll('#page-nav a')) appendMenuRow(a.textContent, a.getAttribute('href'));
    showView('menu-editor');
  } catch { status('تعذّر تحميل القائمة.'); }
};
function saveMenu() {
  const rows = [...$('menu-rows').children];
  const links = [];
  for (const row of rows) {
    const [name,url] = [...row.querySelectorAll('input')].map(input => input.value.trim());
    try {
      if (!name || !url || !['http:','https:','mailto:','tel:'].includes(new URL(url, location.origin).protocol)) throw Error();
    } catch { status('أدخلي اسمًا ووجهة صالحة لكل رابط.'); return false; }
    const link = menuHeader.ownerDocument.createElement('a');
    link.textContent = name;
    link.setAttribute('href', url);
    links.push(link);
  }
  menuHeader.querySelector('#page-nav').replaceChildren(...links);
  pages['layout-header'] = '<!doctype html>\n' + menuHeader.outerHTML;
  return true;
}

let ordersCursor;
let ordersLoading = false;
const orderMoney = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents / 100);
function orderCard(order) {
  const card = document.createElement('details');
  card.className = 'panel';
  const summary = document.createElement('summary');
  const date = new Intl.DateTimeFormat('ar-LB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Beirut'}).format(new Date(order.createdAt));
  summary.textContent = [order.delivery.customer,date,orderMoney(order.cents)].join(' · ');
  card.append(summary);
  const field = (label,value) => {
    const p = document.createElement('p');
    const bdi = document.createElement('bdi');
    bdi.textContent = value;
    p.append(label + ' ',bdi);
    card.append(p);
  };
  field('رقم الطلب',order.id);
  field('الاسم',order.delivery.customer);
  field('الهاتف',order.delivery.phone);
  field('المنطقة',order.delivery.area);
  field('العنوان',order.delivery.address);
  if (order.delivery.notes) field('الملاحظات',order.delivery.notes);
  const items = document.createElement('ul');
  for (const item of order.items) {
    const li = document.createElement('li');
    li.textContent = `${item.name} (${item.sku}) · اللون ${item.color} · القياس ${item.size} · الكمية ${item.quantity} · ${orderMoney(item.unitCents * item.quantity)}`;
    items.append(li);
  }
  card.append(items);
  field('المجموع',orderMoney(order.cents));
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'danger';
  remove.textContent = 'حذف الطلب';
  remove.onclick = async () => {
    if (!confirm('حذف الطلب رقم ' + order.id + ' نهائيًا؟')) return;
    remove.disabled = true;
    try {
      const params = new URLSearchParams({id:order.id,createdAt:order.createdAt});
      const response = await fetch('/api/admin/orders?' + params, {method:'DELETE'});
      if (!response.ok) throw Error();
      card.remove();
      if (!$('order-list').children.length && !ordersCursor) $('order-list').textContent = 'ما في طلبات بعد.';
      status('انحذف الطلب.');
    } catch {
      status('تعذّر حذف الطلب. جرّبي مجدّدًا.');
      remove.disabled = false;
    }
  };
  card.append(remove);
  return card;
}
async function loadOrders(more = false) {
  if (ordersLoading) return;
  ordersLoading = true;
  $('refresh-orders').disabled = $('more-orders').disabled = true;
  try {
    const response = await fetch('/api/admin/orders' + (more ? '?cursor=' + encodeURIComponent(ordersCursor) : ''));
    if (!response.ok) throw Error();
    const {orders,cursor} = await response.json();
    const list = $('order-list');
    if (!more) list.replaceChildren();
    if (!orders.length && !more) list.textContent = 'ما في طلبات بعد.';
    list.append(...orders.map(orderCard));
    ordersCursor = cursor;
    $('more-orders').hidden = !cursor;
  } catch { status('تعذّر تحميل الطلبات.'); }
  finally {
    ordersLoading = false;
    $('refresh-orders').disabled = $('more-orders').disabled = false;
  }
}
$('refresh-orders').onclick = () => loadOrders();
$('more-orders').onclick = () => loadOrders(true);

async function loadState() {
  const response = await fetch('/api/admin/state');
  if (!response.ok) throw Error();
  const state = await response.json();
  revision = state.revision;
  productsOnly = state.role === 'products';
  if (productsOnly) {
    for (const button of document.querySelectorAll('.side [data-tab]:not([data-tab=products]):not([data-tab=collections])')) button.hidden = true;
    showView('products');
  } else {
    userTab.hidden = false;
    ordersTab.hidden = false;
    showView('pages');
  }
  collectionDefs = state.draft.collections ?? collectionDefs;
  refreshCollectionOptions();
  pages = state.draft.pages;
  products = state.draft.products ?? window.storeCatalog;
  publishedPages = state.publishedPages || [];
  if (!productsOnly) listPages();
  listProducts();
  $('new-page').disabled = false;
  $('export-products').disabled = $('import-products').disabled = false;
  $('save').disabled = $('publish').disabled = false;
}
async function commit(action) {
  if (view === 'page-editor' && !applyInspector()) return;
  if (view === 'menu-editor' && !saveMenu()) return;
  if (view === 'product-editor' && !applyProduct()) return;
  $('save').disabled = $('publish').disabled = true;
  status(action === 'publish' ? 'جارٍ نشر المنتجات…' : 'جارٍ حفظ المسودّة…');
  try {
    const response = await fetch('/api/admin/state', {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action, revision, scope:view === 'collections' || view.startsWith('product') ? 'catalog' : undefined, content: {pages, products,collections:collectionDefs}})
    });
    if (response.status === 409) {
      status('تعدّلت المسودة من جلسة أخرى. حدّثي الصفحة قبل الحفظ.');
      return;
    }
    if (response.status === 413) {
      status('تجاوزت التعديلات حدّ الحفظ البالغ 32 MB. احفظي الصور على دفعات أصغر.');
      return;
    }
    if (response.status === 400) {
      status('تعذّر الحفظ. تأكّدي من رمز القطعة بالأحرف الإنجليزية والأرقام، والسعر والكمية والألوان.');
      return;
    }
    if (!response.ok) throw Error();
    revision = (await response.json()).revision;
    if (action === 'publish' && !productsOnly) { publishedPages = Object.keys(pages); listPages(); }
    status(action === 'publish' ? 'نُشرت التعديلات على المتجر.' : 'حُفظت المسودة.');
  } catch { status('تعذّر حفظ التعديلات. تحقّقي من تسجيل الدخول وحاولي مجددًا.'); }
  finally { $('save').disabled = $('publish').disabled = false; }
}
$('save').onclick = () => commit('save');
$('publish').onclick = () => commit('publish');
let excelModule;
function loadExcelModule() {
  if (!excelModule) excelModule = new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = '/assets/product-excel.js?v=collections-1';
    script.onload = () => resolve(window.productExcel);
    script.onerror = () => { excelModule = null; script.remove(); reject(Error('تعذّر تحميل أدوات Excel.')); };
    document.head.append(script);
  });
  return excelModule;
}
$('export-products').onclick = async () => {
  $('export-products').disabled = true;
  try {
    const excel = await loadExcelModule();
    const buffer = await excel.exportProducts(products,collectionDefs);
    const url = URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sunnah-style-products.xlsx';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
    status('تمّ تصدير المنتجات إلى Excel.');
  } catch (error) { status(error.message || 'تعذّر التصدير.'); }
  finally { $('export-products').disabled = false; }
};
$('import-products').onclick = () => $('excel-file').click();
$('excel-file').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  $('import-products').disabled = true;
  try {
    if (!/\.xlsx$/i.test(file.name) || file.size > 16000000) throw Error('اختاري ملف xlsx بحجم أقل من 16 MB.');
    const excel = await loadExcelModule();
    const result = await excel.importProducts(await file.arrayBuffer(),products,collectionDefs);
    if (!confirm('استيراد ' + result.count + ' منتج للمراجعة قبل الحفظ والنشر؟')) return;
    products = result.products;
    listProducts();
    status('تمّ استيراد ' + result.count + ' منتج. احفظي المسودّة أو انشري التعديلات على المتجر.');
  } catch (error) { status(error.message || 'تعذّر الاستيراد.'); }
  finally { $('import-products').disabled = false; event.target.value = ''; }
};

function refreshCollectionOptions(){
  const old=$('category').value;
  $('category').replaceChildren(new Option('غير مصنّف','0'),...collectionDefs.map(g=>new Option(g.name,String(g.id))));
  if(Array.from($('category').options).some(o=>o.value===old))$('category').value=old;
}
function renderProductCollections(product){
  $('product-collections').replaceChildren(...collectionDefs.map(g=>{
    const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=g.id;input.checked=product?.collectionIds?.includes(g.id)||false;label.append(input,document.createTextNode(g.name));return label;
  }));
}
let editingCollection=null;
let collectionSelected=new Set();
function listCollections(){
  if(!products)return;
  $('collection-list').replaceChildren(...collectionDefs.map(g=>{
    const panel=document.createElement('div');panel.className='panel collection-summary';
    const text=document.createElement('div'),name=document.createElement('strong'),detail=document.createElement('small');name.textContent=g.name;detail.textContent=(g.type==='collection'?'مجموعة':'فئة')+' · '+products.filter(p=>p.category===g.id||p.collectionIds?.includes(g.id)).length+' قطعة';text.append(name,detail);
    const button=document.createElement('button');button.textContent='تعديل '+g.name;button.onclick=()=>editCollection(g.id);panel.append(text,button);return panel;
  }));
}
function editCollection(id){
 const g=collectionDefs.find(g=>g.id===id);editingCollection=g?.id??null;
 $('collection-name').value=g?.name||'';$('collection-name-en').value=g?.nameEn||'';$('collection-type').value=g?.type||'collection';$('collection-search').value='';
 collectionSelected=new Set(g?products.filter(p=>p.category===id||p.collectionIds?.includes(id)).map(p=>p.sku):[]);
 $('collection-form-title').textContent=g?'تعديل '+g.name:'فئة أو مجموعة جديدة';$('collection-form').hidden=false;renderCollectionItems();$('collection-name').focus();$('collection-form').scrollIntoView({block:'start',behavior:'smooth'});
}
function renderCollectionItems(){
 const query=$('collection-search').value.trim().toLowerCase();
 const visible=products.filter(p=>[p.name,p.sku].some(v=>v.toLowerCase().includes(query)));
 $('collection-items').replaceChildren(...visible.map(p=>{
  const label=document.createElement('label');label.className='collection-choice';label.dataset.sku=p.sku;
  const input=document.createElement('input');input.type='checkbox';input.checked=collectionSelected.has(p.sku);input.onchange=()=>{input.checked?collectionSelected.add(p.sku):collectionSelected.delete(p.sku);updateCollectionCount();};
  const img=document.createElement('img');img.src=p.image;img.alt='';img.loading='lazy';const text=document.createElement('span');text.textContent=p.name+' · '+p.sku;label.append(input,img,text);return label;
 }));updateCollectionCount();
}
function updateCollectionCount(){$('collection-selected-count').textContent=collectionSelected.size+' قطعة محدّدة';}
$('new-collection').onclick=()=>editCollection(null);
$('collection-cancel').onclick=()=>{$('collection-form').hidden=true;};
$('collection-search').oninput=renderCollectionItems;
for(const [id,selected] of [['collection-select-all',true],['collection-clear',false]])$(id).onclick=()=>{for(const label of $('collection-items').children){selected?collectionSelected.add(label.dataset.sku):collectionSelected.delete(label.dataset.sku);}renderCollectionItems();};
$('collection-form').onsubmit=async event=>{
 event.preventDefault();if(!$('collection-form').reportValidity())return;
 const id=editingCollection??Math.max(0,...collectionDefs.map(g=>g.id))+1;
 const group={id,name:$('collection-name').value.trim(),nameEn:$('collection-name-en').value.trim(),type:$('collection-type').value};if(!group.name)return;
 if(editingCollection===null)collectionDefs.push(group);else collectionDefs=collectionDefs.map(g=>g.id===id?group:g);
 products=products.map(p=>{const selected=collectionSelected.has(p.sku);const ids=new Set(p.collectionIds||[]);selected?ids.add(id):ids.delete(id);return {...p,category:selected&&group.type==='category'?id:!selected&&p.category===id?0:p.category,collectionIds:[...ids]};});
 editingCollection=id;refreshCollectionOptions();listCollections();listProducts();
 const before=revision;$('collection-submit').disabled=true;
 try{await commit('publish');if(revision!==before)$('collection-form').hidden=true;}finally{$('collection-submit').disabled=false;}
};

loadState().catch(() => status('تعذّر تحميل المسودة. أعيدي فتح اللوحة.'));

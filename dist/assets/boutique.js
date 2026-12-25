(() => {
  'use strict';
  const root = document.getElementById('boutique');
  const store = window.sunnahStore;
  if (!root || !store) return;
  const $ = id => root.querySelector('#' + id);
  const en = () => document.documentElement.lang === 'en';
  const t = (ar, english) => en() ? english : ar;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const amount = value => en() ? '$' + Number(value).toLocaleString('en-US') : Number(value).toLocaleString('en-US') + ' دولار';
  let collection = store.getCollections().some(g=>g.id===1) ? 1 : 0, index = 0, color = 0, size = '', busy = false;
  let selectedSku = '', pointerX = null, suppressClickUntil = 0;
  let sliding = false, slideEpoch = 0, slideAnimations = [];
  const products = () => store.getProducts().filter(p => store.belongsToCollection(p, collection));
  const product = () => products()[index];
  const genericSize = 'يُحدّد عبر واتساب';
  const sizeText = value => value === 'One Size' ? t('قياس موحّد', 'One size') : store.localize(String(value));
  const hanger = '<svg class="bq-hanger" viewBox="0 0 160 45" fill="none" stroke-width="1.4" aria-hidden="true"><path d="M77 12c-8-7 4-16 9-9 4 6-6 8-6 14v4L17 40h126L80 21"/></svg>';

  function resetSelection() {
    const p = product();
    selectedSku = p?.sku || '';
    color = 0;
    size = String(p?.variants[0]?.[1]?.[0] ?? genericSize);
  }
  function imageFor(p, variant = 0) { return p.variants[variant]?.[2] || p.image; }
  function renderRoom(direction = 0) {
    const epoch = ++slideEpoch;
    for (const animation of slideAnimations) animation.cancel();
    slideAnimations = [];
    for (const ghost of $('bq-rack').querySelectorAll('.bq-leaving')) ghost.remove();
    sliding = false;
    const items = products();
    $('bq-prev').disabled = $('bq-next').disabled = items.length < 2;
    $('bq-position').textContent = items.length ? String(index + 1).padStart(2, '0') + t(' من ', ' / ') + String(items.length).padStart(2, '0') : '—';
    $('bq-room').setAttribute('aria-busy', 'false');
    if (!items.length) {
      $('bq-rack').innerHTML = '<p class="bq-empty">' + t('لا توجد قطع في هذه المجموعة بعد. اختاري مجموعة أخرى.', 'No styles in this collection yet. Explore another collection.') + '</p>';
      return;
    }
    const rack = $('bq-rack');
    const old = new Map(Array.from(rack.querySelectorAll('.bq-hanging')).map(node => [node.dataset.sku, {node, rect:node.getBoundingClientRect(), opacity:getComputedStyle(node).opacity}]));
    const shown = new Set(), next = [];
    const slots = items.length === 1 ? [0] : items.length === 2 ? (en() ? [0,1] : [1,0]) : (en() ? [-1,0,1] : [1,0,-1]);
    for (const offset of slots) {
      const n = (index + offset + items.length) % items.length;
      if (shown.has(n)) continue;
      shown.add(n);
      const p = items[n], active = n === index;
      let node = old.get(p.sku)?.node;
      if (!node) {
        node = document.createElement('button');node.type = 'button';
        node.innerHTML = `${hanger}<span class="bq-garment-frame"><img src="${escape(imageFor(p, active ? color : 0))}" alt="${escape(p.name)}" width="280" height="360" decoding="async"><span class="bq-price-tag">${amount(p.price)}</span></span><span class="bq-garment-name"></span>`;
      }
      node.className = 'bq-hanging' + (active ? ' is-active' : '');
      node.dataset.piece = n;node.dataset.sku = p.sku;
      node.setAttribute('aria-pressed', String(active));node.setAttribute('aria-label', t('اختاري ', 'Select ') + p.name);
      node.querySelector('.bq-garment-name').textContent = p.name;
      node.querySelector('.bq-price-tag').textContent = amount(p.price);
      node.querySelector('img').alt = p.name;
      if (active) node.querySelector('img').src = imageFor(p, color);
      next.push(node);
    }
    rack.replaceChildren(...next);
    if (!direction || !old.size || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    sliding = true;
    $('bq-prev').disabled = $('bq-next').disabled = true;
    const bounds = rack.getBoundingClientRect(), distance = bounds.width * .35;
    const options = {duration:540,easing:'cubic-bezier(.22,.7,.22,1)',fill:'both'};
    for (const node of next) {
      const previous = old.get(node.dataset.sku), now = node.getBoundingClientRect(), style = getComputedStyle(node);
      const target = style.transform === 'none' ? 'translate(0px,0px)' : style.transform;
      const from = previous
        ? {transform:`translate(${previous.rect.x-now.x}px,${previous.rect.y-now.y}px) scale(${previous.rect.width/now.width},${previous.rect.height/now.height}) ${target}`,opacity:previous.opacity}
        : {transform:`translate(${direction*distance}px,0px) ${target}`,opacity:0};
      slideAnimations.push(node.animate([from,{transform:target,opacity:style.opacity}],options));
    }
    const ghosts = [];
    for (const [sku, previous] of old) {
      if (next.some(node => node.dataset.sku === sku)) continue;
      const ghost = previous.node;ghost.classList.add('bq-leaving');ghost.removeAttribute('data-piece');ghost.setAttribute('aria-hidden','true');ghost.tabIndex = -1;
      Object.assign(ghost.style,{position:'absolute',left:previous.rect.x-bounds.x+'px',top:previous.rect.y-bounds.y+'px',width:previous.rect.width+'px',height:previous.rect.height+'px',transform:'none',pointerEvents:'none'});
      rack.append(ghost);ghosts.push(ghost);
      slideAnimations.push(ghost.animate([{transform:'translate(0px,0px)',opacity:previous.opacity},{transform:`translate(${-direction*distance}px,0px) scale(.9)`,opacity:0}],options));
    }
    const animations = [...slideAnimations];
    Promise.all(animations.map(animation => animation.finished.catch(() => {}))).then(() => {
      for (const ghost of ghosts) ghost.remove();
      if (epoch !== slideEpoch) return;
      for (const animation of animations) animation.cancel();
      slideAnimations = [];sliding = false;
      $('bq-prev').disabled = $('bq-next').disabled = products().length < 2;
    });
  }
  function renderSizes() {
    const p = product();
    const sizes = p?.variants[color]?.[1] || [genericSize];
    if (!sizes.map(String).includes(size)) size = String(sizes[0]);
    const panel = $('bq-size-options');
    if (panel) panel.innerHTML = sizes.map(value => `<label class="bq-choice"><input type="radio" name="bq-size" value="${escape(value)}" ${String(value) === size ? 'checked' : ''}><span>${escape(sizeText(value))}</span></label>`).join('');
  }
  function renderPanel() {
    const p = product();
    if (!p) { $('bq-selection').hidden = true; return; }
    $('bq-selection').hidden = false;
    const group = store.getCollections().find(g => g.id === p.category);
    $('bq-selection').innerHTML = `<p class="bq-piece-code"><bdi>${escape(p.sku)}</bdi> · ${escape(group?.label || t('سنّة ستايل', 'Sunnah Style'))}</p><h2>${escape(p.name)}</h2><p class="bq-piece-price"><bdi>${amount(p.price)}</bdi></p><form id="bq-piece-form"><fieldset><legend>${t('اللون', 'Color')}</legend><div class="bq-colors">${p.variants.map(([c], n) => `<label class="bq-choice bq-color" title="${escape(store.localize(c[0]))}"><input type="radio" name="bq-color" aria-label="${escape(store.localize(c[0]))}" value="${n}" ${n === color ? 'checked' : ''}><span><i style="background:${c[1]}"></i></span></label>`).join('')}</div></fieldset><fieldset><legend>${t('القياس', 'Size')}</legend><div id="bq-size-options" class="bq-sizes"></div></fieldset><button class="bq-add" type="submit" ${p.quantity === 0 ? 'disabled' : ''}><span>${p.quantity === 0 ? t('غير متوفّرة حاليًا', 'Currently unavailable') : t('أضيفي إلى شنطتك', 'Add to your bag')}</span><span aria-hidden="true">＋</span></button></form><p class="bq-stock">${t('نؤكّد التوفّر والتوصيل عبر واتساب.', 'Availability and delivery confirmed on WhatsApp.')}</p><a class="bq-detail-link" href="/product.html?sku=${encodeURIComponent(p.sku)}">${t('تفاصيل القطعة وصورها', 'Product details & photos')}</a>`;
    renderSizes();
  }
  function renderTabs() {
    const groups = [{id:0,label:t('كل القطع', 'All styles')}, ...store.getCollections()];
    $('bq-collections').innerHTML = groups.map(g => `<button type="button" data-collection="${g.id}" aria-pressed="${g.id === collection}">${escape(g.label)}</button>`).join('');
    $('bq-collections').setAttribute('aria-label', t('مجموعات البوتيك', 'Boutique collections'));
  }
  function renderText() {
    root.querySelector('.bq-eyebrow').textContent = t('سنة ستايل · بلمسة منى', 'SUNNAH STYLE · BY MONA');
    root.querySelector('.bq-wall-mark > span').textContent = t('س','S');
    root.querySelector('.bq-wall-mark small').textContent = t('سنة ستايل','SUNNAH STYLE');
    $('bq-title').textContent = t('أهلاً بكِ في بوتيك منى', 'Step inside Mona’s boutique');
    $('bq-intro').textContent = t('اختاري قطعتك المفضّلة، ونسّقي إطلالتك على ذوقك.', 'Discover your favourite pieces. Make the look your own.');
    $('bq-prev').textContent = t('السابق', 'Previous');
    $('bq-next').textContent = t('التالي', 'Next');
    $('bq-swipe').textContent = t('مرّري أو اختاري شمّاعة لاكتشاف القطع', 'Swipe or select a hanger to explore');
    $('bq-note').textContent = t('من البوتيك لشنطتك، والطلب عبر واتساب.', 'From our boutique to your bag. Order on WhatsApp.');
    $('bq-bag-label').textContent = t('شنطتك', 'Your bag');
    $('bq-selection').setAttribute('aria-label', t('تفاصيل القطعة المختارة', 'Selected product details'));
    $('bq-room').setAttribute('aria-label', t('استعرضي قطع البوتيك', 'Browse boutique styles'));
    updateBag();
  }
  function updateBag() { $('bq-bag-count').textContent = store.getBagCount(); }
  function render() { renderTabs(); renderRoom(); renderPanel(); renderText(); }
  function choose(n) {
    if (sliding || !products().length) return;
    const count = products().length;
    let delta = n - index;
    if (delta > count / 2) delta -= count;
    if (delta < -count / 2) delta += count;
    index = (n + count) % count;
    resetSelection(); renderRoom(Math.sign(delta)); renderPanel(); $('bq-feedback').textContent = '';
  }

  $('bq-collections').addEventListener('click', event => {
    const button = event.target.closest('[data-collection]');
    if (!button) return;
    collection = Number(button.dataset.collection); index = 0; resetSelection(); render();
  });
  $('bq-rack').addEventListener('click', event => {
    if (Date.now() < suppressClickUntil) return;
    const button = event.target.closest('[data-piece]');
    if (button) choose(Number(button.dataset.piece));
  });
  $('bq-prev').onclick = () => choose(index - 1);
  $('bq-next').onclick = () => choose(index + 1);
  $('bq-room').tabIndex = 0;
  $('bq-room').addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); choose(index + (event.key === 'ArrowRight' ? 1 : -1)); }
  });
  $('bq-room').addEventListener('pointerdown', event => { pointerX = event.clientX; });
  $('bq-room').addEventListener('pointerup', event => {
    if (pointerX !== null && Math.abs(event.clientX - pointerX) > 45) { choose(index + (event.clientX < pointerX ? 1 : -1)); suppressClickUntil = Date.now() + 300; }
    pointerX = null;
  });
  $('bq-room').addEventListener('pointercancel', () => { pointerX = null; });
  $('bq-selection').addEventListener('change', event => {
    if (event.target.name === 'bq-color') {
      color = Number(event.target.value); size = ''; renderSizes();
      const photo = $('bq-rack').querySelector('.is-active img');
      if (photo) photo.src = imageFor(product(), color);
    }
    if (event.target.name === 'bq-size') size = event.target.value;
  });
  async function flyToBag() {
    const source = $('bq-rack').querySelector('.is-active img');
    const target = $('bq-bag');
    if (!source || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = source.getBoundingClientRect(), end = target.getBoundingClientRect();
    const fallback = $('bq-selection').querySelector('.bq-add').getBoundingClientRect();
    const visible = start.top >= 0 && start.bottom <= innerHeight;
    const x = visible ? start.x + start.width / 2 - 45 : fallback.x + fallback.width / 2 - 45;
    const y = visible ? start.y + start.height / 2 - 60 : fallback.y - 50;
    const image = document.createElement('img');image.src = source.src;image.alt = '';image.className = 'bq-flying';
    Object.assign(image.style, {left:x+'px',top:y+'px',width:'90px',height:'120px'});document.body.append(image);
    try {
      await image.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${end.x + end.width / 2 - x - 45}px,${end.y + end.height / 2 - y - 60}px) scale(.18)`,opacity:.2}],{duration:650,easing:'cubic-bezier(.2,.7,.25,1)'}).finished;
    } catch {} finally { image.remove(); }
    target.classList.remove('bq-bounce');void target.offsetWidth;target.classList.add('bq-bounce');
  }
  $('bq-selection').addEventListener('submit', async event => {
    event.preventDefault();if (busy || !product()) return;
    const result = store.addItem(product().sku, color, size);
    if (!result.ok) { $('bq-feedback').textContent = result.error; return; }
    busy = true;const button = $('bq-selection').querySelector('.bq-add');button.disabled = true;
    $('bq-feedback').textContent = t('صارت القطعة بشنطتك. جاهزة تكمّلي إطلالتك؟', 'Added to your bag. Ready to complete your look?');
    try { await flyToBag(); } finally { busy = false;if(button.isConnected)button.disabled = product()?.quantity === 0; }
  });
  $('bq-bag').onclick = () => store.openBag();
  window.addEventListener('sunnah-bag-change', updateBag);
  window.addEventListener('sunnah-language-change', () => {
    const n = products().findIndex(p => p.sku === selectedSku);if (n >= 0) index = n;
    render();$('bq-feedback').textContent = '';
  });
  if ('IntersectionObserver' in window) new IntersectionObserver(entries=>root.classList.toggle('bq-active-view',entries[0].isIntersecting),{threshold:0}).observe(root);
  resetSelection();render();
})();

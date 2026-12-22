// Table QR links use ?table=1 (or another listed table number).
// This page is still a prototype: selections are not sent to the kitchen.
const tableParam = new URLSearchParams(location.search).get('table');
const tableNumber = /^(?:[1-9]|1\d|2[0-2]|10\d|11[0-4]|20\d|210)$/.test(tableParam || '')
  ? Number(tableParam)
  : new URLSearchParams(location.search).get('preview') === 'table-12' ? 12 : null;
const demo = tableNumber !== null;
// Separate kitchen and bar sections; seasonal specials are split by item.
const kitchenSections = [
  'Завтраки', 'Яичные блюда', 'Каши', 'Салаты и боулы', 'Супы', 'Горячее',
  'Паста', 'Фастфуд', 'Закуски', 'Десерты', 'Спешл', 'Полуфабрикаты'
];
const barSections = [
  'Кофе', 'Чай', 'Смузи', 'Милкшейки', 'Лимонады', 'Чайные коктейли',
  'Авторские коктейли', 'Классические коктейли', 'Красное вино', 'Белое вино',
  'Розовое вино', 'Игристое вино', 'Безалкогольное вино', 'Спешл'
];
const seasonalFood = new Set(['654274471653', '765233109533', '840630366563']);
const seasonalDrinks = new Set(['608884940513', '514254327443', '161958372323', '387640435613', '572098178953']);
const guideImageOverrides = {
  '654274471653': '../assets/guide/special-batat-fries.jpg',
  '765233109533': '../assets/guide/special-pumpkin-soup.jpg',
  '840630366563': '../assets/guide/special-plum-pie.jpg',
  '679649125341': '../assets/guide/carbonara.jpg',
  '934988732571': '../assets/guide/pancakes-chocolate.jpg',
  '914903536211': '../assets/guide/olivier.jpg',
  '526855644671': '../assets/guide/roastbeef-coleslaw.jpg',
  '851422093552': '../assets/guide/chicken-mozzarella.jpg',
  '613459945381': '../assets/guide/shakshuka.jpg',
  '858588846142': '../assets/guide/brownie.jpg',
  '372685592221': '../assets/guide/caesar.jpg'
};
const guideImagePositions = {
  '840630366563': 'center 82%',
  '679649125341': 'center 70%',
  '934988732571': 'center 72%',
  '914903536211': 'center 72%',
  '526855644671': 'center 72%',
  '851422093552': 'center 72%',
  '613459945381': 'center 70%',
  '858588846142': 'center 72%',
  '372685592221': 'center 72%'
};
const isKitchenItem = item => !item.hiddenFromMenu && (kitchenSections.includes(item.category)
  && (item.category !== 'Спешл' || seasonalFood.has(item.id)));
const isBarItem = item => !item.hiddenFromMenu && (barSections.includes(item.category)
  && (item.category !== 'Спешл' || seasonalDrinks.has(item.id)));
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const content = $('#content');
const dishes = $('#dishes');
const search = $('input[type=search]');
const choices = new Map();
const dishNotes = new Map();
const guest = { name: '', phone: '', note: '' };
const rub = n => Number(n).toLocaleString('ru-RU') + ' ₽';
const clean = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const simplify = value => value.trim().toLowerCase().replaceAll('ё','е');
const icon = id => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const label = item => clean(item.optionLabel || item.name);
let section = 'Всё';
let menuType = 'Кухня';
let sections = [];
const extrasByDish = new Map();
let menu;
if (demo) {
  $('#desk').textContent = `Стол № ${tableNumber}`;
  $('h1').textContent = 'Меню кухни';
  $('#context').textContent = 'Заказ пока не отправляется на кухню.';
  $('#browse').firstChild.textContent = 'Выбрать блюда ';
} else {
  $('#desk').textContent = 'Без стола';
  $('#context').textContent = 'Чтобы указать номер стола, отсканируйте QR-код на столе.';
}

function dishExtras(item, addons) {
  const specific = addons.filter(extra => extra.modifierFor?.includes(item.id));
  const names = new Set(specific.map(extra => simplify(extra.optionLabel || extra.name)));
  const shared = addons.filter(extra => item.configGroup && extra.addonGroup === item.configGroup
    && !extra.modifierFor?.length && !names.has(simplify(extra.optionLabel || extra.name)));
  return [...specific, ...shared];
}

function renderMenu() {
  const query = simplify(search.value);
  const items = menu.filter(item => (menuType === 'Кухня' ? isKitchenItem(item) : isBarItem(item)) &&
    (section === 'Всё' || section === item.category) &&
    simplify(item.name).includes(query)
  );
  $('#heading').innerHTML = (query ? 'Результаты' : section === 'Всё' ? (menuType === 'Кухня' ? 'Все блюда' : 'Все напитки') : section)
    + `<small>${items.length}</small>`;
  dishes.innerHTML = items.map(item => {
    const image = guideImageOverrides[item.id] || item.image;
    const imagePosition = guideImagePositions[item.id] || 'center center';
    return `<article>
      <div class="photo">
        <img src="${clean(image)}" alt="" style="object-position:${imagePosition}" loading="lazy">
        ${item.weight || item.category === 'Полуфабрикаты' ? `<span>${clean(item.weight || 'Полуфабрикат')}</span>` : ''}
      </div>
      <h3><button data-read="${item.id}">${label(item)}</button></h3>
      <div class="foot">
        <strong>${rub(item.price)}</strong>
        <button data-open="${item.id}" aria-label="${demo ? 'Выбрать' : 'Подробнее'} · ${label(item)}">${icon(demo ? 'plus' : 'arrow')}</button>
      </div>
    </article>`;
  }).join('') || '<p class="empty">В этой категории ничего не найдено.<button data-reset>Показать все блюда</button></p>';
  refreshSelection();
}

function refreshSelection() {
  const entries = [...choices.values()];
  const counts = new Map();
  for (const {item,qty} of entries) counts.set(item.id, (counts.get(item.id) || 0) + qty);
  for (const button of dishes.querySelectorAll('[data-open]')) {
    const quantity = counts.get(button.dataset.open) || 0;
    if (quantity || button.classList.contains('added')) {
      button.classList.toggle('added', quantity > 0);
      button.innerHTML = (quantity || '') + icon('plus');
    }
  }
  const count = entries.reduce((sum, line) => sum + line.qty,0);
  $('#amount').textContent = count;
  $('.floating strong').textContent = rub(total());
  document.querySelectorAll('[data-review]').forEach(button => button.hidden = !count);
}

function selectCategory(button) {
  section = button.textContent;
  for (const other of $('nav').children) other.setAttribute('aria-pressed',String(other === button));
  $('#sections').value = section;
  const nav = $('nav');
  const offset = button.getBoundingClientRect().left - nav.getBoundingClientRect().left;
  if (offset < 0) nav.scrollLeft += offset;
  else if (offset + button.offsetWidth > nav.clientWidth) nav.scrollLeft += offset + button.offsetWidth - nav.clientWidth;
  renderMenu();
  if ($('#kitchen').getBoundingClientRect().top < $('header').offsetHeight) $('#kitchen').scrollIntoView();
}

function renderSections() {
  sections = (menuType === 'Кухня' ? kitchenSections : barSections)
    .filter(key => menu.some(item => item.category === key && (menuType === 'Кухня' ? isKitchenItem(item) : isBarItem(item))));
  $('nav').innerHTML = ['Всё', ...sections].map(key =>
    `<button aria-pressed="${section===key}">${key}</button>`
  ).join('');
  $('#sections').innerHTML = ['Всё', ...sections].map(key => {
    const count = key === 'Всё'
      ? menu.filter(item => menuType === 'Кухня' ? isKitchenItem(item) : isBarItem(item)).length
      : menu.filter(item => item.category === key && (menuType === 'Кухня' ? isKitchenItem(item) : isBarItem(item))).length;
    return `<option value="${key}">${key} · ${count}</option>`;
  }).join('');
}

function selectMenuType(button) {
  menuType = button.dataset.menuType;
  for (const other of document.querySelectorAll('[data-menu-type]')) {
    other.setAttribute('aria-selected', String(other === button));
  }
  section = 'Всё';
  renderSections();
  renderMenu();
}

function total() {
  return [...choices.values()].reduce((sum, line) => sum + line.qty * line.price,0);
}

function show() {
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function nutritionInfo(item) {
  const values = [['kcal','ккал'],['protein','Белки, г'],['fat','Жиры, г'],['carbs','Углеводы, г']]
    .filter(([key]) => item.nutrition?.[key] != null);
  if (!values.length) return '';
  return `<details class="nutrition"><summary>Пищевая ценность ${clean(item.nutritionBasis)}</summary>
    <dl>${values.map(([key,title]) => `<div><dt>${title}</dt><dd>${clean(item.nutrition[key].toLocaleString('ru-RU'))}</dd></div>`).join('')}</dl>
  </details>`;
}

function readDish(item) {
  const extras = extrasByDish.get(item.id);
  content.innerHTML = `
    <img class="cover" alt="" src="${clean(guideImageOverrides[item.id] || item.image)}" style="object-position:${guideImagePositions[item.id] || 'center center'}">
    <div class="inside">
      <p class="eyebrow">${[demo && `Стол № ${tableNumber}`, item.category, item.weight, rub(item.price)].filter(Boolean).map(clean).join(' · ')}</p>
      <h2 id="modal-heading">${label(item)}</h2>
      <p class="hint">${clean(item.composition || item.description || 'Состав в каталоге не указан.')}</p>
      ${(item.specs || []).map(spec => `<p class="hint"><b>${clean(spec.label)}</b> · ${clean(spec.value)}</p>`).join('')}
      ${item.allergens ? `<p class="hint"><b>Аллергены</b> · ${clean(item.allergens)}</p>` : ''}
      ${nutritionInfo(item)}
      ${demo && extras.length ? `<fieldset class="extras"><legend>Добавки по желанию</legend>
      ${extras.map(extra => `<label><input type="checkbox" value="${extra.id}">${label(extra)}<b>+${rub(extra.price)}</b></label>`).join('')}</fieldset>` : ''}
      <button class="action"></button>
    </div>`;
  const button = content.querySelector('.action');
  if (demo) {
    const selected = () => extras.filter(extra => content.querySelector(`input[value="${extra.id}"]`).checked);
    const cost = () => selected().reduce((sum, extra) => sum + extra.price,item.price);
    const refresh = () => button.textContent = 'Добавить · ' + rub(cost());
    content.querySelectorAll('input').forEach(input => input.onchange = refresh);
    refresh();
    button.onclick = () => { add(item,selected(),cost()); dialog.close(); };
  } else {
    button.textContent = 'К меню';
    button.onclick = () => dialog.close();
  }
  show();
}

function add(item, extras, price) {
  if (!demo) return;
  const key = [item.id,...extras.map(extra=>extra.id)].join('-');
  const line = choices.get(key) || {item, extras, price, qty:0};
  line.qty = Math.min(99,line.qty + 1);
  choices.set(key,line);
  refreshSelection();
}

function review() {
  if (!demo || !choices.size) return;
  content.innerHTML = `<div class="inside">
    <p class="eyebrow">Гайд · Стол № ${tableNumber}</p>
    <h2 id="modal-heading">Корзина</h2>
    ${[...choices].map(([key,{item, extras, price, qty}])=>`
      <div class="summary-row">
        <strong>${label(item)}${extras.length ? '<small>+ ' + extras.map(label).join(', ') + '</small>' : ''}</strong>
        <b>${rub(price * qty)}</b>
        <div class="step" data-key="${key}">
          <button data-adjust="-1" aria-label="Уменьшить · ${label(item)}">${icon('minus')}</button>
          ${qty}
          <button data-adjust="1" aria-label="Добавить · ${label(item)}" ${qty>=99?'disabled':''}>${icon('plus')}</button>
        </div>
        <label class="dish-note">Комментарий к блюду<textarea data-dish-note="${key}" rows="2" maxlength="300" placeholder="Например: соус отдельно, без лука">${clean(dishNotes.get(key) || '')}</textarea></label>
      </div>`).join('')}
    <div class="total">Итого <span>${rub(total())}</span></div>
    <form class="order-form">
      <h3>Данные гостя</h3>
      <label>Имя<input name="guest-name" autocomplete="name" maxlength="80" required value="${clean(guest.name)}" placeholder="Как к вам обращаться"></label>
      <label>Телефон<input name="guest-phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="24" required value="${clean(guest.phone)}" placeholder="+7 900 000-00-00"></label>
      <label>Комментарий к заказу<textarea name="guest-note" rows="3" maxlength="500" placeholder="Общие пожелания к заказу">${clean(guest.note)}</textarea></label>
      <p class="hint">Заявка пока не отправляется сотрудникам. Скопируйте её и передайте сотруднику кафе. Данные и корзина останутся только на этой странице и сбросятся после её закрытия.</p>
      <button class="action" type="submit">Скопировать заявку</button>
      <p class="copy-status" role="status" aria-live="polite"></p>
    </form>
  </div>`;
  const form = content.querySelector('.order-form');
  form.addEventListener('input', event => {
    if (event.target.matches('[data-dish-note]')) dishNotes.set(event.target.dataset.dishNote, event.target.value);
    if (event.target.name === 'guest-name') guest.name = event.target.value;
    if (event.target.name === 'guest-phone') guest.phone = event.target.value;
    if (event.target.name === 'guest-note') guest.note = event.target.value;
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const lines = [...choices].map(([key,{item, extras, price, qty}]) => {
      const details = [`${item.optionLabel || item.name}${extras.length ? ` (${extras.map(extra => extra.optionLabel || extra.name).join(', ')})` : ''} × ${qty} — ${rub(price * qty)}`];
      const note = (dishNotes.get(key) || '').trim();
      if (note) details.push(`  Пожелание: ${note}`);
      return details.join('\n');
    });
    const request = [
      `Заявка из меню «Гайд» · стол № ${tableNumber}`,
      `Гость: ${guest.name.trim()}`,
      `Телефон: ${guest.phone.trim()}`,
      '', ...lines, '', `Итого: ${rub(total())}`,
      guest.note.trim() ? `Комментарий к заказу: ${guest.note.trim()}` : ''
    ].filter(line => line !== undefined).join('\n');
    const status = form.querySelector('.copy-status');
    try {
      await navigator.clipboard.writeText(request);
      status.textContent = 'Заявка скопирована. Передайте её сотруднику кафе.';
    } catch {
      status.textContent = 'Не удалось скопировать автоматически. Выделите текст заявки и скопируйте вручную.';
      const output = document.createElement('textarea');
      output.className = 'request-copy';
      output.readOnly = true;
      output.value = request;
      form.append(output);
      output.focus();
      output.select();
    }
  };
  show();
}

content.addEventListener('click', event => {
  const button = event.target.closest('[data-adjust]');
  if (!button) return;
  const key = button.closest('[data-key]').dataset.key;
  const line = choices.get(key);
  line.qty += Number(button.dataset.adjust);
  if (!line.qty) { choices.delete(key); dishNotes.delete(key); }
  const scroll = dialog.scrollTop;
  refreshSelection();
  if (!choices.size) return dialog.close();
  review();
  dialog.scrollTop = scroll;
  content.querySelector(`[data-key="${key}"] [data-adjust="${button.dataset.adjust}"]`)?.focus({preventScroll:true});
});
$('.close').onclick = () => dialog.close();
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
document.querySelectorAll('[data-review]').forEach(button => button.onclick = review);
dishes.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-reset')) {
    search.value = '';
    return selectCategory($('nav button'));
  }
  const id = button.dataset.open || button.dataset.read;
  const item = menu.find(product => product.id === id);
  if (!item) return;
  if (button.dataset.read || !demo || extrasByDish.get(id).length) readDish(item);
  else add(item,[],item.price);
});

async function start() {
  const [response, barResponse] = await Promise.all([
    fetch('../data/menu.json'),
    fetch('../data/bar-menu.json')
  ]);
  if (!response.ok || !barResponse.ok) throw new Error('Menu unavailable');
  const [data, barData] = await Promise.all([response.json(), barResponse.json()]);
  const catalog = new Map([
    ...data.items.filter(isKitchenItem),
    ...barData.items
  ].map(item => [item.id,item]));
  const addons = data.items.filter(item => item.hiddenFromMenu && (item.addonGroup || item.modifierFor));
  const foodSections = kitchenSections.filter(key => [...catalog.values()].some(item => item.category === key));
  const firstRow = ['613459945381','708153293662','964801691222','858588846142'];
  const ids = new Set([...firstRow, ...foodSections.flatMap(key =>
    [...catalog.values()].filter(item => item.category === key).map(item => item.id))]);
  for (const item of catalog.values()) ids.add(item.id);
  menu = [...ids].map(id => catalog.get(id)).filter(Boolean);
  if (!menu.length) throw new Error('Menu empty');
  for (const item of menu) extrasByDish.set(item.id, dishExtras(item, addons));
  renderSections();
  document.querySelectorAll('[data-menu-type]').forEach(button => button.onclick = () => selectMenuType(button));
  $('#sections').onchange = event => selectCategory($('nav').children[event.target.selectedIndex]);
  $('nav').onclick = event => {
    if (event.target.closest('button')) selectCategory(event.target.closest('button'));
  };
  search.oninput = () => {
    renderMenu();
    if ($('#kitchen').getBoundingClientRect().top < $('header').offsetHeight) $('#kitchen').scrollIntoView({behavior:'instant'});
  };
  renderMenu();
}
start().catch(() => {
  dishes.innerHTML = '<div class="empty" role="alert">Меню не загрузилось.<button id="retry">Попробовать снова</button></div>';
  $('#retry').onclick = () => location.reload();
});

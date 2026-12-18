import { cafeHeader, cafeHours, map, showCafe } from './home.js?v=paper1';

document.querySelector('.topbar').innerHTML = cafeHeader();
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const view = document.querySelector('#view');
const cartCount = document.querySelector('#cart-count');
const state = {
  menu: { categories: [], items: [] },
  category: 'Все',
  query: '',
  cart: JSON.parse(localStorage.getItem('podushka-standalone-cart') || '{}'),
  favorites: JSON.parse(localStorage.getItem('podushka-standalone-favorites') || '[]'),
};
const bonusLoginUrl = 'https://k.bonusplus.pro/new/#/business/login?linkId=PUMRVP93';
const bonusCardUrl = 'https://k.bonusplus.pro/new/#/business/app?linkId=PUMRVP93';
let resumeBonusCard = false;
try {
  resumeBonusCard = sessionStorage.getItem('podushka-bonus-card-visited') === '1';
  sessionStorage.setItem('podushka-bonus-card-visited', '1');
} catch {}
const bonusParking = document.createElement('div');
bonusParking.className = 'bonus-parking';
bonusParking.hidden = true;
const bonusPortal = document.createElement('section');
bonusPortal.className = 'bonus-portal';
bonusPortal.setAttribute('aria-label', 'Личный кабинет БонусПлюс');
bonusPortal.innerHTML = `<iframe class="bonus-frame" src="${resumeBonusCard ? bonusCardUrl : bonusLoginUrl}" title="Вход и бонусная карта Подушки" referrerpolicy="no-referrer" loading="lazy"></iframe><div class="bonus-frame-fallback"><a href="${bonusLoginUrl}" target="_blank" rel="noopener">Если кабинет не открылся, войти в отдельном окне</a></div>`;
document.querySelector('#app').append(bonusParking);

function parkBonusPortal() {
  if (bonusPortal.parentElement !== bonusParking) bonusParking.append(bonusPortal);
}

const modifierDialog = document.createElement('dialog');
modifierDialog.className = 'modifier-dialog';
modifierDialog.setAttribute('aria-labelledby', 'modifier-title');
document.body.append(modifierDialog);

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const money = (value) => `${Number(value).toLocaleString('ru-RU')} ₽`;
const normalize = (value) => String(value || '').toLocaleLowerCase('ru').replaceAll('ё', 'е');
const save = () => {
  localStorage.setItem('podushka-standalone-cart', JSON.stringify(state.cart));
  localStorage.setItem('podushka-standalone-favorites', JSON.stringify(state.favorites));
  updateCartBadge();
};
const cartSize = () => Object.values(state.cart).reduce((sum, qty) => sum + qty, 0);
const configKey = (baseId, modifierIds) => `cfg:${baseId}:${[...modifierIds].sort().join(',')}`;
const cartItems = () => Object.entries(state.cart)
  .map(([key, quantity]) => {
    if (key.startsWith('cfg:')) {
      const [, baseId, modifierIds = ''] = key.split(':');
      const product = state.menu.items.find((item) => item.id === baseId);
      const modifiers = modifierIds ? modifierIds.split(',').map((id) => state.menu.items.find((item) => item.id === id)).filter(Boolean) : [];
      return { key, product, modifiers, quantity, unitPrice: (product?.price || 0) + modifiers.reduce((sum, item) => sum + item.price, 0) };
    }
    const product = state.menu.items.find((item) => item.id === key);
    return { key, product, modifiers: [], quantity, unitPrice: product?.price || 0 };
  })
  .filter((row) => row.product && row.quantity > 0);
const cartTotal = () => cartItems().reduce((sum, row) => sum + row.unitPrice * row.quantity, 0);
const updateCartBadge = () => {
  const count = cartSize();
  cartCount.hidden = !count;
  cartCount.textContent = count;
};
const modifiersFor = (product) => {
  const general = state.menu.items.filter((item) => item.addonGroup === product.configGroup && !item.modifierFor?.length);
  const targeted = state.menu.items.filter((item) => item.modifierFor?.includes(product.id));
  const targetedNames = new Set(targeted.map((item) => normalize(item.optionLabel || item.name)));
  return [...general.filter((item) => !targetedNames.has(normalize(item.name))), ...targeted];
};
function updateModifierTotal(product) {
  const extras = [...modifierDialog.querySelectorAll('[data-modifier-option]:checked')]
    .reduce((sum, input) => sum + Number(input.dataset.price), 0);
  const button = modifierDialog.querySelector('[data-confirm-config]');
  if (button) button.textContent = `Добавить в корзину · ${money(product.price + extras)}`;
}
function openModifierDialog(productId) {
  const product = state.menu.items.find((item) => item.id === productId);
  if (!product) return;
  const modifiers = modifiersFor(product);
  const modifierRows = modifiers.map((item) => `<label class="modifier-option"><input type="checkbox" data-modifier-option value="${esc(item.id)}" data-price="${Number(item.price)}"><span class="modifier-copy"><b>${esc(item.optionLabel || item.name)}</b>${item.weight ? `<small>${esc(item.weight)}</small>` : ''}</span><strong>+${money(item.price)}</strong></label>`).join('');
  modifierDialog.innerHTML = `<form class="modifier-form"><button class="modifier-close" type="button" data-close-config aria-label="Закрыть">×</button><p class="modifier-eyebrow">Настройте блюдо</p><h2 id="modifier-title">${esc(product.name)}</h2><p class="modifier-intro">Выберите добавки. Можно оставить блюдо без изменений.</p><div class="modifier-list">${modifierRows || '<p class="modifier-empty">Дополнительных опций пока нет.</p>'}</div><div class="modifier-footer"><span>Основа: ${money(product.price)}</span><button class="submit" type="button" data-confirm-config>Добавить в корзину · ${money(product.price)}</button></div></form>`;
  modifierDialog.showModal();
  modifierDialog.querySelectorAll('[data-modifier-option]').forEach((input) => input.addEventListener('change', () => updateModifierTotal(product)));
  modifierDialog.querySelector('[data-close-config]').addEventListener('click', () => modifierDialog.close());
  modifierDialog.querySelector('[data-confirm-config]').addEventListener('click', () => {
    const selected = [...modifierDialog.querySelectorAll('[data-modifier-option]:checked')].map((input) => input.value);
    const key = configKey(product.id, selected);
    state.cart[key] = Math.min(99, (state.cart[key] || 0) + 1);
    save();
    modifierDialog.close();
    if (location.hash === '#menu') renderMenu(); else render();
  });
}
modifierDialog.addEventListener('click', (event) => { if (event.target === modifierDialog) modifierDialog.close(); });
const productInfo = (product) => {
  const nutrition = product.nutrition || {};
  const nutritionRows = [
    ['Белки', nutrition.protein, 'г'],
    ['Жиры', nutrition.fat, 'г'],
    ['Углеводы', nutrition.carbs, 'г'],
    ['Калорийность', nutrition.kcal, 'ккал'],
  ].filter(([, value]) => value !== undefined && value !== null);
  const specs = Array.isArray(product.specs) ? product.specs : [];
  const hasInfo = product.composition || product.weight || product.volume || nutritionRows.length || product.allergens || specs.length;
  const formatValue = (value) => typeof value === 'number' ? value.toLocaleString('ru-RU') : esc(value);
  return `<details class="product-info">
    <summary>Состав и пищевая ценность</summary>
    <div class="product-info-body">
      ${product.composition ? `<p>${esc(product.composition)}</p>` : ''}
      ${product.weight || product.volume ? `<p class="product-portion">${product.weight ? `<span>Вес: ${esc(product.weight)}</span>` : ''}${product.volume ? `<span>Объём: ${esc(product.volume)}</span>` : ''}</p>` : ''}
      ${nutritionRows.length ? `<div class="nutrition-grid">${nutritionRows.map(([label, value, unit]) => `<div><span>${label}</span><b>${formatValue(value)} ${unit}</b></div>`).join('')}</div>${product.nutritionBasis ? `<small class="nutrition-basis">КБЖУ указано ${esc(product.nutritionBasis)}</small>` : ''}` : ''}
      ${product.allergens ? `<p class="product-allergens"><b>Аллергены:</b> ${esc(product.allergens)}</p>` : ''}
      ${specs.length ? `<dl class="product-specs">${specs.map(({ label, value }) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>` : ''}
      ${!hasInfo ? '<p class="product-info-missing">В карточке товара Tilda эта информация не указана.</p>' : ''}
    </div>
  </details>`;
};
const productCard = (product) => {
  const quantity = state.cart[product.id] || 0;
  const favorite = state.favorites.includes(product.id);
  return `<article class="product-card">
    <div class="product-image-wrap">
      ${product.image ? `<img src="${esc(product.image)}" alt="${esc(product.name)}" loading="lazy">` : `<div class="product-placeholder" aria-label="${esc(product.category)}">${esc(product.category)}</div>`}
      <button class="favorite ${favorite ? 'active' : ''}" data-favorite="${product.id}" aria-label="Избранное" aria-pressed="${favorite}">${icon('heart')}</button>
    </div>
    <h3 class="product-name">${esc(product.name)}</h3>
    ${productInfo(product)}
    <div class="product-foot ${product.configGroup ? 'has-config' : ''}"><strong>${money(product.price)}</strong>
      ${product.configGroup ? `<button class="add configure" data-configure="${esc(product.id)}">Выбрать добавки</button>` : quantity ? `<div class="counter"><button data-minus="${esc(product.id)}">−</button><span>${quantity}</span><button data-add="${esc(product.id)}">+</button></div>` : `<button class="add" data-add="${esc(product.id)}" aria-label="Добавить">+</button>`}
    </div>
  </article>`;
};
const filtered = () => state.menu.items.filter((item) => {
  if (item.hiddenFromMenu) return false;
  const inCategory = state.category === 'Все' || item.category === state.category;
  const words = normalize(state.query).split(/\s+/).filter(Boolean);
  const searchable = normalize([item.name, item.category, item.composition, item.allergens].filter(Boolean).join(' '));
  return inCategory && words.every((word) => searchable.includes(word));
});
function renderHome() {
  showCafe(view);
}
function pageTitle(title, { back = false, location = false } = {}) {
  return `<div class="page-cover">
    ${back ? `<a class="profile-back" href="#profile">${icon('next')} Профиль</a>` : ''}
    <h1 class="page-title">${title}</h1>
    ${location ? `<a class="location" href="${map}" target="_blank" rel="noopener">${icon('pin')} Иркутск, Депутатская, 74Б</a>` : ''}
  </div>`;
}

function renderMenu() {
  const chipsScrollLeft = document.querySelector('.chips')?.scrollLeft ?? 0;
  const items = filtered();
  view.innerHTML = `${pageTitle('Меню', { location: true })}
    <div class="menu-tools">
    <div class="search">${icon('search')}<input id="search" type="search" aria-label="Поиск блюд" placeholder="Поиск блюд" value="${esc(state.query)}"><button id="clear" aria-label="Очистить поиск" ${state.query ? '' : 'hidden'}>×</button></div>
    <div class="chips"><button data-category="Все" class="${state.category === 'Все' ? 'active' : ''}">Всё меню</button>${state.menu.categories.map((cat) => `<button data-category="${esc(cat)}" class="${state.category === cat ? 'active' : ''}">${esc(cat)}</button>`).join('')}</div>
    </div>
    <h2 class="results-title">${state.query ? 'Результаты поиска' : esc(state.category)} <em>${items.length}</em></h2>
    <div class="products">${items.length ? items.map(productCard).join('') : '<div class="empty"><h2>Ничего не нашлось</h2><p>Попробуйте другое название блюда.</p></div>'}</div>`;
  const chips = document.querySelector('.chips');
  if (chips) chips.scrollLeft = chipsScrollLeft;
  const search = document.querySelector('#search');
  search?.addEventListener('input', (event) => { state.query = event.target.value; renderMenu(); search.focus(); search.setSelectionRange(state.query.length, state.query.length); });
  document.querySelector('#clear')?.addEventListener('click', () => { state.query = ''; renderMenu(); });
}
function getPickupSchedule() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Irkutsk', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const ready = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second)) + 30 * 60 * 1000);
  ready.setUTCMinutes(Math.ceil(ready.getUTCMinutes() / 5) * 5, 0, 0);
  let date = `${ready.getUTCFullYear()}-${String(ready.getUTCMonth() + 1).padStart(2, '0')}-${String(ready.getUTCDate()).padStart(2, '0')}`;
  let hour = ready.getUTCHours();
  let minute = ready.getUTCMinutes();
  if (hour < 9) { hour = 9; minute = 0; }
  if (hour > 23 || (hour === 23 && minute > 0)) {
    ready.setUTCDate(ready.getUTCDate() + 1);
    date = `${ready.getUTCFullYear()}-${String(ready.getUTCMonth() + 1).padStart(2, '0')}-${String(ready.getUTCDate()).padStart(2, '0')}`;
    hour = 9;
    minute = 0;
  }
  return { today, date, time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}
function renderCart() {
  const rows = cartItems();
  const schedule = getPickupSchedule();
  const lines = rows.map(({ key, product, modifiers, quantity, unitPrice }) => `<li><span>${esc(product.name)}${modifiers.length ? `<small class="cart-modifiers">Добавки: ${modifiers.map((item) => esc(item.optionLabel || item.name)).join(', ')}</small>` : ''}<small>${quantity} × ${money(unitPrice)}</small></span><strong>${money(unitPrice * quantity)}</strong><button data-remove="${esc(key)}" aria-label="Удалить">×</button></li>`).join('');
  view.innerHTML = `${pageTitle('Корзина')}${rows.length ? `<div class="cart-list"><ul>${lines}</ul><div class="cart-total"><span>Итого</span><strong>${money(cartTotal())}</strong></div></div>
    <form class="order-form" id="order-form"><h2>Оформить заявку</h2>
      <div class="modes"><button type="button" class="active" data-mode="pickup">Самовывоз</button><button type="button" data-mode="dinein">Поесть в кафе</button><button type="button" data-mode="guide">Поесть в Гайде</button></div>
      <label>Дата<input id="order-date" name="date" type="date" min="${schedule.date}" value="${schedule.date}" required></label>
      <label>Время<input id="order-time" name="time" type="time" min="${schedule.date === schedule.today ? schedule.time : ''}" step="300" value="${schedule.time}" required><small id="order-time-help" class="order-field-help">${schedule.date === schedule.today ? `Уже учтены 30 минут на приготовление. Раньше ${schedule.time} сегодня выбрать нельзя.` : 'Выберите время. Если заказ на сегодня, оставим минимум 30 минут на приготовление.'}</small></label>
      <label class="guests" hidden>Количество гостей<input name="guests" type="number" min="1" value="2"></label>
      <label class="table-number" hidden>Номер стола в «Гайде»<input name="tableNumber" type="number" min="1" inputmode="numeric" placeholder="Например, 12" disabled></label>
      <label>Ваше имя<input name="name" autocomplete="name" required></label><label>Телефон<input name="phone" type="tel" autocomplete="tel" required></label>
      <label>Комментарий<textarea name="comment" rows="3"></textarea></label><button class="submit" type="submit">Отправить заявку</button>
      <p class="form-note">Заявка сохраняется в этом браузере для предпросмотра. Подключение Telegram выполняется через отдельный серверный обработчик.</p>
    </form>` : `<div class="empty basket-empty"><div class="basket-icon">${icon('bag')}</div><h2>Корзина пуста</h2><p>Перейдите в меню, чтобы выбрать блюда.</p><a class="submit" href="#menu">Перейти к товарам</a></div>`}`;
  if (!rows.length) return;
  let mode = 'pickup';
  const dateInput = document.querySelector('#order-date');
  const timeInput = document.querySelector('#order-time');
  const timeHelp = document.querySelector('#order-time-help');
  let timeWasChosen = false;
  const updateTimeForDate = (resetDefault = false) => {
    timeInput.setCustomValidity('');
    const sameDay = dateInput.value === schedule.today;
    timeInput.min = sameDay ? schedule.time : '';
    if (resetDefault && !timeWasChosen && !sameDay) timeInput.value = '09:00';
    if (sameDay && (!timeInput.value || timeInput.value < schedule.time)) timeInput.value = schedule.time;
    timeHelp.textContent = sameDay
      ? `Уже учтены 30 минут на приготовление. Раньше ${schedule.time} сегодня выбрать нельзя.`
      : 'Выберите удобное время. На приготовление закладываем минимум 30 минут.';
  };
  dateInput.addEventListener('change', () => updateTimeForDate(true));
  timeInput.addEventListener('change', () => { timeWasChosen = true; updateTimeForDate(); });
  document.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => {
    mode = button.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b === button));
    document.querySelector('.guests').hidden = mode === 'pickup';
    const tableLabel = document.querySelector('.table-number');
    const tableInput = tableLabel.querySelector('input');
    tableLabel.hidden = mode !== 'guide';
    tableInput.required = mode === 'guide';
    tableInput.disabled = mode !== 'guide';
    if (mode !== 'guide') tableInput.value = '';
  }));
  document.querySelector('#order-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (mode === 'pickup') delete data.guests;
    if (mode !== 'guide') delete data.tableNumber;
    const fulfillment = { pickup: 'Самовывоз', dinein: 'Поесть в кафе', guide: 'Поесть в Гайде' }[mode];
    localStorage.setItem('podushka-standalone-last-order', JSON.stringify({ ...data, mode, fulfillment, total: cartTotal(), items: rows, createdAt: new Date().toISOString() }));
    state.cart = {};
    save();
    view.innerHTML = `${pageTitle('Корзина')}<div class="empty sent"><div class="sent-icon">${icon('check')}</div><h2>Заявка сохранена</h2><p>Это локальный предпросмотр. Для приёма реальных заказов подключим серверный обработчик Telegram.</p><a class="submit" href="#menu">Вернуться в меню</a></div>`;
  });
}
const profileLinks = [
  ['cart', 'list', 'Мои заявки'],
  ['profile-reserves', 'calendar', 'Мои резервы'],
  ['profile-data', 'profile', 'Мои данные'],
  ['profile-notifications', 'bell', 'История уведомлений'],
  ['profile-notification-settings', 'tune', 'Настройки уведомлений'],
  ['favorites', 'heart', 'Мои любимые блюда'],
  ['mailto:podushkalounge@bk.ru', 'mail', 'Обратная связь'],
];
function renderProfile() {
  view.innerHTML = `${pageTitle('Профиль')}
    <div class="profile-layout">
      <section class="bonus-profile">
        <h2>Бонусная карта</h2>
        <p>Войдите по номеру телефона. Код придёт в Telegram. После входа здесь появятся баланс и QR-код «БонусПлюс».</p>
        <div class="bonus-mount"></div>
      </section>
      <section class="profile-section">
        <h2>Личный кабинет</h2>
        <div class="profile-list">${profileLinks.map(([route, symbol, label]) => `
          <a href="${route.startsWith('mailto:') ? route : '#' + route}">
            ${icon(symbol)}<span class="profile-label">${label}</span>${icon('next')}
          </a>`).join('')}
        </div>
      </section>
    </div>`;
  document.querySelector('.bonus-mount').append(bonusPortal);
}
function renderProfileSection(route) {
  const sections = {
    'profile-reserves': { title: 'Мои резервы', text: 'Бронирование столов открывается в сервисе кафе. Там можно оформить резерв и посмотреть его подтверждение.', action: `<a class="submit" href="https://418328.restoplace.ws/" target="_blank" rel="noopener">Открыть бронирование</a>` },
    'profile-data': { title: 'Мои данные', text: 'Номер телефона, данные гостя и актуальная бонусная карта доступны в личном кабинете «БонусПлюс».', action: `<a class="submit" href="${bonusCardUrl}" target="_blank" rel="noopener">Открыть личный кабинет</a>` },
    'profile-notifications': { title: 'История уведомлений', text: 'Здесь будут отображаться уведомления от кафе. Пока уведомлений нет.', action: '' },
    'profile-notification-settings': { title: 'Настройки уведомлений', text: 'Управление уведомлениями появится здесь после подключения уведомлений сайта.', action: '' },
  }[route];
  if (!sections) return false;
  const [, symbol] = profileLinks.find(([id]) => id === route);
  view.innerHTML = `${pageTitle(sections.title, { back: true })}
    <section class="profile-empty">${icon(symbol)}<p>${sections.text}</p>${sections.action}</section>`;
  return true;
}
function renderFavorites() {
  const favorites = state.menu.items.filter((item) => state.favorites.includes(item.id));
  view.innerHTML = `${pageTitle('Мои любимые блюда', { back: true })}${favorites.length ? `<div class="products">${favorites.map(productCard).join('')}</div>` : `<div class="empty"><div class="basket-icon">${icon('heart')}</div><h2>Пока нет любимых блюд</h2><p>Отмечайте сердечком блюда в меню, чтобы сохранить их здесь.</p><a class="submit" href="#menu">Перейти в меню</a></div>`}`;
}
function renderContact() {
  view.innerHTML = `${pageTitle('Контакты')}<div class="contact-panel"><h2>Мы на связи</h2><a class="address-link" href="${map}" target="_blank" rel="noopener">Иркутск, ул. Депутатская, 74Б · 2 этаж</a><p>${cafeHours}</p><p>Поможем с выбором блюд, заказом и бронированием.</p><a class="submit" href="tel:+73952611200">+7 (3952) 611-200</a><a class="submit secondary" href="https://t.me/confidentialrecipe" target="_blank" rel="noopener">Telegram «Подушки»</a></div>`;
}
function render() {
  if (location.hash === '#restaurants') history.replaceState(history.state, '', '#home');
  const route = location.hash.slice(1) || 'home';
  parkBonusPortal();
  const current = route.startsWith('profile-') || route === 'favorites' ? 'profile' : route;
  view.dataset.page = current;
  document.querySelectorAll('[data-nav]').forEach(link => {
    const active = link.dataset.nav === current;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (route === 'menu') renderMenu(); else if (route === 'cart') renderCart(); else if (route === 'profile') renderProfile(); else if (route === 'favorites') renderFavorites(); else if (['profile-reserves', 'profile-data', 'profile-notifications', 'profile-notification-settings'].includes(route)) renderProfileSection(route); else if (route === 'contact') renderContact(); else renderHome();
  updateCartBadge();
}
document.addEventListener('click', (event) => {
  const configure = event.target.closest('[data-configure]');
  const add = event.target.closest('[data-add]');
  const minus = event.target.closest('[data-minus]');
  const remove = event.target.closest('[data-remove]');
  const favorite = event.target.closest('[data-favorite]');
  const category = event.target.closest('[data-category]');
  if (configure) { openModifierDialog(configure.dataset.configure); return; }
  if (add) state.cart[add.dataset.add] = Math.min(99, (state.cart[add.dataset.add] || 0) + 1);
  if (minus) { state.cart[minus.dataset.minus] = Math.max(0, (state.cart[minus.dataset.minus] || 0) - 1); if (!state.cart[minus.dataset.minus]) delete state.cart[minus.dataset.minus]; }
  if (remove) delete state.cart[remove.dataset.remove];
  if (favorite) state.favorites = state.favorites.includes(favorite.dataset.favorite) ? state.favorites.filter((id) => id !== favorite.dataset.favorite) : [...state.favorites, favorite.dataset.favorite];
  if (category) state.category = category.dataset.category;
  if (add || minus || remove || favorite) { save(); if (location.hash === '#cart') renderCart(); else if (location.hash === '#menu') renderMenu(); else render(); }
  if (category) renderMenu();
});
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
});
fetch('data/menu.json').then((response) => response.json()).then((menu) => { state.menu = menu; render(); }).catch(() => { view.innerHTML = '<div class="empty"><h2>Не удалось загрузить меню</h2><p>Проверьте, что сайт открыт через локальный сервер.</p></div>'; });

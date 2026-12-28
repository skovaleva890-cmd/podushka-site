import { mealCheckout } from './checkout.js?v=meal4';
import { cafeHeader, cafeHours, map, showCafe } from './home.js?v=home-gallery-5';

document.querySelector('.topbar').innerHTML = cafeHeader();
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const view = document.querySelector('#view');
const cartCount = document.querySelector('#cart-count');
const state = {
  menu: { categories: [], items: [] },
  category: '',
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
const normalize = (value) => String(value || '').normalize('NFKC').toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/\s+/g, ' ').trim();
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
      const selected = new Set(modifierIds ? modifierIds.split(',') : []);
      const modifiers = (product?.modifierGroups || []).flatMap((group) => group.options.filter((item) => selected.has(item.id)).map((item) => ({ ...item, groupId: group.id, groupName: group.name })));
      return { key, product, modifiers, quantity, unitPrice: (product?.price || 0) + modifiers.reduce((sum, item) => sum + item.price, 0) };
    }
    const product = state.menu.items.find((item) => item.id === key);
    return { key, product, modifiers: [], quantity, unitPrice: product?.price || 0 };
  })
  .filter((row) => row.product && row.quantity > 0);
const updateCartBadge = () => {
  const count = cartSize();
  cartCount.hidden = !count;
  cartCount.textContent = count;
};
const modifiersFor = (product) => {
  return product.modifierGroups || [];
};
function updateModifierTotal(product) {
  const extras = [...modifierDialog.querySelectorAll('[data-modifier-option]:checked')]
    .reduce((sum, input) => sum + Number(input.dataset.price), 0);
  const button = modifierDialog.querySelector('[data-confirm-config]');
  if (button) button.textContent = `Добавить в корзину · ${money(product.price + extras)}`;
}
function openModifierDialog(productId) {
  const product = state.menu.items.find((item) => item.id === productId);
  if (!product || !product.available) return;
  const groups = modifiersFor(product);
  const modifierRows = groups.map((group, index) => {
    const min = Number(group.restrictions?.minQuantity || 0);
    const max = Number(group.restrictions?.maxQuantity || group.options.length || 99);
    const inputType = max === 1 ? 'radio' : 'checkbox';
    return `<fieldset class="modifier-group"><legend>${esc(group.name)}${min ? ' · выберите' : ''}</legend>${group.options.map((item) => `<label class="modifier-option"><input type="${inputType}" name="modifier-group-${index}" data-modifier-option data-group="${esc(group.id || index)}" value="${esc(item.id)}" data-price="${Number(item.price)}"><span class="modifier-copy"><b>${esc(item.name)}</b>${item.weight ? `<small>${esc(item.weight)}</small>` : ''}</span><strong>${item.price ? `+${money(item.price)}` : 'Без доплаты'}</strong></label>`).join('')}</fieldset>`;
  }).join('');
  modifierDialog.innerHTML = `<form class="modifier-form"><button class="modifier-close" type="button" data-close-config aria-label="Закрыть">×</button><p class="modifier-eyebrow">Настройте блюдо</p><h2 id="modifier-title">${esc(product.name)}</h2><p class="modifier-intro">Выберите добавки из меню iiko.</p><div class="modifier-list">${modifierRows || '<p class="modifier-empty">Для этого блюда добавок нет.</p>'}</div><div class="modifier-footer"><span>Основа: ${money(product.price)}</span><button class="submit" type="button" data-confirm-config>Добавить в корзину · ${money(product.price)}</button></div></form>`;
  modifierDialog.showModal();
  modifierDialog.querySelectorAll('[data-modifier-option]').forEach((input) => input.addEventListener('change', () => updateModifierTotal(product)));
  modifierDialog.querySelector('[data-close-config]').addEventListener('click', () => modifierDialog.close());
  modifierDialog.querySelector('[data-confirm-config]').addEventListener('click', () => {
    for (const [index, group] of groups.entries()) {
      const selectedCount = modifierDialog.querySelectorAll(`[name="modifier-group-${index}"]:checked`).length;
      const min = Number(group.restrictions?.minQuantity || 0);
      const max = Number(group.restrictions?.maxQuantity || 99);
      if (selectedCount < min || selectedCount > max) {
        modifierDialog.querySelector(`[name="modifier-group-${index}"]`)?.focus();
        return;
      }
    }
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
      ${!hasInfo ? '<p class="product-info-missing">Эти сведения пока не передаются внешним меню iiko.</p>' : ''}
    </div>
  </details>`;
};
const productCard = (product) => {
  const quantity = state.cart[product.id] || 0;
  const configurable = Boolean(product.modifierGroups?.some((group) => group.options?.length));
  const favorite = state.favorites.includes(product.id);
  const purchaseControl = !product.available
    ? '<button class="add unavailable" disabled aria-label="Блюдо отсутствует в продаже">Нет в наличии</button>'
    : configurable
      ? `<button class="add configure" data-configure="${esc(product.id)}">Выбрать добавки</button>`
      : quantity
        ? `<div class="counter"><button data-minus="${esc(product.id)}" aria-label="Уменьшить количество: ${esc(product.name)}">−</button><span>${quantity}</span><button data-add="${esc(product.id)}" aria-label="Увеличить количество: ${esc(product.name)}">+</button></div>`
        : `<button class="add" data-add="${esc(product.id)}" aria-label="Добавить">+</button>`;
  return `<article class="product-card">
    <div class="product-image-wrap">
      ${product.image ? `<img src="${esc(product.image)}" alt="${esc(product.name)}" loading="lazy">` : `<div class="product-placeholder" aria-label="${esc(product.category)}">${esc(product.category)}</div>`}
      <button class="favorite ${favorite ? 'active' : ''}" data-favorite="${product.id}" aria-label="Избранное" aria-pressed="${favorite}">${icon('heart')}</button>
    </div>
    <h3 class="product-name">${esc(product.name)}</h3>
    ${product.available ? '' : '<p class="product-unavailable" role="status">Блюдо отсутствует в продаже</p>'}
    ${productInfo(product)}
    <div class="product-foot ${configurable ? 'has-config' : ''}"><strong>${money(product.price)}</strong>
      ${purchaseControl}
    </div>
  </article>`;
};
const filtered = () => state.menu.items.filter((item) => {
  if (item.hiddenFromMenu) return false;
  const inCategory = Boolean(state.query.trim()) || item.category === state.category;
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
    <div class="chips">${state.menu.categories.map((cat) => `<button data-category="${esc(cat)}" class="${state.category === cat ? 'active' : ''}">${esc(cat)}</button>`).join('')}</div>
    </div>
    <h2 class="results-title">${state.query ? 'Результаты поиска' : esc(state.category)} <em>${items.length}</em></h2>
    <div class="products">${items.length ? items.map(productCard).join('') : '<div class="empty"><h2>Ничего не нашлось</h2><p>Попробуйте другое название блюда.</p></div>'}</div>`;
  const chips = document.querySelector('.chips');
  if (chips) chips.scrollLeft = chipsScrollLeft;
  const search = document.querySelector('#search');
  search?.addEventListener('input', (event) => { state.query = event.target.value; state.category = state.query.trim() ? '' : state.menu.categories[0] || ''; renderMenu(); const nextSearch = document.querySelector('#search'); nextSearch?.focus(); nextSearch?.setSelectionRange(state.query.length, state.query.length); });
  document.querySelector('#clear')?.addEventListener('click', () => { state.query = ''; state.category = state.menu.categories[0] || ''; renderMenu(); });
}
function renderCart() {
  const rows = cartItems();
  view.innerHTML = pageTitle('Корзина');
  if (!rows.length) {
    view.insertAdjacentHTML('beforeend', `<div class="empty basket-empty"><div class="basket-icon">${icon('bag')}</div><h2>Корзина пуста</h2><p>Перейдите в меню, чтобы выбрать блюда.</p><a class="submit" href="#menu">Перейти в меню</a></div>`);
    return;
  }
  mealCheckout({view, rows, esc, money, icon, change(key, delta) {
    if (delta) state.cart[key] = Math.max(1, Math.min(99, state.cart[key] + delta));
    else delete state.cart[key];
    save();
    renderCart();
  }});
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
        <p>Войдите в БонусПлюс по номеру телефона. После входа здесь появятся баланс и QR-код вашей карты.</p>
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
  if (add) {
    const product = state.menu.items.find((item) => item.id === add.dataset.add);
    if (!product?.available) return;
    state.cart[add.dataset.add] = Math.min(99, (state.cart[add.dataset.add] || 0) + 1);
  }
  if (minus) { state.cart[minus.dataset.minus] = Math.max(0, (state.cart[minus.dataset.minus] || 0) - 1); if (!state.cart[minus.dataset.minus]) delete state.cart[minus.dataset.minus]; }
  if (remove) delete state.cart[remove.dataset.remove];
  if (favorite) state.favorites = state.favorites.includes(favorite.dataset.favorite) ? state.favorites.filter((id) => id !== favorite.dataset.favorite) : [...state.favorites, favorite.dataset.favorite];
  if (category) { state.category = category.dataset.category; state.query = ''; }
  if (add || minus || remove || favorite) { save(); if (location.hash === '#cart') renderCart(); else if (location.hash === '#menu') renderMenu(); else render(); }
  if (category) {
    renderMenu();
    const tools = view.querySelector('.menu-tools');
    const title = view.querySelector('.results-title');
    if (tools && title) {
      window.scrollTo({
        top: Math.max(0, window.scrollY + title.getBoundingClientRect().top - tools.offsetHeight - 12),
        behavior: 'instant',
      });
    }
    view.querySelector('.chips .active')?.focus({ preventScroll: true });
  }
});
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
});
const catalogUrl = 'https://podushka-orders.skovaleva890.workers.dev/catalog';
const categoryNames = {
  'Яичные блюда': 'Яйца и добавки',
  'Спешл Осень': 'Спешл',
};
const categoryOrder = [
  'Спешл', 'Яйца и добавки', 'Каши и добавки', 'Завтраки', 'Закуски',
  'Салаты и боулы', 'Супы', 'Горячее', 'Паста', 'Фастфуд', 'Десерты',
  'Кофе', 'Чай', 'Авторский чай', 'Фреш', 'Смузи', 'Лимонады',
  'Милкшейки', 'Протеиновые напитки', 'Коктейли', 'Игристое вино',
  'Белое вино', 'Красное вино', 'Розовое вино', 'Безалкогольное вино',
];
const categoryOrderAliases = {
  'Спешл': ['Спешл'],
  'Яйца и добавки': ['Яйца и добавки', 'Яичные блюда', 'Яйца и дополнения'],
  'Каши и добавки': ['Каши и добавки', 'Каши', 'Каши и дополнения'],
  'Салаты и боулы': ['Салаты и боулы', 'Салаты и Боулы'],
  'Горячее': ['Горячее', 'Горячие блюда'],
  'Чай': ['Чай', 'Чаи классические'],
  'Авторский чай': ['Авторский чай', 'Чайные коктейли'],
  'Фреш': ['Фреш', 'Фреши'],
  'Протеиновые напитки': ['Протеиновые напитки', 'Протеиновые коктейли'],
  'Коктейли': ['Коктейли', 'Авторские коктейли', 'Классические коктейли', 'Коктейли безалкогольные'],
  'Игристое вино': ['Игристое вино', 'Вино игристое'],
  'Белое вино': ['Белое вино', 'Вино белое'],
  'Красное вино': ['Красное вино', 'Вино красное'],
  'Розовое вино': ['Розовое вино', 'Вино розовое'],
  'Безалкогольное вино': ['Безалкогольное вино', 'Вино безалкогольное'],
};
const categoryRank = new Map(categoryOrder.flatMap((name, index) =>
  (categoryOrderAliases[name] || [name]).map((alias) => [alias.toLocaleLowerCase('ru'), index])));
function categoryRankFor(name) {
  return categoryRank.get(String(name).trim().toLocaleLowerCase('ru')) ?? categoryOrder.length;
}
async function loadMenu() {
  const response = await fetch(catalogUrl, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`iiko menu unavailable (${response.status})`);
  const catalog = await response.json();
  if (!Array.isArray(catalog.itemsGroups)) throw new Error('iiko menu has no item groups');
  const photoOverrides = await fetch('data/menu-photo-overrides.json', { cache: 'no-store' }).then((result) => {
    if (!result.ok) throw new Error('Local menu photos unavailable');
    return result.json();
  });
  const photoByName = new Map((photoOverrides.items || []).map((item) => [normalize(item.name), item.image]));
  const photoByProductId = new Map((photoOverrides.items || []).filter((item) => item.productId).map((item) => [item.productId, item.image]));
  const modifierById = new Map((catalog.modifiers || []).map((item) => [item.id, item]));
  const items = catalog.itemsGroups.flatMap((group) => (group.items || []).map((item) => {
    const price = item.sizePrices?.find((size) => size.isDefault) || item.sizePrices?.[0];
    if (!item.productId || !Number.isFinite(Number(price?.price))) return null;
    const nutrients = price.nutritions || {};
    return {
      ...item,
      image: photoByProductId.get(item.productId) || photoByName.get(normalize(item.name)) || '',
      id: item.productId,
      name: item.name,
      price: Number(price.price),
      available: item.isAvailable !== false,
      category: categoryNames[String(group.name || '').trim()] || String(group.name || '').trim(),
      weight: price.weight ? `${price.weight} гр` : item.weight ? `${item.weight} гр` : '',
      nutrition: {
        protein: nutrients.proteins,
        fat: nutrients.fats,
        carbs: nutrients.carbs,
        kcal: nutrients.energy,
      },
      nutritionBasis: price.nutritions ? (price.measureUnitType === 'MILLILITER' ? 'на 100 мл' : 'на 100 г') : '',
      modifierGroups: (item.modifierGroups || []).filter((modifierGroup) => !modifierGroup.isHidden).map((modifierGroup) => ({
        id: modifierGroup.id || '',
        name: modifierGroup.name || 'Добавки',
        restrictions: modifierGroup.restrictions || {},
        options: (modifierGroup.items || []).filter((option) => !option.isHidden).map((option) => modifierById.get(option.id)).filter((modifier) => modifier && !modifier.isHidden).map((modifier) => ({
          id: modifier.id,
          name: modifier.name,
          price: Number(modifier.sizePrices?.find((size) => size.isDefault)?.price ?? modifier.sizePrices?.[0]?.price ?? 0),
          weight: modifier.weight ? `${modifier.weight} г` : '',
        })),
      })).filter((modifierGroup) => modifierGroup.options.length),
    };
  })).filter(Boolean);
  if (!items.length) throw new Error('iiko menu is empty');
  const categories = [...new Set(items.map((item) => item.category))].sort((a, b) =>
    categoryRankFor(a) - categoryRankFor(b) || a.localeCompare(b, 'ru'));
  return { categories, items };
}
loadMenu().then((menu) => {
  state.menu = menu;
  state.category = menu.categories[0] || '';
  const available = new Set(menu.items.map((item) => item.id));
  state.cart = Object.fromEntries(Object.entries(state.cart).filter(([key]) => {
    if (!key.startsWith('cfg:')) return available.has(key);
    const [, baseId, modifierIds = ''] = key.split(':');
    const product = menu.items.find((item) => item.id === baseId);
    const allowedModifiers = new Set((product?.modifierGroups || []).flatMap((group) => group.options.map((item) => item.id)));
    return available.has(baseId) && (!modifierIds || modifierIds.split(',').every((id) => allowedModifiers.has(id)));
  }));
  state.favorites = state.favorites.filter((id) => available.has(id));
  save();
  render();
  window.setInterval(async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      const current = await fetch(catalogUrl, { headers: { accept: 'application/json' } });
      if (!current.ok) return;
      const latest = await current.json();
      const availability = new Map((latest.itemsGroups || []).flatMap((group) => (group.items || []).map((item) => [item.productId, item.isAvailable !== false])));
      state.menu.items = state.menu.items.map((item) => availability.has(item.id) ? { ...item, available: availability.get(item.id) } : item);
      const route = location.hash.slice(1);
      if (['menu', 'cart', 'favorites'].includes(route)) render();
    } catch (error) {
      console.warn('Unable to refresh iiko availability', error);
    }
  }, 60000);
}).catch((error) => {
  console.error('Unable to load current iiko menu', error);
  view.innerHTML = '<div class="empty"><h2>Не удалось загрузить меню</h2><p>Меню iiko временно недоступно. Попробуйте обновить страницу или позвоните в кафе.</p></div>';
});

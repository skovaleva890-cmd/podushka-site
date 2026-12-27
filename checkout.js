// Food order form. Contact details stay in memory until the guest submits the request.
const orderApiUrl = 'https://podushka-orders.skovaleva890.workers.dev/orders';
const mealCategories = new Set([
  'Завтраки', 'Салаты и боулы', 'Супы', 'Горячее', 'Паста', 'Фастфуд', 'Закуски',
  'Десерты', 'Яичные блюда', 'Каши', 'Полуфабрикаты', 'Кофе', 'Чай', 'Смузи',
  'Милкшейки', 'Лимонады', 'Дополнения', 'Каши и дополнения',
  'Модификаторы для горячих блюд', 'Яйца и дополнения',
]);
const seasonalFood = new Set(['654274471653', '765233109533', '840630366563', '608884940513', '514254327443', '161958372323']);
const supported = item => mealCategories.has(item.category) || seasonalFood.has(item.id);
const mealOnly = rows => rows.length && rows.every(({product}) => supported(product) && product.available !== false);

const venues = {
  pickup: ['Самовывоз', 'Забрать в «Подушке» · Депутатская, 74Б, 2 этаж'],
  dinein: ['Поесть в кафе', '«Подушка» · Депутатская, 74Б, 2 этаж. Заявка не бронирует столик.'],
};
const draft = {mode: 'pickup', timing: 'soon', guests: '2'};
const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Irkutsk', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const local = ms => {
  const {year, month, day, hour, minute} = Object.fromEntries(
    clock.formatToParts(ms).map(part => [part.type, part.value])
  );
  return [`${year}-${month}-${day}`, `${hour}:${minute}`];
};
const first = '09:00', last = '23:00';
const closedMessage = 'Сейчас кафе закрыто. Заказы принимаем с 08:30 до 23:00 по Иркутску.';
const ordersOpen = (now = Date.now()) => {
  const [, time] = local(now);
  return time >= '08:30' && time < '23:00';
};
export function earliest(now = Date.now()) {
  const [today] = local(now);
  const step = 5 * 60000;
  let [date, time] = local(Math.ceil((now + 30 * 60000) / step) * step);
  if (time > last) {
    date = new Date(Date.parse(date + 'T00:00:00Z') + 86400000).toISOString().slice(0,10);
    time = first;
  }
  return {today, date, time: time < first ? first : time};
}
function dayLabel(date, today) {
  const offset = (Date.parse(date) - Date.parse(today)) / 86400000;
  if (offset === 0) return 'Сегодня';
  if (offset === 1) return 'Завтра';
  return new Date(date).toLocaleDateString('ru-RU', {timeZone:'UTC', day:'numeric', month:'long', year:'numeric'});
}

export function mealCheckout({view, rows, esc, money, icon, change}) {
  const allowed = mealOnly(rows);
  const unavailable = rows.some(({product}) => product.available === false);
  const total = money(rows.reduce((sum, row) => sum + row.unitPrice * row.quantity, 0));
  const dish = ({product, modifiers, unitPrice, quantity, key}, review = false) => {
    const title = esc(product.name);
    const extras = modifiers.map(m => esc(m.optionLabel || m.name)).join(', ');
    return `<li>
      <div class="meal-name">${title}${extras ? `<small>+ ${extras}</small>` : ''}
      <small>${quantity} × ${money(unitPrice)}</small>
      ${product.available === false ? '<small class="unsupported">Блюдо отсутствует в продаже</small>' : ''}
      ${!supported(product) ? '<small class="unsupported">Недоступно для заявки</small>' : ''}</div>
      <strong>${money(unitPrice * quantity)}</strong>
      ${review ? '' : `<div class="meal-controls" data-line="${esc(key)}">
        ${allowed ? `<button type="button" data-delta="-1" aria-label="Уменьшить количество для ${title}" ${quantity===1?'disabled':''}>−</button>
        <span>${quantity}</span><button type="button" data-delta="1" aria-label="Увеличить количество для ${title}" ${quantity>=99?'disabled':''}>+</button>` : ''}
        <button type="button" class="erase" data-delta="0" aria-label="Убрать из корзины ${title}">Убрать</button>
      </div>`}
    </li>`;
  };
  const sum = `<div class="cart-total"><span>Итого</span><strong>${total}</strong></div>`;
  const panel = document.createElement('div');
  panel.className = 'meal-checkout';
  panel.innerHTML = `<section class="meal-card meal-summary">
      <div class="meal-top"><h2>Ваш выбор</h2><a href="#menu">В меню ${icon('next')}</a></div>
      <ul>${rows.map(row => dish(row)).join('')}</ul>${sum}
    </section>
    ${!allowed ? `<p class="meal-card" role="status">${unavailable ? 'В корзине есть блюдо, отсутствующее в продаже. Уберите его, чтобы продолжить.' : 'В этой форме доступны только блюда и безалкогольные напитки из основных разделов меню. Уберите неподдерживаемые позиции, чтобы продолжить.'}</p>` : `
    <form class="meal-card meal-form" id="order-form">
      <div class="meal-top"><h2>Оформление</h2></div>
      <fieldset><legend>Как вам удобно?</legend>
        <div class="meal-tabs">${Object.entries(venues).map(([id,[label]]) =>
          `<label><input type="radio" name="mode" value="${id}" data-mode="${id}"><span>${label}</span></label>`
        ).join('')}</div>
        <p class="venue-hint">${icon('pin')}<span></span></p>
        <div class="meal-pair" data-seating hidden>
          <label>Количество гостей<input type="number" name="guests" inputmode="numeric" min="1" required></label>
        </div>
      </fieldset>
      <fieldset><legend>К какому времени?</legend>
        <div class="meal-times">
          <label><input type="radio" name="timing" value="soon"><span>Как можно скорее<small data-soon></small></span></label>
          <label><input type="radio" name="timing" value="later"><span>Ко времени<small>Выбрать дату и время</small></span></label>
        </div>
        <div class="meal-pair" data-schedule hidden>
          <label>Дата<input type="date" name="date" id="order-date" required></label>
          <label>Время<input type="time" name="time" id="order-time" step="300" max="${last}" required></label>
        </div>
        <p class="meal-help" id="order-time-help"></p>
      </fieldset>
      <fieldset><legend>Контакты</legend>
        <div class="meal-pair">
          <label>Имя<input name="name" autocomplete="given-name" placeholder="Ваше имя" required maxlength="80"></label>
          <label>Телефон<input type="tel" inputmode="tel" name="phone" autocomplete="tel" placeholder="+7 000 000-00-00" required maxlength="26"></label>
        </div>
        <label class="meal-note">Комментарий <small>по желанию</small>
          <textarea name="comment" rows="2" maxlength="500" placeholder="Например, соус отдельно"></textarea>
        </label>
      </fieldset>
      <p class="meal-help" role="status" data-opening-hours hidden>${closedMessage}</p>
      <button type="submit" class="submit" data-review-order>Проверить заявку · ${total}</button>
    </form>
    <dialog class="modifier-dialog meal-review" aria-labelledby="review-title"></dialog>`}`;
  view.append(panel);
  panel.querySelector('.meal-summary').addEventListener('click', event => {
    const button = event.target.closest('[data-delta]');
    if (!button) return;
    const key = button.closest('[data-line]').dataset.line;
    const delta = Number(button.dataset.delta);
    if (delta && !allowed) return;
    change(key, delta);
    const controls = [...view.querySelectorAll('[data-line]')].find(line => line.dataset.line === key);
    const focus = controls?.querySelector(`[data-delta="${delta}"]:enabled`) || controls?.querySelector('button:enabled');
    focus?.focus({preventScroll:true});
  });
  if (!allowed) return;

  const form = panel.querySelector('form');
  const field = key => form.elements.namedItem(key);
  const dialog = panel.querySelector('dialog');
  for (const [key,value] of Object.entries(draft)) field(key).value = value;
  function refreshMode() {
    const mode = field('mode').value;
    form.querySelector('.venue-hint span').textContent = venues[mode][1];
    form.querySelector('[data-seating]').hidden = field('guests').disabled = mode === 'pickup';
  }
  const date = field('date'), time = field('time');
  const openingHours = form.querySelector('[data-opening-hours]');
  const reviewButton = form.querySelector('[data-review-order]');
  function refreshOpeningHours() {
    const open = ordersOpen();
    openingHours.hidden = open;
    reviewButton.disabled = !open;
    return open;
  }
  function refreshTime() {
    const next = earliest();
    const soon = field('timing').value === 'soon';
    form.querySelector('[data-soon]').textContent = dayLabel(next.date, next.today) + ' · ' + next.time;
    form.querySelector('[data-schedule]').hidden = date.disabled = time.disabled = soon;
    date.min = next.date;
    if (draft.date === undefined) date.value = next.date;
    time.min = date.value === next.date ? next.time : first;
    if (draft.time === undefined) time.value = time.min;
    date.setCustomValidity(!date.value || date.value < next.date ? 'Выберите доступную дату.' : '');
    time.setCustomValidity(time.value < time.min || time.value > last
      ? `Выберите время с ${time.min} до ${last} по Иркутску.`
      : time.validity.stepMismatch ? 'Укажите время с шагом в 5 минут.' : '');
    form.querySelector('#order-time-help').textContent = soon
      ? 'От 30 минут на приготовление · Время иркутское'
      : `Иркутск · с ${time.min} до ${last}, шаг 5 минут. На приготовление нужно минимум 30 минут.`;
    return soon ? next : {date: date.value, time: time.value, today: next.today};
  }
  refreshMode();
  refreshTime();
  refreshOpeningHours();
  const openingHoursTimer = window.setInterval(() => {
    if (!form.isConnected) window.clearInterval(openingHoursTimer);
    else refreshOpeningHours();
  }, 30_000);
  const stopOpeningHoursTimer = () => window.clearInterval(openingHoursTimer);
  window.addEventListener('hashchange', stopOpeningHoursTimer, {once:true});
  function remember(event) {
    const el = event.target;
    if (!el.name) return;
    draft[el.name] = el.value;
    if (el.name === 'mode') refreshMode();
    if (['date','time','timing'].includes(el.name)) refreshTime();
    if (el.name === 'phone' || el.name === 'name') el.setCustomValidity('');
  }
  form.addEventListener('input', remember);
  form.addEventListener('change', remember);
  form.addEventListener('focusin', () => {
    if (field('timing').value === 'soon') refreshTime();
  });
  form.noValidate = true;
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!refreshOpeningHours()) return;
    const slot = refreshTime();
    const mode = field('mode').value;
    const guest = field('name').value.trim(), phone = field('phone').value.trim();
    const digits = phone.replace(/\D/g,'');
    field('name').setCustomValidity(guest ? '' : 'Укажите имя.');
    field('phone').setCustomValidity(/^\+?[\d\s()\-]+$/.test(phone) && /^\d{10,15}$/.test(digits)
      ? '' : 'Проверьте номер телефона с кодом города или оператора.');
    if (!form.reportValidity() || !mealOnly(rows)) return;
    const info = [
      ['Получение', venues[mode][0]],
      ...(mode === 'dinein' ? [['Гостей', field('guests').value]] : []),
      ['Ко времени', dayLabel(slot.date, slot.today) + ', ' + slot.time + ' · Иркутск'],
      ['Имя', guest], ['Телефон', phone], ['Комментарий', field('comment').value.trim()]
    ];
    dialog.innerHTML = `<div class="modifier-form">
      <button type="button" class="modifier-close" aria-label="Закрыть">×</button>
      <p class="modifier-eyebrow">Оформление</p><h2 id="review-title">Проверьте заявку</h2>
      <dl>${info.filter(([,v])=>v).map(([label,v])=>`<div><dt>${label}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <ul>${rows.map(row => dish(row, true)).join('')}</ul>${sum}
      <p class="meal-help" role="status" data-send-status>После отправки мы свяжемся с вами в течение 5 минут, чтобы подтвердить заказ.</p>
      <button type="button" class="submit" data-send-order>Отправить заявку · ${total}</button>
    </div>`;
    dialog.querySelector('.modifier-close').onclick = () => dialog.close();
    dialog.querySelector('[data-send-order]').onclick = async () => {
      const button = dialog.querySelector('[data-send-order]');
      const status = dialog.querySelector('[data-send-status]');
      if (!refreshOpeningHours()) {
        status.textContent = closedMessage;
        button.disabled = true;
        return;
      }
      button.disabled = true;
      status.textContent = 'Отправляем заявку…';
      const payload = {
        mode, guests: mode === 'dinein' ? Number(field('guests').value) : undefined,
        slot: { timing: field('timing').value, date: slot.date, time: slot.time },
        name: guest, phone, comment: field('comment').value.trim(),
        items: rows.map(({product, modifiers, quantity}) => ({
          id: product.id, name: product.name, quantity,
          modifiers: modifiers.map(item => ({id: item.id, name: item.optionLabel || item.name})),
        })),
      };
      try {
        const reply = await fetch(orderApiUrl, {
          method: 'POST', headers: {'content-type': 'application/json'},
          body: JSON.stringify(payload),
        });
        const result = await reply.json().catch(() => ({}));
        if (!reply.ok || !result.ok) throw new Error(result.error || 'Не удалось отправить заявку. Позвоните в кафе: +7 (3952) 611-200.');
        dialog.querySelector('.modifier-form').innerHTML = `<button type="button" class="modifier-close" aria-label="Закрыть">×</button>
          <div class="meal-confirmation" role="status" aria-live="polite">
            <h2 id="review-title">Ваш заказ принят</h2>
            <p>В течение 5 минут мы свяжемся с вами, чтобы подтвердить заказ.</p>
            <p>Если у вас возникли вопросы или вы оформили заказ по ошибке, позвоните нам: <a href="tel:+73952611200">+7 (3952) 611-200</a>.</p>
          </div>`;
        dialog.querySelector('.modifier-close').onclick = () => dialog.close();
      } catch (error) {
        status.textContent = error.message || 'Не удалось отправить заявку. Позвоните в кафе: +7 (3952) 611-200.';
        button.disabled = false;
      }
    };
    dialog.showModal();
  });
}

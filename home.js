const heroPhotos = [
  ['hero-01', 'Интерьер кафе «Подушка» с видом на окна'],
  ['hero-02', 'Бариста наливает молоко в кофе'],
  ['hero-03', 'Мягкий диван и зелёные растения в кафе «Подушка»'],
  ['hero-04', 'Зал кафе «Подушка» у окна'],
  ['hero-05', 'Блюда кафе «Подушка» на деревянном столе'],
];
const galleryPhotos = [
  ['home-02', 'Бариста готовит кофе в «Подушке»'],
  ['home-03', 'Подача блюд за столом в «Подушке»'],
  ['home-04', 'Завтрак в кафе «Подушка»'],
  ['home-05', 'Интерьер кафе «Подушка» у окна'],
];
export const cafeHours = 'Ежедневно · 08:30–23:00';
const booking = 'https://418328.restoplace.ws/';
const reviews = 'https://2gis.ru/irkutsk/firm/70000001027592330/tab/reviews';
export const map = 'https://yandex.ru/maps/?text=' + encodeURIComponent('Подушка, Иркутск, ул. Депутатская, 74Б');
const arrow = '<svg aria-hidden="true" class="cafe-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 20 20 4M5 4h15v15"/></svg>';
const photoPath = name => `assets/home/${name}.jpg`;
const heroPhotoURL = i => photoPath(heroPhotos[i][0]);
const galleryPhotoURL = i => photoPath(galleryPhotos[i][0]);
const number = i => String(i + 1).padStart(2, '0');

export function cafeHeader(home = false) {
  return `<header class="cafe-header cafe-width">
  <a class="cafe-brand" href="#home" aria-label="На главную">
    <img src="assets/home/wordmark.svg" width="154" height="25" alt="Подушка">
    <span>Иркутск · Городское кафе</span>
  </a>
  <nav class="cafe-links" aria-label="О кафе">
    <a href="#menu">Меню</a>
    <a href="${booking}" target="_blank" rel="noopener">Забронировать стол</a>
    ${home ? '<button type="button" data-jump="visit">Контакты</button>' : '<a href="#contact">Контакты</a>'}
  </nav>
  <a class="cafe-feedback" href="${reviews}" target="_blank" rel="noopener" aria-label="Оставить отзыв в 2ГИС">Оставить отзыв ${arrow}</a>
</header>`;
}

export function showCafe(view) {
  view.innerHTML = `
    <div class="cafe" id="home">
      <section class="cafe-hero" aria-labelledby="cafe-title" aria-roledescription="карусель">
        <picture>
          <source media="(min-width: 801px)" srcset="${heroPhotoURL(0)}">
          <img class="cafe-backdrop" src="${heroPhotoURL(0)}" alt="${heroPhotos[0][1]}" fetchpriority="high">
        </picture>
        ${cafeHeader(true)}

        <div class="cafe-copy cafe-width">
          <h1 id="cafe-title">Каждое утро,<br>день и вечер</h1>
          <p>«Подушка» — городское кафе на Депутатской. У нас можно позавтракать в любое время, встретиться за обедом или собраться с друзьями на неспешный ужин.</p>
          <p>Загляните на чашку кофе и устройтесь на мягком диване у окна или среди зелени.</p>
          <a class="cafe-holiday" href="https://pdshka.ru/newyear-2027" target="_blank" rel="noopener">
            <span class="cafe-star" aria-hidden="true">✳</span>
            <span>Новогоднее меню<small>Предзаказ на 30–31 декабря</small></span>${arrow}
          </a>
        </div>

        <button type="button" class="cafe-down" data-jump="breakfast">Листайте ${arrow}</button>
        <div class="cafe-width cafe-base">
          <div class="cafe-slides" role="group" aria-label="Фото на главной">
            <span class="cafe-position" aria-live="polite">01</span>
            ${heroPhotos.map(([, alt], i) => `<button type="button" data-photo="${i}" aria-label="${alt}" aria-pressed="${i === 0}"></button>`).join('')}
            <span>${number(heroPhotos.length - 1)}</span>
          </div>
          <dl class="cafe-facts">
            <div><dt>Адрес</dt><dd><a href="${map}" target="_blank" rel="noopener">Депутатская, 74Б · 2 этаж</a></dd></div>
            <div><dt>Режим работы</dt><dd>${cafeHours}</dd></div>
            <div><dt>Телефон</dt><dd><a href="tel:+73952611200">+7 (3952) 611-200</a></dd></div>
          </dl>
        </div>
      </section>

      <section class="cafe-paper" aria-labelledby="breakfast">
        <div class="cafe-width">
          <div class="cafe-intro">
            <h2 tabindex="-1" id="breakfast">Место для ваших планов</h2>
            <p>Позавтракать, обсудить дела за обедом, поработать в спокойной обстановке, увидеться после работы или отметить важное событие — будем рады стать частью вашего дня.</p>
          </div>
          <div class="cafe-gallery" role="group" aria-label="Зал и завтраки">
            ${galleryPhotos.map(([, alt], i) => `
              <button type="button" data-enlarge="${i}" aria-label="Увеличить фото. ${alt}" aria-haspopup="dialog">
                <img src="${galleryPhotoURL(i)}" alt="${alt}" loading="lazy">${arrow}
              </button>`).join('')}
          </div>
        </div>
      </section>

      <section class="cafe-visit cafe-width" aria-labelledby="visit">
        <div>
          <h2 tabindex="-1" id="visit">Контакты</h2>
          <address>Иркутск<br>ул. Депутатская, 74Б<br>2 этаж</address>
          <a class="cafe-map" href="${map}" target="_blank" rel="noopener">Открыть на карте ${arrow}</a>
        </div>
        <dl class="cafe-lines">
          <div><dt>Режим работы</dt><dd>${cafeHours}</dd></div>
          <div><dt>Позвонить</dt><dd class="cafe-phones"><a href="tel:+73952611200">+7 (3952) 611-200</a><a href="tel:+79021743731">+7 (902) 174-37-31</a></dd></div>
          <div><dt>Бронь</dt><dd><a href="${booking}" target="_blank" rel="noopener">Забронировать стол ${arrow}</a></dd></div>
          <div><dt>Отзывы</dt><dd class="cafe-reviews">
            <a href="${reviews}" target="_blank" rel="noopener">Оставить отзыв в 2ГИС ${arrow}</a>
            <a href="https://yandex.ru/maps/org/podushka/180576774607/reviews/" target="_blank" rel="noopener">Оставить отзыв в Яндекс Картах ${arrow}</a>
            <a class="cafe-instagram" href="https://instagram.com/podushka.cafe" target="_blank" rel="noopener" aria-describedby="cafe-meta-note"><span>Instagram<sup>*</sup></span> ${arrow}</a>
          </dd></div>
          <div><dt>Бонусная карта</dt><dd><a href="#profile">Открыть профиль ${arrow}</a></dd></div>
        </dl>
        <p class="cafe-meta-note" id="cafe-meta-note">* Meta Platforms Inc. признана экстремистской организацией; её деятельность запрещена в РФ.</p>
      </section>
      <dialog class="cafe-zoom" aria-label="Просмотр фотографий">
        <button type="button" class="cafe-close" aria-label="Закрыть" autofocus>×</button>
        <img alt="">
        <div>
          <button type="button" data-step="-1" aria-label="Предыдущее фото">${arrow}</button>
          <span aria-live="polite"></span>
          <button type="button" data-step="1" aria-label="Следующее фото">${arrow}</button>
        </div>
      </dialog>
    </div>`;

  const hero = view.querySelector('.cafe-hero');
  const cover = hero.querySelector('.cafe-backdrop');
  const wideCover = hero.querySelector('source');
  const controls = hero.querySelectorAll('[data-photo]');
  const dialog = view.querySelector('.cafe-zoom');
  let current = 0;
  let enlarged = 1;

  function showPhoto(index) {
    current = (index + heroPhotos.length) % heroPhotos.length;
    cover.alt = heroPhotos[current][1];
    wideCover.srcset = heroPhotoURL(current);
    cover.src = heroPhotoURL(current);
    hero.classList.toggle('cafe-bright', current > 0);
    hero.querySelector('.cafe-position').textContent = number(current);
    controls.forEach((button, i) => button.setAttribute('aria-pressed', String(i === current)));
  }
  function enlarge(index) {
    enlarged = (index + galleryPhotos.length) % galleryPhotos.length;
    const img = dialog.querySelector('img');
    img.alt = galleryPhotos[enlarged][1];
    img.src = galleryPhotoURL(enlarged);
    dialog.querySelector('span').textContent = `${number(enlarged)} / ${number(galleryPhotos.length)}`;
  }

  view.querySelectorAll('[data-jump]').forEach(button => button.onclick = () => {
    const target = view.querySelector('#' + button.dataset.jump);
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  });
  controls.forEach((button, i) => button.onclick = () => showPhoto(i));
  view.querySelectorAll('[data-enlarge]').forEach(button => button.onclick = () => {
    enlarge(Number(button.dataset.enlarge));
    dialog.showModal();
  });
  dialog.querySelector('.cafe-close').onclick = () => dialog.close();
  dialog.querySelectorAll('[data-step]').forEach(button => button.onclick = () => enlarge(enlarged + Number(button.dataset.step)));
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  for (const [area, move] of [[hero, step => showPhoto(current + step)], [dialog, step => enlarge(enlarged + step)]]) {
    let start;
    area.onpointerdown = event => {
      if (!event.isPrimary || event.target.closest('button,a')) return;
      start = event.clientX;
      area.setPointerCapture(event.pointerId);
    };
    area.onpointercancel = () => { start = undefined; };
    area.onpointerup = event => {
      if (!event.isPrimary || start === undefined) return;
      const delta = event.clientX - start;
      start = undefined;
      if (Math.abs(delta) > 48) move(delta < 0 ? 1 : -1);
    };
    area.onkeydown = event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }
    };
  }
  window.scrollTo({top:0, behavior:'instant'});
}

import { defaultIikoItemMap } from './iiko-item-map.js';

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

function response(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...headers },
  });
}

function corsHeaders(origin, env) {
  const allowed = env.ALLOWED_ORIGIN || "https://skovaleva890-cmd.github.io";
  return origin === allowed ? {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    "vary": "Origin",
  } : {};
}

function clean(value, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validPhone(value) {
  return /^\+?[\d\s()\-]{10,26}$/.test(value) && value.replace(/\D/g, "").length >= 10;
}

function ordersOpen(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Irkutsk", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const hour = Number(parts.find(part => part.type === "hour")?.value);
  const minute = Number(parts.find(part => part.type === "minute")?.value);
  const minutes = hour * 60 + minute;
  return minutes >= 8 * 60 + 30 && minutes < 23 * 60;
}

function formatWhen(order) {
  const slot = order.slot || {};
  if (slot.timing === "soon") return "Как можно скорее";
  return `${clean(slot.date, 10)} ${clean(slot.time, 5)} · Иркутск`;
}

function telegramText(order, mappedItems) {
  const lines = [
    "🆕 Заявка с сайта «Подушка»",
    `Получение: ${order.mode === "dinein" ? "Поесть в кафе" : "Самовывоз"}`,
    "Стол в iiko: № 33",
    ...(order.mode === "dinein" ? [`Гостей: ${order.guests}`] : []),
    `Ко времени: ${formatWhen(order)}`,
    `Имя: ${order.name}`,
    `Телефон: ${order.phone}`,
    "",
    "Состав:",
    ...mappedItems.map(item => `• ${item.name} × ${item.amount}${item.modifiers.length ? ` (${item.modifiers.map(modifier => modifier.name).join(", ")})` : ""}`),
    `Итого: ${order.total} ₽`,
    ...(order.comment ? [`Комментарий: ${order.comment}`] : []),
  ];
  return lines.join("\n").slice(0, 3900);
}

async function iikoRequest(path, token, body) {
  const result = await fetch(`https://api-ru.iiko.services${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok) throw new Error(`iiko ${path} failed (${result.status})`);
  return data;
}

async function iikoToken(env) {
  const result = await fetch("https://api-ru.iiko.services/api/v2/access_token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ appId: env.IIKO_APP_ID, clientSecret: env.IIKO_CLIENT_SECRET, apiKey: env.IIKO_API_KEY }),
  });
  if (!result.ok) throw new Error(`iiko token request failed (${result.status})`);
  const { token } = await result.json();
  if (!token) throw new Error("iiko token missing");
  return token;
}

function collectStopListItems(value, items = []) {
  if (Array.isArray(value)) {
    for (const entry of value) collectStopListItems(entry, items);
  } else if (value && typeof value === "object") {
    if (typeof value.productId === "string") items.push(value);
    for (const entry of Object.values(value)) collectStopListItems(entry, items);
  }
  return items;
}

async function externalMenu(env, { includeStopList = false } = {}) {
  const token = await iikoToken(env);
  let organizationId = env.IIKO_ORGANIZATION_ID;
  if (!organizationId) {
    const organizations = await iikoRequest("/api/1/organizations", token, {});
    if (organizations.organizations?.length !== 1) throw new Error("Select an iiko organization");
    organizationId = organizations.organizations[0].id;
  }
  let externalMenuId = env.IIKO_EXTERNAL_MENU_ID;
  if (!externalMenuId) {
    const listing = await iikoRequest("/api/2/menu", token, { organizationIds: [organizationId] });
    if (listing.externalMenus?.length !== 1) throw new Error("Select an iiko external menu");
    externalMenuId = listing.externalMenus[0].id || listing.externalMenus[0].externalMenuId;
  }
  const catalog = await iikoRequest("/api/menu/v3/by_id", token, { organizationId, externalMenuId });
  if (!includeStopList) return catalog;

  const terminalGroupId = env.IIKO_TERMINAL_GROUP_ID;
  if (!terminalGroupId) throw new Error("IIKO_TERMINAL_GROUP_ID is required to read the iiko stop list");
  const cacheKey = `iiko-stop-list:v1:${organizationId}:${terminalGroupId}`;
  let stopItems = null;
  try {
    const cached = await env.BONUS_AUTH_KV?.get(cacheKey, "json");
    if (cached && Date.now() - cached.fetchedAt < 30_000 && Array.isArray(cached.items)) stopItems = cached.items;
  } catch (error) {
    console.warn("Unable to read cached iiko stop list", error.message);
  }
  if (!stopItems) {
    const stopList = await iikoRequest("/api/1/stop_lists", token, {
      organizationIds: [organizationId],
      terminalGroupsIds: [terminalGroupId],
      returnSize: true,
    });
    stopItems = collectStopListItems(stopList).filter(item => Number(item.balance ?? 0) <= 0);
    try {
      await env.BONUS_AUTH_KV?.put(cacheKey, JSON.stringify({ fetchedAt: Date.now(), items: stopItems }), { expirationTtl: 120 });
    } catch (error) {
      console.warn("Unable to cache iiko stop list", error.message);
    }
  }
  return {
    ...catalog,
    itemsGroups: (catalog.itemsGroups || []).map(group => ({
      ...group,
      items: (group.items || []).map(item => {
        const defaultPrice = item.sizePrices?.find(size => size.isDefault) || item.sizePrices?.[0];
        const sizeId = defaultPrice?.sizeId;
        const unavailable = stopItems.some(stopped => stopped.productId === item.productId && (!stopped.sizeId || stopped.sizeId === sizeId));
        return { ...item, isAvailable: !unavailable };
      }),
    })),
  };
}

async function submitToIiko(order, items, env) {
  const tokenResult = await fetch("https://api-ru.iiko.services/api/v2/access_token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      appId: env.IIKO_APP_ID,
      clientSecret: env.IIKO_CLIENT_SECRET,
      apiKey: env.IIKO_API_KEY,
    }),
  });
  if (!tokenResult.ok) throw new Error(`iiko token request failed (${tokenResult.status})`);
  const { token } = await tokenResult.json();
  if (!token) throw new Error("iiko token missing");

  const common = {
    organizationId: env.IIKO_ORGANIZATION_ID,
    terminalGroupId: env.IIKO_TERMINAL_GROUP_ID,
    order: {
      phone: order.phone,
      customer: { type: "one-time", name: order.name },
      checkStopList: true,
      items: items.map(({ productId, amount, price, modifiers }) => ({
        type: "Product", productId, amount, price,
        ...(modifiers.length ? { modifiers: modifiers.map(({ productId, productGroupId, price }) => ({ productId, productGroupId, price, amount: 1 })) } : {}),
      })),
      comment: [
        order.mode === "dinein" ? `Поесть в кафе · гостей: ${order.guests}` : "Самовывоз",
        `Ко времени: ${formatWhen(order)}`,
        order.comment,
      ].filter(Boolean).join("\n").slice(0, 500),
      sourceKey: env.SOURCE_KEY || "podushka-website",
    },
  };

  // Both pickup and dine-in requests are routed to the designated iiko table.
  // The fulfillment mode is preserved in the order comment and Telegram message.
  if (!env.IIKO_DINEIN_TABLE_IDS) throw new Error("iiko dine-in table IDs are not configured");
  let tableIds;
  try { tableIds = JSON.parse(env.IIKO_DINEIN_TABLE_IDS); } catch { throw new Error("Invalid iiko table IDs configuration"); }
  if (!Array.isArray(tableIds) || tableIds.length !== 1 || typeof tableIds[0] !== "string" || !tableIds[0].trim()) {
    throw new Error("Configure the single iiko table ID for table 33");
  }
  return iikoRequest("/api/1/order/create", token, {
    organizationId: env.IIKO_ORGANIZATION_ID,
    terminalGroupId: env.IIKO_TERMINAL_GROUP_ID,
    order: {
      ...common.order,
      tableIds,
      orderServiceType: "Common",
    },
  });
}

async function sendTelegram(order, items, env) {
  const result = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text: telegramText(order, items),
      disable_web_page_preview: true,
    }),
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok || !data.ok) throw new Error(`Telegram send failed (${result.status})`);
  return data.result?.message_id;
}

async function normalizeOrder(body, env) {
  const name = clean(body?.name, 80);
  const phone = clean(body?.phone, 26);
  const mode = body?.mode;
  const rows = body?.items;
  if (!name || !validPhone(phone)) throw new Error("Укажите имя и проверьте телефон.");
  if (!['pickup', 'dinein'].includes(mode)) throw new Error("Выберите способ получения.");
  if (mode === "dinein" && (!Number.isInteger(Number(body.guests)) || Number(body.guests) < 1 || Number(body.guests) > 30)) {
    throw new Error("Проверьте количество гостей.");
  }
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 50) throw new Error("Проверьте состав заявки.");
  let idMap;
  try { idMap = { ...JSON.parse(env.IIKO_ITEM_MAP || "{}"), ...defaultIikoItemMap }; }
  catch { throw new Error("Invalid iiko item mapping configuration"); }
  const catalog = await externalMenu(env);
  const liveItems = new Map((catalog.itemsGroups || []).flatMap(group => (group.items || []).map(item => {
    const size = item.sizePrices?.find(value => value.isDefault) || item.sizePrices?.[0];
    return size && item.productId ? [[item.productId, { name: item.name, price: Number(size.price), modifierGroups: item.modifierGroups || [] }]] : [];
  })));
  const liveModifiers = new Map((catalog.modifiers || []).map(modifier => {
    const size = modifier.sizePrices?.find(value => value.isDefault) || modifier.sizePrices?.[0];
    return [modifier.id, { name: modifier.name, price: Number(size?.price || 0) }];
  }));
  const items = rows.map(row => {
    const sourceId = clean(row?.id, 80);
    const mapping = idMap[sourceId];
    const productId = liveItems.has(sourceId) ? sourceId : mapping?.productId;
    const liveProduct = liveItems.get(productId);
    const amount = Number(row?.quantity);
    if (!productId || !Number.isInteger(amount) || amount < 1 || amount > 99) throw new Error("В заявке есть позиция без настройки iiko.");
    if (!liveProduct) throw new Error("Блюдо больше не доступно в меню iiko. Обновите страницу.");
    const price = liveProduct.price;
    const rawModifiers = row?.modifiers || [];
    if (!Array.isArray(rawModifiers) || rawModifiers.length > 20) throw new Error("Проверьте добавки к блюду.");
    const modifiers = rawModifiers.map(value => {
      const modifierId = clean(value?.id, 80);
      const group = liveProduct.modifierGroups.find(candidate => (candidate.items || []).some(option => option.id === modifierId));
      const liveModifier = liveModifiers.get(modifierId);
      if (!group || !liveModifier) throw new Error("Добавка больше не доступна для этого блюда. Обновите страницу.");
      if (!group.id) throw new Error(`В iiko для группы «${clean(group.name, 100)}» не передан ID. Эту добавку пока нельзя отправить в заказ.`);
      return {
        productId: modifierId,
        productGroupId: group.id,
        price: liveModifier.price,
        name: liveModifier.name,
      };
    });
    for (const group of liveProduct.modifierGroups) {
      const selectedCount = modifiers.filter(modifier => modifier.productGroupId === group.id).length;
      const minimum = Number(group.restrictions?.minQuantity || 0);
      const maximum = Number(group.restrictions?.maxQuantity || 99);
      if (selectedCount < minimum || selectedCount > maximum) throw new Error(`Проверьте выбор в группе «${clean(group.name, 100)}».`);
    }
    return { productId, amount, name: liveProduct.name, price, modifiers };
  });
  if (items.some(item => !Number.isSafeInteger(item.price) || item.price < 0 || item.modifiers.some(modifier => modifier.price < 0))) throw new Error("У позиции не настроена цена.");
  const total = items.reduce((sum, item) => sum + (item.price + item.modifiers.reduce((extra, modifier) => extra + modifier.price, 0)) * item.amount, 0);
  if (!Number.isSafeInteger(total) || total > 1000000) throw new Error("Проверьте сумму заявки.");
  const slot = body.slot || {};
  if (slot.timing !== "soon" && (!/^\d{4}-\d{2}-\d{2}$/.test(slot.date || "") || !/^\d{2}:\d{2}$/.test(slot.time || ""))) {
    throw new Error("Проверьте дату и время.");
  }
  return {
    order: {
      name, phone, mode,
      guests: mode === "dinein" ? Number(body.guests) : undefined,
      slot: { timing: slot.timing === "soon" ? "soon" : "later", date: clean(slot.date, 10), time: clean(slot.time, 5) },
      comment: clean(body.comment, 500), total,
    },
    items,
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin") || "";
    const cors = corsHeaders(origin, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (origin && Object.keys(cors).length === 0) return response({ error: "Origin is not allowed" }, 403);
    if (request.method === "GET" && new URL(request.url).pathname === "/health") {
      return response({ status: "ok", service: "podushka-orders" }, 200, cors);
    }
    if (request.method === "GET" && new URL(request.url).pathname === "/catalog") {
      try {
        const catalog = await externalMenu(env, { includeStopList: true });
        return response(catalog, 200, { ...cors, "cache-control": "public, max-age=30" });
      } catch (error) {
        console.error("Catalog sync failed", error.message);
        const detail = /^(Select an iiko|iiko .* failed \(\d+\)|iiko token missing)$/.test(error.message)
          ? error.message : "Не удалось получить меню iiko.";
        return response({ error: detail }, 502, cors);
      }
    }
    if (request.method !== "POST" || new URL(request.url).pathname !== "/orders") {
      return response({ error: "Not found" }, 404, cors);
    }
    if (!ordersOpen()) {
      return response({ error: "Сейчас кафе закрыто. Заказы принимаем с 08:30 до 23:00 по Иркутску." }, 409, cors);
    }
    let order, items;
    try { ({ order, items } = await normalizeOrder(await request.json(), env)); }
    catch (error) { return response({ error: error.message || "Некорректная заявка." }, 400, cors); }

    try {
      const iiko = await submitToIiko(order, items, env);
      if (iiko.creationStatus === "Error") throw new Error("iiko rejected order creation");
      const messageId = await sendTelegram(order, items, env);
      return response({ ok: true, iikoOrderId: iiko.id || null, iikoStatus: iiko.creationStatus || "InProgress", telegramMessageId: messageId || null }, 202, cors);
    } catch (error) {
      // Avoid logging or returning customer data or secret-bearing upstream responses.
      console.error("Order forwarding failed", error.message);
      return response({ error: "Не удалось передать заявку. Позвоните в кафе: +7 (3952) 611-200." }, 502, cors);
    }
  },
};

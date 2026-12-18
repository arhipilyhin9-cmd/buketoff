// Правила заказа BuketOff (P05, P12, R06-R08): чистые функции без DOM.
// В браузере - window.OrderCore, в node - module.exports (tests/order.test.cjs).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OrderCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var NB = ' '; // обычный пробел: текст заявки копируется и сверяется как есть, перенос запрещён стилями
  var LEAD_DAYS = 3;
  var WA = 'https://wa.me/79236391032';
  var PICKUP = 'ул. Орджоникидзе, 33';
  var URGENT = 'Срочный заказ - обсудим возможность';
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NB + '₽'; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function addDays(isoDate, n) { var d = parse(isoDate); d.setDate(d.getDate() + n); return iso(d); }
  function today(now) { return iso(now || new Date()); }
  // P12: по умолчанию сегодня + 3 дня
  function defaultDate(todayIso) { return addDays(todayIso, LEAD_DAYS); }
  // раньше чем через 3 дня - срочный
  function isUrgent(dateIso, todayIso) { return !!dateIso && dateIso < addDays(todayIso, LEAD_DAYS); }
  function dateText(dateIso) { if (!dateIso) return ''; var d = parse(dateIso); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ', ' + WD[d.getDay()]; }

  // P05: в заказе набора только допы, названные в его описании (список считает сборка: product.ad)
  function allowedAddons(product, ADDONS) {
    var ids = (product && product.ad) || [];
    return ADDONS.filter(function (a) { return ids.indexOf(a.id) >= 0; });
  }
  function basePrice(product, variant) {
    if (product && product.v && product.v[variant]) return product.v[variant].p;
    return product ? product.p : 0;
  }
  // сумма = набор + выбранные допы из разрешённых, доставка не считается
  function total(product, chosen, ADDONS, variant) {
    var sum = basePrice(product, variant);
    allowedAddons(product, ADDONS).forEach(function (a) { if (chosen && chosen.indexOf(a.id) >= 0) sum += a.price; });
    return sum;
  }
  // крафт пакеты 25x25 и 30x30 - один из двух
  function toggleAddon(chosen, id, on, ADDONS) {
    var a = ADDONS.filter(function (x) { return x.id === id; })[0];
    var res = (chosen || []).filter(function (x) { return x !== id; });
    if (on) {
      if (a && a.group) res = res.filter(function (x) { var y = ADDONS.filter(function (z) { return z.id === x; })[0]; return !y || y.group !== a.group; });
      res.push(id);
    }
    return res;
  }

  function compose(S, product, ADDONS, todayIso) {
    if (!product) return null;
    var base = basePrice(product, S.variant);
    var name = product.t + (product.v && product.v[S.variant] ? ', ' + product.v[S.variant].l : '');
    var chosen = allowedAddons(product, ADDONS).filter(function (a) { return (S.addons || []).indexOf(a.id) >= 0; });
    var sum = total(product, S.addons, ADDONS, S.variant);
    var delivery = S.recv !== 'pickup';
    var urgent = isUrgent(S.date, todayIso);
    var L = ['Здравствуйте! Хочу заказать в BuketOff:'];
    L.push('Набор: ' + name + ' - ' + fmt(base));
    if (chosen.length) L.push('Допы: ' + chosen.map(function (a) { return a.name.charAt(0).toLowerCase() + a.name.slice(1) + ' ' + fmt(a.price); }).join(', '));
    L.push('Итого: ' + fmt(sum) + (delivery ? ' + доставка (стоимость подтвердите, пожалуйста)' : ''));
    L.push(delivery ? 'Получение: доставка, адрес: ' + (S.addr || 'напишу в ответ') : 'Получение: самовывоз, ' + PICKUP);
    L.push('Дата: ' + (dateText(S.date) || 'обсудим'));
    L.push('Время: ' + (S.time || 'обсудим'));
    if (urgent) L.push(URGENT);
    if (S.name) L.push('Имя: ' + S.name);
    if (S.phone) L.push('Телефон получателя: ' + S.phone);
    if (S.card) L.push('Текст открытки или топпера: ' + S.card);
    if (S.com) L.push('Комментарий: ' + S.com);
    var text = L.join('\n');
    return {
      text: text, sum: sum, total: fmt(sum), urgent: urgent,
      extra: delivery ? '+ доставка, стоимость подтвердим, зависит от района' : 'самовывоз, ' + PICKUP,
      wa: WA + '?text=' + encodeURIComponent(text)
    };
  }

  return { fmt: fmt, iso: iso, addDays: addDays, today: today, defaultDate: defaultDate, isUrgent: isUrgent, dateText: dateText,
    allowedAddons: allowedAddons, total: total, toggleAddon: toggleAddon, compose: compose, URGENT: URGENT, WA: WA, PICKUP: PICKUP, LEAD_DAYS: LEAD_DAYS };
});

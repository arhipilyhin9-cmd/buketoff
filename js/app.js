// BuketOff - демо. Без внешних запросов: заявка собирается в браузере и открывается в WhatsApp у покупателя.
(function () {
  'use strict';
  var C = window.OrderCore;

  /* крупный шрифт в системе телефона: раскладка подстраивается по фактическому размеру текста (база body 16px) */
  function textScale() {
    var r = parseFloat(getComputedStyle(document.body).fontSize) / 16, h = document.documentElement.classList;
    h.toggle('tx-l', r >= 1.2); h.toggle('tx-xl', r >= 1.7);
  }
  textScale(); window.addEventListener('resize', textScale);
  var D = JSON.parse(document.getElementById('data').textContent);
  var P = D.p, ADD = D.addons;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TODAY = C.today();

  /* ---------- состояние заказа (сохраняется между открытиями и страницами) ---------- */
  var KEY = 'buketoff-order';
  var S = { pid: null, variant: 0, addons: [], card: '', recv: 'delivery', addr: '', date: C.defaultDate(TODAY), time: '', name: '', phone: '', com: '' };
  try {
    var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (saved && P[saved.pid]) { for (var k in S) if (k in saved) S[k] = saved[k]; }
  } catch (e) {}
  if (S.date && S.date < TODAY) S.date = C.defaultDate(TODAY);
  function store() { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  var dlg = $('#zakaz-dlg'), panel = dlg && $('[data-order-panel]', dlg);
  // после обновления страницы окно закрыто: запись истории окна больше не нужна
  try { if (history.state && history.state.dlg) history.replaceState(null, ''); } catch (e) {}

  function renderAddons() {
    var p = P[S.pid], box = $('[data-addons]', panel);
    var list = C.allowedAddons(p, ADD);
    S.addons = (S.addons || []).filter(function (id) { return list.some(function (a) { return a.id === id; }); });
    box.innerHTML = '';
    list.forEach(function (a) {
      var lab = document.createElement('label');
      lab.className = 'opt'; lab.setAttribute('data-addon', a.id);
      var inp = document.createElement('input'); inp.type = 'checkbox'; inp.value = a.id;
      var n = document.createElement('span'); n.className = 'o-n'; n.textContent = a.name;
      var pr = document.createElement('span'); pr.className = 'o-p'; pr.textContent = '+' + C.fmt(a.price);
      lab.appendChild(inp); lab.appendChild(n); lab.appendChild(pr); box.appendChild(lab);
    });
    $('[data-addons-none]', panel).hidden = list.length > 0;
    var vf = $('[data-var-f]', panel), vs = $('[data-var]', panel);
    vf.hidden = !p.v;
    if (p.v) {
      vs.innerHTML = '';
      p.v.forEach(function (v, i) { var o = document.createElement('option'); o.value = i; o.textContent = v.l + ' - ' + C.fmt(v.p); vs.appendChild(o); });
      if (!p.v[S.variant]) S.variant = 0;
    } else S.variant = 0;
  }

  function paint() {
    var p = P[S.pid]; if (!p || !panel) return;
    var pick = $('[data-pick]', panel), im = $('img', pick);
    im.src = D.img + S.pid + '-360.jpg'; im.alt = p.t;
    $('[data-pick-t]', pick).textContent = p.t;
    $('[data-pick-p]', pick).textContent = p.v ? C.fmt(p.v[S.variant].p) : (p.show || C.fmt(p.p));
    $('[data-pick-n]', pick).textContent = p.n || '';
    $$('[data-addon]', panel).forEach(function (lab) {
      var on = S.addons.indexOf(lab.getAttribute('data-addon')) >= 0;
      $('input', lab).checked = on; lab.classList.toggle('on', on);
    });
    var vs = $('[data-var]', panel); if (p.v) vs.value = String(S.variant);
    var needText = S.addons.indexOf('otkrytka') >= 0 || S.addons.indexOf('topper') >= 0;
    $('[data-cardtext-f]', panel).hidden = !needText;
    $$('input[name="recv"]', panel).forEach(function (r) { r.checked = r.value === S.recv; });
    $('[data-addr-f]', panel).hidden = S.recv !== 'delivery';
    $('[data-recv-note]', panel).textContent = S.recv === 'delivery' ? 'Курьеры такси, стоимость подтвердим, зависит от района.' : 'Самовывоз: ' + C.PICKUP + '.';
    ['card', 'addr', 'date', 'time', 'name', 'phone', 'com'].forEach(function (f) {
      var el = $('[data-f="' + f + '"]', panel); if (el && el !== document.activeElement) el.value = S[f] || '';
    });
    var c = C.compose(S, p, ADD, TODAY);
    $('[data-urgent]', panel).hidden = !c.urgent;
    $('textarea[data-msg]', panel).value = c.text; grow();
    $('[data-total]', panel).textContent = c.total;
    $('[data-extra]', panel).textContent = c.extra;
    $('a[data-send="wa"]', panel).href = c.wa;
    var now = $('[data-now]');
    if (now) { now.hidden = false; $('[data-now-t]', now).textContent = p.t; $('[data-now-p]', now).textContent = c.total; }
    store();
  }

  function grow() {
    var ta = panel && $('textarea[data-msg]', panel); if (!ta || !ta.offsetParent) return;
    ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px';
  }
  window.addEventListener('resize', grow);

  /* п.3: последний адрес каталога (фильтры, "Показать ещё") и позиция прокрутки */
  var KAT = 'buketoff-kat', kat = document.getElementById('k-grid');
  function katGet() { try { return JSON.parse(sessionStorage.getItem(KAT) || 'null'); } catch (e) { return null; } }
  function katSave() { if (!kat) return; try { sessionStorage.setItem(KAT, JSON.stringify({ u: location.pathname + location.search, y: Math.round(window.scrollY) })); } catch (e) {} }
  function otherHref() { var k = katGet(), a = panel && $('[data-other]', panel); if (a && k && k.u) a.href = k.u; }

  function copyText(text) {
    var toast = $('[data-toast]', panel);
    function ok() { toast.textContent = 'Текст заявки скопирован. Вставьте его в сообщение.'; }
    function legacy() {
      var ta = $('textarea[data-msg]', panel); ta.removeAttribute('readonly'); ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast.textContent = 'Скопируйте текст из поля выше вручную.'; }
      ta.setAttribute('readonly', '');
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, legacy); else legacy();
  }

  function openOrder(pid) {
    if (!P[pid] || !dlg) return;
    if (S.pid !== pid) { S.pid = pid; S.variant = 0; }
    renderAddons(); paint();
    $('[data-toast]', panel).textContent = '';
    if (!dlg.open) {
      katSave(); otherHref();
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      try { if (!(history.state && history.state.dlg)) history.pushState({ dlg: 1 }, ''); } catch (e) {}
    }
    grow();
    dlg.scrollTop = 0;
    $('[data-close]', dlg).focus({ preventScroll: true });
  }

  if (panel) {
    var dateIn = $('[data-f="date"]', panel); dateIn.min = TODAY;
    panel.addEventListener('change', function (e) {
      var t = e.target, lab = t.closest('[data-addon]');
      if (lab) S.addons = C.toggleAddon(S.addons, lab.getAttribute('data-addon'), t.checked, ADD);
      if (t.hasAttribute('data-var')) S.variant = +t.value;
      if (t.name === 'recv') S.recv = t.value;
      if (t.dataset.f) S[t.dataset.f] = t.value.trim();
      paint();
    });
    panel.addEventListener('input', function (e) { var t = e.target; if (t.dataset.f && t.type !== 'date') { S[t.dataset.f] = t.value.trim(); paint(); } });
    $('a[data-send="vk"]', panel).addEventListener('click', function () { copyText(C.compose(S, P[S.pid], ADD, TODAY).text); });
    $('[data-copy]', panel).addEventListener('click', function () { copyText(C.compose(S, P[S.pid], ADD, TODAY).text); });
    $('[data-close]', panel).addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    var byBack = false;
    window.addEventListener('popstate', function () { if (dlg.open) { byBack = true; dlg.close(); } });
    dlg.addEventListener('close', function () {
      if (!byBack && history.state && history.state.dlg) history.back();
      byBack = false;
    });
    $('[data-other]', panel).addEventListener('click', function (e) {
      if (kat) { e.preventDefault(); dlg.close(); return; } // уже в каталоге: остаёмся с теми же фильтрами и на том же месте
      var k = katGet();
      try { sessionStorage.setItem(KAT + '-back', '1'); } catch (er) {}
      if (history.state && history.state.dlg) { e.preventDefault(); location.replace(k && k.u ? k.u : this.href); }
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-order]');
    if (b && b.dataset.pid && dlg) { e.preventDefault(); openOrder(b.dataset.pid); }
    var r = e.target.closest('[data-reopen]');
    if (r && S.pid) openOrder(S.pid);
  });
  if (S.pid) paint();

  /* ---------- шапка: меню закрывается после выбора пункта ---------- */
  $$('.menu').forEach(function (m) {
    m.addEventListener('click', function (e) { if (e.target.closest('.panel a')) m.open = false; });
    document.addEventListener('click', function (e) { if (m.open && !m.contains(e.target)) m.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.open) { m.open = false; $('summary', m).focus(); } });
  });

  /* ---------- обложка: шов диптиха "Для неё / Для него" ---------- */
  var hero = $('#podbor .hero');
  if (hero) {
    /* шапка лежит на фото: отступ обложки = фактическая высота шапки (крупный шрифт, перенос строк) */
    var top = $('.top.over');
    var fitTop = function () { if (top) hero.style.setProperty('--top', Math.ceil(top.getBoundingClientRect().height) + 'px'); };
    fitTop();
    if (top && window.ResizeObserver) new ResizeObserver(fitTop).observe(top); else window.addEventListener('resize', fitTop);
    var sides = $$('.h-switch [data-side]', hero);
    sides.forEach(function (b) {
      b.addEventListener('click', function () {
        hero.setAttribute('data-side', b.dataset.side);
        sides.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      });
    });
  }

  /* ---------- Для неё / Для него / Маме ---------- */
  var who = $('#dlya-kogo');
  if (who) {
    var tabs = $$('.tab[data-for]', who);
    function setTab(k, focus) {
      who.setAttribute('data-who', k);
      tabs.forEach(function (t) { var on = t.dataset.for === k; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
      $$('[data-pan]', who).forEach(function (p) {
        var on = p.dataset.pan === k;
        p.hidden = !on;
        if (on && !reduce) { p.style.animation = 'none'; void p.offsetWidth; p.style.animation = ''; }
      });
      railState();
    }
    /* лента: стрелки листают видимую панель на ширину почти экрана */
    var goBtns = $$('[data-rail-go]', who);
    function curRail() { var p = $$('[data-pan]', who).filter(function (x) { return !x.hidden; })[0]; return p && $('[data-rail]', p); }
    function railState() {
      var r = curRail(); if (!r) return;
      var max = r.scrollWidth - r.clientWidth - 2;
      goBtns.forEach(function (b) { b.disabled = b.dataset.railGo < 0 ? r.scrollLeft <= 2 : r.scrollLeft >= max; });
    }
    goBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var r = curRail(); if (!r) return;
        var li = r.firstElementChild, step = li ? li.getBoundingClientRect().width + parseFloat(getComputedStyle(r).columnGap || 20) : r.clientWidth;
        var n = Math.max(1, Math.floor(r.clientWidth / step));
        r.scrollBy({ left: b.dataset.railGo * step * n, behavior: reduce ? 'auto' : 'smooth' });
      });
    });
    $$('[data-rail]', who).forEach(function (r) { r.addEventListener('scroll', function () { railState(); }, { passive: true }); });
    window.addEventListener('resize', railState);
    tabs.forEach(function (t) { t.addEventListener('click', function (e) { e.preventDefault(); setTab(t.dataset.for); }); });
    who.addEventListener('keydown', function (e) {
      var i = tabs.indexOf(e.target); if (i < 0) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setTab(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].dataset.for, true); }
    });
    setTab('ona');
  }

  /* ---------- Сколько ягод ---------- */
  var lad = $('#yagody');
  if (lad) {
    var SC = { 8: .84, 10: .88, 12: .92, 16: .96, 20: 1 };
    var dots = $('.berries', lad), prev = 0;
    function setL(n, first) {
      var L = D.ladder.filter(function (x) { return x.n === n; })[0]; if (!L) return;
      $$('[data-count]', lad).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.count === n)); });
      $$('[data-box] img', lad).forEach(function (im) {
        var on = +im.dataset.n === n;
        if (on && im.dataset.src) { im.srcset = im.dataset.srcset; im.src = im.dataset.src; im.removeAttribute('data-src'); }
        im.classList.toggle('off', !on); im.style.setProperty('--s', SC[+im.dataset.n] || 1);
      });
      $('[data-l-price]', lad).textContent = C.fmt(L.price);
      $('[data-l-title]', lad).textContent = L.title;
      var ob = $('[data-l-order]', lad); ob.dataset.pid = L.id;
      var html = '';
      for (var i = 0; i < n; i++) html += '<i' + (!first && i >= prev && !reduce ? ' class="new" style="animation-delay:' + ((i - prev) * 25) + 'ms"' : '') + '></i>';
      dots.innerHTML = html; prev = n;
    }
    $$('[data-count]', lad).forEach(function (b) { b.addEventListener('click', function () { setL(+b.dataset.count); }); });
    window.addEventListener('load', function () {
      setTimeout(function () { $$('[data-box] img[data-src]', lad).forEach(function (im) { im.srcset = im.dataset.srcset; im.src = im.dataset.src; im.removeAttribute('data-src'); }); }, 600);
    });
    setL(16, true);
  }

  /* ---------- каталог: фильтры в адресе ---------- */
  var grid = $('#k-grid');
  if (grid) {
    var cards = $$('[data-product]', grid), STEP = 24;
    var more = $('#k-more'), cnt = $('#k-count'), empty = $('#k-empty'), sortSel = $('[data-sort]');
    var F;
    function read() {
      var q = new URLSearchParams(location.search);
      F = { f: q.get('f') || '', t: q.get('t') || '', b: q.get('b') || '', s: q.get('s') || '', n: Math.max(STEP, +q.get('n') || STEP) };
    }
    function plural(n) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'позиция' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'позиции' : 'позиций'; }
    $$('.f-scroll .f-set').forEach(function (set) {
      set.addEventListener('scroll', function () { set.classList.toggle('end', set.scrollLeft + set.clientWidth >= set.scrollWidth - 2); }, { passive: true });
    });
    function match(c, f, t, b) {
      return (!f || c.dataset.for.split(' ').indexOf(f) >= 0) && (!t || c.dataset.themes.split(' ').indexOf(t) >= 0) && (!b || c.dataset.budget === b);
    }
    // п.5: число на кнопке = сколько будет в выдаче после клика (с учётом остальных выбранных фильтров)
    function counts() {
      function n(f, t, b) { var k = 0; cards.forEach(function (c) { if (match(c, f, t, b)) k++; }); return k; }
      $$('.f-btn[data-for] [data-n]').forEach(function (s) { s.textContent = n(s.parentNode.dataset.for, F.t, F.b); });
      $$('.f-btn[data-theme] [data-n]').forEach(function (s) { s.textContent = n(F.f, s.parentNode.dataset.theme, F.b); });
      $$('.f-btn[data-budget] [data-n]').forEach(function (s) { var b = s.parentNode.dataset.budget; s.textContent = n(F.f, F.t, F.b === b ? '' : b); });
    }
    function apply(write) {
      var list = cards.filter(function (c) { return match(c, F.f, F.t, F.b); });
      list.sort(function (a, b) {
        if (F.s === 'asc') return a.dataset.price - b.dataset.price || a.dataset.i - b.dataset.i;
        if (F.s === 'desc') return b.dataset.price - a.dataset.price || a.dataset.i - b.dataset.i;
        return a.dataset.i - b.dataset.i;
      });
      var frag = document.createDocumentFragment();
      cards.forEach(function (c) { c.hidden = true; });
      list.forEach(function (c, i) { frag.appendChild(c); c.hidden = i >= F.n; });
      grid.insertBefore(frag, grid.firstChild);
      var any = F.f || F.t || F.b;
      cnt.textContent = list.length + ' ' + plural(list.length) + (any ? ' по выбранным условиям' : '');
      more.hidden = list.length <= F.n;
      empty.hidden = list.length > 0;
      $$('.f-btn[data-for]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.for === F.f)); });
      $$('.f-btn[data-theme]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.theme === F.t)); });
      $$('.f-btn[data-budget]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.budget === F.b)); });
      $$('.f-sort .f-reset').forEach(function (r) { r.hidden = !any; });
      $$('.f-scroll .f-set').forEach(function (set) {
        var on = set.querySelector('[aria-pressed="true"]');
        if (!on || set.scrollWidth <= set.clientWidth) return;
        var d = on.getBoundingClientRect(), r = set.getBoundingClientRect();
        if (d.right > r.right - 24) set.scrollLeft += d.left - r.left - 8;
        set.classList.toggle('end', set.scrollLeft + set.clientWidth >= set.scrollWidth - 2);
      });
      sortSel.value = F.s;
      counts();
      if (write) {
        var u = new URLSearchParams();
        if (F.f) u.set('f', F.f); if (F.t) u.set('t', F.t); if (F.b) u.set('b', F.b); if (F.s) u.set('s', F.s); if (F.n > STEP) u.set('n', F.n);
        var url = location.pathname + (u.toString() ? '?' + u : '');
        if (url !== location.pathname + location.search) history.replaceState(null, '', url);
        katSave();
      }
    }
    document.addEventListener('click', function (e) {
      var b = e.target.closest('.f-btn'); if (!b) return;
      e.preventDefault();
      if (b.hasAttribute('data-for')) F.f = b.dataset.for;
      if (b.hasAttribute('data-theme')) F.t = b.dataset.theme;
      if (b.hasAttribute('data-budget')) F.b = F.b === b.dataset.budget ? '' : b.dataset.budget;
      F.n = STEP; apply(true);
    });
    sortSel.addEventListener('change', function () { F.s = sortSel.value; apply(true); });
    more.addEventListener('click', function () { F.n += STEP; apply(true); });
    $$('.f-reset').forEach(function (r) { r.addEventListener('click', function (e) { e.preventDefault(); F.f = F.t = F.b = ''; F.n = STEP; apply(true); }); });
    window.addEventListener('popstate', function () { read(); apply(false); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) { read(); apply(false); } });
    read(); apply(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { apply(false); });
    // возврат из окна заказа главной ("Выбрать другой набор"): та же позиция, что была
    var back = null; try { back = sessionStorage.getItem(KAT + '-back'); sessionStorage.removeItem(KAT + '-back'); } catch (e) {}
    var k0 = katGet();
    if (back && k0 && k0.u === location.pathname + location.search && k0.y) {
      var go = function () { window.scrollTo(0, k0.y); };
      go(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(go);
    }
    var st; window.addEventListener('scroll', function () { clearTimeout(st); st = setTimeout(katSave, 150); }, { passive: true });
    katSave();
  }
})();

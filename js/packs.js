/* The Packs page: the search through the cards, and the pack that the visitor picked. */
(function () {
  "use strict";
  var G = window.GAME, form = document.getElementById("card-form");
  if (!G || !window.CARDS || !form) return;
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    [].concat(kids || []).forEach(function (k) { n.append(k); });
    return n;
  }
  function setOf(id) { return G.sets.filter(function (s) { return s.id === id; })[0]; }
  function lasts(s) { return /^(ST|deck)$/.test(s.group) && G.rivals.some(function (r) { return r.n === G.last && r.decks[0].key === s.opener; }); }
  function nameOf(s) { return lasts(s) ? "The last duelist\u2019s Deck" : s.name; }

  var FIRST = innerWidth < 768 ? 6 : 12, PAGE = 100, shown = FIRST, hits = [];
  var place = document.getElementById("cards"), list = document.getElementById("card-rows"), count = document.getElementById("card-count");
  var more = document.getElementById("card-more"), about = document.getElementById("set-card");
  var q = form.elements.q, inSet = form.elements.set, kind = form.elements.kind, legend = form.elements.legend;
  [["KP", "Boosters"], ["side", "Other packs"], ["ST", "Starter Decks"], ["deck", "Decks of the duelists"]].forEach(function (g) {
    inSet.append(el("optgroup", { label: g[1] }, G.sets.filter(function (s) { return s.group === g[0]; }).map(function (s) { return el("option", { value: s.id }, s.id + " " + nameOf(s)); })));
  });
  inSet.append(el("option", { value: "GIFT" }, "Magazine gifts"));
  window.CARD_KINDS.forEach(function (k, i) { kind.append(el("option", { value: String(i) }, k)); });
  function plain(t) { return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  var cards = window.CARDS.map(function (c) {
    return { name: c[0], kind: c[1], legend: c[2], code: c[4], key: plain(c[0] + " " + c[3] + " " + c[4]), at: c[3].split(" ").map(function (p) {
      var a = p.split(":"); return a.length > 1 ? a : [p.split("-")[0], p]; }) };
  });

  function draw() {
    list.replaceChildren.apply(list, hits.slice(0, shown).map(function (c) {
      var name = el("th", { scope: "row" }, c.name);
      if (c.legend) name.append(" ", el("span", { "class": "legend" }, "LEGEND"));
      return el("tr", {}, [name, el("td", {}, window.CARD_KINDS[c.kind]), el("td", {}, c.at.map(function (a) {
        return el("span", { "class": "print" }, a[0] === "GIFT" ? a[1] + " (gift)" : a[1]); })), el("td", { "class": "code", "data-label": "Password" }, c.code)]);
    }));
    count.textContent = hits.length ? hits.length.toLocaleString("en-US") + (hits.length === 1 ? " card" : " cards") + (hits.length > shown ? ", first " + shown + " shown" : "") : "No card found. Try fewer letters or another set.";
    more.hidden = hits.length <= shown;
  }
  function tell() {
    var s = setOf(inSet.value), gift = inSet.value === "GIFT";
    about.hidden = !s && !gift;
    if (about.hidden) return;
    var kids = [el("div", {}, [el("h3", {}, [el("b", { "class": "display" }, gift ? "GIFT" : s.id), " " + (gift ? "Magazine gifts" : nameOf(s))]),
      el("p", {}, gift ? "Every 6 duels, up to 5 you do not own yet." : [s.opens + ". ", "In Japan: " + s.released + "."])])];
    if (s && /^(KP|side)$/.test(s.group)) kids.unshift(el("img", { src: "img/packs/" + s.id + ".webp", width: "56", height: "88", alt: "" }));
    about.replaceChildren.apply(about, kids);
  }
  function search() {
    var words = plain(q.value).split(/\s+/).filter(Boolean);
    hits = cards.filter(function (c) {
      return words.every(function (w) { return c.key.indexOf(w) >= 0; }) &&
        (!inSet.value || c.at.some(function (a) { return a[0] === inSet.value; })) &&
        (!kind.value || c.kind === +kind.value) && (!legend.checked || c.legend);
    });
    shown = inSet.value ? PAGE : FIRST;
    tell();
    draw();
  }
  /* The search in the head of the page, a pack of the shelves, and an address with ?q= or ?set= all end here. */
  function go(set, text) {
    form.reset();
    inSet.value = set && (set === "GIFT" || setOf(set)) ? set : "";
    q.value = text || "";
    search();
    history.replaceState(null, "", location.pathname + (inSet.value ? "?set=" + inSet.value : text ? "?q=" + encodeURIComponent(text) : "") + "#cards");
    place.scrollIntoView();
    count.focus({ preventScroll: true });
  }
  count.tabIndex = -1;
  var asked = new URLSearchParams(location.search);
  inSet.value = asked.get("set") || "";
  if (inSet.selectedIndex < 0) inSet.value = "";
  q.value = asked.get("q") || "";
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[data-set]");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    go(a.dataset.set);
  });
  document.getElementById("quick").addEventListener("submit", function (e) { e.preventDefault(); go("", e.target.elements.q.value.trim()); });
  form.addEventListener("input", search);
  form.addEventListener("submit", function (e) { e.preventDefault(); });
  form.addEventListener("reset", function () { setTimeout(search); });
  more.addEventListener("click", function () {
    var first = shown; shown += PAGE; draw();
    var row = list.rows[first]; if (row) { row.tabIndex = -1; row.focus({ preventScroll: true }); }
  });
  search();
  if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
})();

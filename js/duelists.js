/* The Duelists page: the choice of a series, and the sheet of a duelist. */
(function () {
  "use strict";
  var S = window.GAME, sheet = document.getElementById("sheet"), roster = document.getElementById("roster");
  if (!S || !S.rivals || !sheet || !sheet.showModal) return;
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    [].concat(kids || []).forEach(function (k) { n.append(k); });
    return n;
  }
  function byN(n) { return S.rivals.filter(function (r) { return r.n === n; })[0]; }
  var chips = document.getElementById("series"), body = document.getElementById("sheet-body"), now = null, from = null, told = false;

  /* The last duelist stays a "?" until the visitor asks, or comes by a direct link. */
  function secret(r) { return r.n === S.last && !told; }
  function name(r) { return secret(r) ? "The last duelist" : r.name; }

  chips.hidden = false;
  function pick(name) {
    Array.prototype.forEach.call(chips.children, function (c) { c.setAttribute("aria-pressed", String(c.value === name)); });
    Array.prototype.forEach.call(roster.children, function (s) { s.hidden = Boolean(name) && s.id !== name; });
  }
  chips.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    pick(b.value);
    if (chips.closest(".tools").getBoundingClientRect().top < 80) roster.scrollIntoView();
  });
  function shown() { return S.rivals.filter(function (r) { var t = document.getElementById("duelist-" + r.n); return t && !t.closest(".series").hidden; }); }

  function fill(r) {
    var first = byN(r.opener), next = S.rivals.filter(function (x) { return x.opener === r.n; });
    var keys = r.decks.map(function (d) { return d.key; });
    var sets = S.sets.filter(function (s) { return keys.indexOf(s.opener) >= 0; });
    var go = function (x) { return el("a", { href: "#duelist-" + x.n }, name(x)); };
    var line = function (t, d) { return el("div", {}, [el("dt", {}, t), el("dd", {}, d)]); };
    var parts = [
      line("Opens after", first ? ["5 wins against ", go(first)] : "Open from the start"),
      line("Decks", el("ul", {}, r.decks.map(function (d, i) {
        return el("li", {}, [el("a", { href: "decks.html#" + d.key }, d.name), i ? el("small", {}, "from Lv " + (i + 1)) : ""]);
      }))),
      line("Your first win opens", sets.length ? el("ul", {}, sets.map(function (s) {
        return el("li", {}, el("a", { href: "packs.html?set=" + s.id + "#cards" }, s.id + " " + s.name));
      })) : "No set"),
      line("After 5 wins", next.length ? el("ul", {}, next.map(function (x) { return el("li", {}, [go(x), " opens"]); })) : r.n === S.last ? "The first win ends the Campaign" : "Their Lv 2")
    ];
    var shot = el("img", { src: "img/duelists/screen-" + r.n + ".webp", width: "480", height: "320", alt: r.name + " in the game: \u201c" + S.words[r.n] + "\u201d" });
    body.replaceChildren(
      el("div", { "class": "screen" }, el("div", { "class": "glass" }, shot)),
      el("div", {}, [el("h2", { id: "sheet-name", tabindex: "-1" }, el("span", { "class": "gold" }, r.name)),
        el("p", { "class": "kin" }, { sevens: "SEVENS", gorush: "Go Rush!!", classic: "The older series" }[r.group.split("-")[0]] + (/side$/.test(r.group) ? ". Beside the road: you can finish the Campaign without them" : "")),
        el("dl", {}, parts)]));
    sheet.scrollTop = 0;
  }
  function ask(r) {
    var yes = el("button", { type: "button", "class": "btn" }, "Show the last duelist"), no = el("button", { type: "button", "class": "btn ghost" }, "Keep the secret");
    yes.addEventListener("click", function () { told = true; open(r); });
    no.addEventListener("click", function () { sheet.close(); });
    body.replaceChildren(el("div", { "class": "secret" }, [el("p", { "class": "number display gold", "aria-hidden": "true" }, "?"),
      el("h2", { id: "sheet-name", tabindex: "-1" }, "This is a spoiler"), el("p", {}, "The last duelist waits at the end of the Campaign. Do you want to see who it is?"),
      el("div", { "class": "actions" }, [yes, no])]));
    sheet.scrollTop = 0;
  }
  function open(r) {
    if (!now) from = document.getElementById("duelist-" + r.n);
    now = r;
    if (secret(r)) ask(r); else fill(r);
    history.replaceState(null, "", "#duelist-" + r.n);
    if (!sheet.open) sheet.showModal();
    document.getElementById("sheet-name").focus({ preventScroll: true });
  }
  function step(by) { var l = shown(), i = l.indexOf(now); open(l[(i + by + l.length) % l.length]); }
  function read() {
    var m = /^#(?:duelist|rival)-(\d+)$/.exec(location.hash), r = m && byN(+m[1]);
    if (r) { if (r.n === S.last && !sheet.open) told = true; open(r); } else if (sheet.open) sheet.close();
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest('a[href^="#duelist-"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    open(byN(+a.getAttribute("href").slice(9)));
  });
  document.getElementById("sheet-prev").addEventListener("click", function () { step(-1); });
  document.getElementById("sheet-next").addEventListener("click", function () { step(1); });
  document.getElementById("sheet-close").addEventListener("click", function () { sheet.close(); });
  sheet.addEventListener("keydown", function (e) { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); });
  sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.close(); });
  sheet.addEventListener("close", function () {
    var back = now && document.getElementById("duelist-" + now.n);
    now = null;
    history.replaceState(null, "", location.pathname + location.search);
    (back && !back.closest(".series").hidden ? back : from).focus();
  });
  window.addEventListener("hashchange", read);
  read();
})();

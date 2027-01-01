/* The Deck lists page: a duelist, one of their Decks, a level. A duelist's second Deck comes at Lv 2. */
(function () {
  "use strict";
  var G = window.GAME, page = document.getElementById("deck-lists"), picker = document.querySelector(".picker");
  if (!G || !window.RIVAL_DECKS || !page) return;
  var told = false;
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    [].concat(kids || []).forEach(function (k) { n.append(k); });
    return n;
  }
  function owner(key) { return G.rivals.filter(function (r) { return r.decks.some(function (d) { return d.key === key; }); })[0]; }
  function deckAt(key, level) {
    var n = {}, d = window.RIVAL_DECKS[key];
    [d.deck].concat(d.steps.slice(0, level - 1)).forEach(function (l) { l.forEach(function (e) { n[e[0]] = (n[e[0]] || 0) + e[1]; }); });
    return n;
  }
  function deckList(key, level, first) {
    var now = deckAt(key, level), before = level > first ? deckAt(key, level - 1) : null, body = el("div", { "class": "decklist" });
    [["Monsters", [0, 1]], ["Spells", [4, 5, 6, 7]], ["Traps", [8]], ["Extra Deck", [2, 3]]].forEach(function (g) {
      var list = Object.keys(now).filter(function (i) { return now[i] > 0 && g[1].indexOf(window.CARDS[i][1]) >= 0; });
      if (!list.length) return;
      body.append(el("section", {}, [el("h3", {}, [g[0] + " ", el("small", {}, String(list.reduce(function (t, i) { return t + now[i]; }, 0)))]), el("ul", {}, list.map(function (i) {
        var c = window.CARDS[i], more = before ? now[i] - (before[i] || 0) : 0;
        var name = el("span", {}, el("a", { href: "packs.html?q=" + c[3].split(" ")[0].split(":").pop() + "#cards" }, c[0]));
        if (more > 0) name.append(" ", el("small", { "class": "plus" }, "+" + more));
        return el("li", {}, [el("b", {}, now[i] + "\u00d7"), name]);
      }))]));
    });
    return body;
  }
  function chip(text, on, act) {
    var b = el("button", { type: "button", "class": "chip", "aria-pressed": String(on) }, text);
    b.addEventListener("click", act);
    return b;
  }
  function row(label, kids) { return el("div", { "class": "chips", role: "group", "aria-label": label }, kids); }

  function show(key, level, focus) {
    var r = owner(key), at = r.decks.map(function (d) { return d.key; }).indexOf(key), first = at + 1;
    level = Math.max(level || first, first);
    Array.prototype.forEach.call(picker.querySelectorAll("a"), function (a) { if (+a.dataset.n === r.n) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    history.replaceState(null, "", location.pathname + "#" + key);
    if (r.n === G.last && !told) {
      page.replaceChildren(el("div", { "class": "secret" }, [el("p", { "class": "number display gold", "aria-hidden": "true" }, "?"), el("h2", {}, "This is a spoiler"),
        el("p", {}, "The last duelist waits at the end of the Campaign. Do you want to see their Deck?"),
        el("div", { "class": "actions" }, (function () { var b = el("button", { type: "button", "class": "btn" }, "Show the last Deck"); b.addEventListener("click", function () { told = true; show(key, level, true); }); return b; })())]));
    } else {
      var levels = [];
      for (var lv = first; lv <= 5; lv++) levels.push(lv);
      page.replaceChildren(
        el("div", { "class": "deckhead" }, [el("h2", {}, [el("span", { "class": "gold" }, r.name), " ", el("small", {}, r.decks[at].name)]),
          r.decks.length > 1 ? row("Deck", r.decks.map(function (d) { return chip(d.name, d.key === key, function () { show(d.key, level, "Deck"); }); })) : "",
          row("Level", levels.map(function (l) { return chip("Lv " + l, l === level, function () { show(key, l, "Level"); }); })),
          el("p", { "class": "how" }, (at ? "This Deck comes at Lv " + first + ". " : "") + (level > first ? "+1 marks a copy that Lv " + (level - 1) + " did not have. " : "") + "Pick a card\u2019s name to see where to find it.")]),
        deckList(key, level, first));
    }
    if (typeof focus === "string") page.querySelector('[aria-label="' + focus + '"] [aria-pressed="true"]').focus();
    else if (focus) { page.focus({ preventScroll: true }); page.scrollIntoView(); }
  }
  picker.addEventListener("click", function (e) {
    var a = e.target.closest("a");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    show(a.hash.slice(1), 0, true);
  });
  /* decks.html#sbd2 opens that Deck, the last duelist's too: a direct link is a choice. */
  function read() { var key = location.hash.slice(1).replace(/^d-/, ""); if (window.RIVAL_DECKS[key]) { if (owner(key).n === G.last) told = true; show(key, 0, true); } }
  window.addEventListener("hashchange", read);
  read();
})();

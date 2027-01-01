/* What every page needs: the menu, the moving screens, the current place of a long page. Nothing from elsewhere. */
(function () {
  "use strict";
  function all(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }
  /* The menu of a small window closes when a link of the same page is picked. */
  var menu = document.getElementById("menu");
  if (menu && menu.hidePopover) menu.addEventListener("click", function (e) { if (e.target.closest("a") && menu.matches(":popover-open")) menu.hidePopover(); });

  /* Moving screens: a still first; the film is loaded and plays while it is in view, unless the visitor paused it, asks for
     less motion or saves data. Then it waits for the button. */
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator.connection && navigator.connection.saveData);
  var seen = window.IntersectionObserver && new IntersectionObserver(function (list) {
    list.forEach(function (e) { e.target.inView = e.isIntersecting; e.target.sync(); });
  }, { threshold: 0.4 });
  all("[data-loop]", function (box) {
    var glass = box.querySelector(".glass"), bar = box.querySelector(".bar"), still = glass.querySelector("img");
    var film = document.createElement("video"), button = document.createElement("button");
    if (!seen || !film.canPlayType || !film.canPlayType("video/mp4")) return;
    film.muted = film.loop = film.playsInline = true;
    film.preload = "none";
    film.setAttribute("aria-hidden", "true");
    film.tabIndex = -1;
    button.type = "button"; button.className = "toggle";
    box.wanted = !calm;
    box.sync = function () {
      var on = box.wanted && box.inView;
      button.textContent = box.wanted ? "Pause" : "Play";
      button.setAttribute("aria-label", (box.wanted ? "Pause" : "Play") + ": " + box.querySelector(".caption").textContent);
      button.dataset.paused = String(!box.wanted);
      if (on && !film.getAttribute("src")) film.src = "video/" + box.dataset.loop + ".mp4";
      if (on) { var p = film.play(); if (p) p.catch(function () {}); } else film.pause();
    };
    box.show = function (name, caption, alt) {
      box.dataset.loop = name;
      film.pause(); film.classList.remove("on"); film.removeAttribute("src"); film.load();
      still.src = "img/loop-" + name + ".webp"; still.alt = alt;
      box.querySelector(".caption").textContent = caption;
      box.sync();
    };
    film.addEventListener("playing", function () { film.classList.add("on"); });
    button.addEventListener("click", function () { box.wanted = !box.wanted; box.inView = true; box.sync(); });
    glass.append(film); bar.append(button);
    box.sync();
    seen.observe(box);
  });

  /* A row of choices for one screen */
  all("[data-choices]", function (row) {
    var box = document.getElementById(row.dataset.choices), chips = row.querySelectorAll("button");
    if (!box.show) return;
    row.hidden = false;
    row.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      Array.prototype.forEach.call(chips, function (c) { c.setAttribute("aria-pressed", String(c === b)); });
      box.wanted = !calm || box.wanted;
      box.show(b.dataset.show, b.dataset.caption, b.dataset.alt);
      var line = document.getElementById(row.dataset.line);
      if (line) line.textContent = b.dataset.line;
    });
  });

  /* The row of places on a long page marks the one on screen. */
  var places = document.querySelectorAll("nav.tools a");
  if (places.length && window.IntersectionObserver) {
    var mark = new IntersectionObserver(function (list) {
      list.forEach(function (e) {
        if (!e.isIntersecting) return;
        Array.prototype.forEach.call(places, function (a) {
          var here = a.hash === "#" + e.target.id, row = a.closest("ul");
          if (here) { a.setAttribute("aria-current", "true"); row.scrollLeft = a.offsetLeft - row.clientWidth / 2 + a.offsetWidth / 2; } else a.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-30% 0px -65% 0px" });
    Array.prototype.forEach.call(places, function (a) { mark.observe(document.getElementById(a.hash.slice(1))); });
  }

  /* A link to a folded place opens it. */
  function unfold() {
    var t = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (t && t.tagName === "DETAILS") { t.open = true; t.scrollIntoView(); }
  }
  window.addEventListener("hashchange", unfold);
  unfold();
})();

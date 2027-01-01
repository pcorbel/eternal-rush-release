/* The Play page's patcher: the file box, the progress and the messages. The work is in bps-worker.js. */
(function () {
  "use strict";
  var S = window.SITE, box = document.getElementById("patcher");
  if (!S || !box) return;
  var P = S.patch, name = "eternal-rush.gba";
  var get = function (id) { return document.getElementById(id); };
  var input = get("rom-file"), drop = get("drop"), status = get("patch-status"), bar = get("patch-progress");
  var good = get("patch-done"), bad = get("patch-error"), save = get("save-game"), retry = get("patch-retry");
  var worker = null, engine = null, last = null, url = null;

  var USA = "You need the USA version, 8 MB, with the CRC32 " + S.rom.crc32 + ".";
  var ERRORS = {
    "japan": ["This is the Japanese version", USA],
    "europe": ["This is not the USA version", "It looks like the European one. " + USA],
    "patched": ["This game is already patched", "It is bigger than the original. Pick your original ROM, not a game you made with a patch. To update, start again from the original too."],
    "changed": ["This ROM was changed", "It is the USA game, but not the original file: its CRC32 is {detail}. It may be a bad copy, or have another patch or cheats in it. " + USA],
    "cut": ["This ROM is not complete", "It is the USA game, but smaller than 8 MB. Copy it from your cartridge again. " + USA],
    "other-game": ["This is another game", "The file says {detail}. The patch needs Yu-Gi-Oh! The Eternal Duelist Soul, USA version."],
    "not-gba": ["This is not a Game Boy Advance game", "Pick the ROM itself, a file that ends in .gba. A save file (.sav) or a save state does not work."],
    "is-patch": ["This is a patch, not a game", "This page already has the patch. Pick your original ROM, a file that ends in .gba."],
    "archive": ["This is a {detail} archive", "Open it first, then pick the .gba file inside. This page only opens .zip files by itself."],
    "zip-no-game": ["There is no game in this .zip", "It holds no .gba file. Pick the .zip of your original ROM, or the .gba itself."],
    "zip-locked": ["This .zip has a password", "Unzip it first, then pick the .gba file."],
    "zip-bad": ["This .zip does not open", "It may be damaged. Unzip it on your device, then pick the .gba file."],
    "empty": ["This file is empty", "Copy it again, or wait until your cloud drive has finished the download."],
    "unreadable": ["The file cannot be read", "If it is in a cloud drive, download it to your device first, then pick it again."],
    "download": ["The patch did not download", "Your ROM is right. Check your connection and try again."],
    "apply": ["The game did not come out right", "Its checksum is wrong, so it is not given to you. Reload the page and try again."],
    "memory": ["Not enough memory", "Close other tabs and apps, then try again, or use a computer."],
    "old": ["This browser is too old", "It cannot open the patch. Update it, or use the other way below."],
    "local": ["Open this page from the web", "The patcher does not run from a file on your disk."],
    "unknown": ["Something went wrong", "Reload the page and try again. The browser says: {detail}"]
  };
  var STEPS = { read: ["Checking your ROM", 0, 5], download: ["Your ROM is right. Getting the patch", 5, 80], apply: ["Making your game", 80, 95], check: ["Checking the new game", 95, 100] };

  function show(el, on) { el.hidden = !on; }
  function fail(code, detail) {
    var e = ERRORS[code] || ERRORS.unknown, fill = function (t) { return t.replace("{detail}", detail || "something unknown"); };
    stop();
    status.textContent = "";
    show(bar, false);
    get("error-title").textContent = fill(e[0]);
    get("error-text").textContent = fill(e[1]);
    show(retry, code === "download" || code === "memory" || code === "apply");
    show(bad, true);
    bad.focus();
  }
  function stop() {
    if (worker) worker.terminate();
    worker = null;
    input.disabled = false;
    box.removeAttribute("aria-busy");
  }
  function step(m) {
    var s = STEPS[m.step], text = s[0];
    if (m.step === "download") text += " (" + Math.round(P.bytes / 1e6) + " MB)";
    if (status.textContent !== text + "\u2026") status.textContent = text + "\u2026";
    bar.value = s[1] + (s[2] - s[1]) * m.part;
  }
  function done(blob) {
    stop();
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    save.href = url;
    save.download = name;
    show(bar, false);
    show(drop, false);
    status.textContent = "";
    show(good, true);
    good.focus();
  }

  /* The worker's code is loaded, then started from a blob: address, because such a worker keeps this page's
     Content-Security-Policy. The code that reads the ROM can then reach no other site. */
  function start(file) {
    if (worker || !file) return;
    last = file;
    show(bad, false);
    show(good, false);
    bar.value = 0;
    show(bar, true);
    input.disabled = true;
    box.setAttribute("aria-busy", "true");
    step({ step: "read", part: 0 });
    worker = { terminate: function () {} };
    engine = engine || fetch("js/bps-worker.js").then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    }).then(function (code) { return URL.createObjectURL(new Blob([code], { type: "text/javascript" })); });
    engine.then(function (address) {
      worker = new Worker(address);
      worker.onmessage = function (e) {
        var m = e.data;
        if (m.done) done(m.done); else if (m.error) fail(m.error, m.detail); else step(m);
      };
      worker.onerror = function (e) { e.preventDefault(); fail(/memory|alloc/i.test(e.message) ? "memory" : "unknown", e.message); };
      worker.postMessage({ file: file, rom: S.rom, patch: P, url: new URL(P.file, location.href).href });
    }).catch(function (e) { engine = null; fail("download", e.message); });
  }

  if (location.protocol === "file:") { fail("local"); input.disabled = true; return; }
  if (!window.Worker || !window.fetch || !window.DecompressionStream || !Blob.prototype.stream) { fail("old"); input.disabled = true; return; }

  input.addEventListener("change", function () { start(input.files[0]); input.value = ""; });
  retry.addEventListener("click", function () { start(last); });
  get("patch-again").addEventListener("click", function () { show(good, false); show(drop, true); input.focus(); });
  /* A file dropped anywhere on the page counts, so a near miss does not open the ROM in the tab. */
  ["dragover", "drop"].forEach(function (t) {
    document.addEventListener(t, function (e) {
      if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types, "Files") < 0) return;
      e.preventDefault();
      drop.classList.toggle("over", t === "dragover");
      if (t === "drop" && !drop.hidden) start(e.dataTransfer.files[0]);
    });
  });
  document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) drop.classList.remove("over"); });
  window.addEventListener("beforeunload", function (e) { if (worker) e.preventDefault(); });
})();

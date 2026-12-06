/* Collage: 2 to 4 photos in one image. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var gap = $("st-gap"), rad = $("st-radius"), bgc = $("st-bgc"), sel = $("st-layout"), list = $("st-photos");
  var photos = [], gen = 0;
  var SIZES = { square: [1080, 1080], portrait: [1080, 1350], wide: [1600, 900], story: [1080, 1920] };
  /* Cells as [x, y, w, h] in a 0..1 square; gaps are added when drawing. */
  var LAYOUTS = {
    2: [["Side by side", [[0, 0, .5, 1], [.5, 0, .5, 1]]], ["Stacked", [[0, 0, 1, .5], [0, .5, 1, .5]]], ["Big left", [[0, 0, .66, 1], [.66, 0, .34, 1]]]],
    3: [["Big left, two right", [[0, 0, .6, 1], [.6, 0, .4, .5], [.6, .5, .4, .5]]], ["Big top, two below", [[0, 0, 1, .6], [0, .6, .5, .4], [.5, .6, .5, .4]]],
        ["Three columns", [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]]], ["Three rows", [[0, 0, 1, 1 / 3], [0, 1 / 3, 1, 1 / 3], [0, 2 / 3, 1, 1 / 3]]]],
    4: [["Grid", [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]]], ["Big left, three right", [[0, 0, .6, 1], [.6, 0, .4, 1 / 3], [.6, 1 / 3, .4, 1 / 3], [.6, 2 / 3, .4, 1 / 3]]],
        ["Big top, three below", [[0, 0, 1, .6], [0, .6, 1 / 3, .4], [1 / 3, .6, 1 / 3, .4], [2 / 3, .6, 1 / 3, .4]]], ["Four columns", [[0, 0, .25, 1], [.25, 0, .25, 1], [.5, 0, .25, 1], [.75, 0, .25, 1]]]]
  };
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function fillLayouts() {
    var n = Math.max(2, photos.length), cur = sel.value;
    sel.innerHTML = "";
    LAYOUTS[n].forEach(function (l, i) { var o = document.createElement("option"); o.value = n + ":" + i; o.textContent = l[0]; sel.appendChild(o); });
    if (cur && cur.split(":")[0] == n) sel.value = cur;
  }
  function cells() { var p = sel.value.split(":"); return LAYOUTS[p[0]][p[1]][1]; }
  function paint(c, W, H) {
    var g = +gap.value * W / 1080, r = +rad.value * W / 1080;
    c.fillStyle = bgc.value; c.fillRect(0, 0, W, H);
    cells().forEach(function (cell, i) {
      var p = photos[i]; if (!p) return;
      var x = cell[0] * W, y = cell[1] * H, w = cell[2] * W, h = cell[3] * H;
      /* half a gap between cells, a full gap at the outside edge */
      var x0 = x + (cell[0] === 0 ? g : g / 2), y0 = y + (cell[1] === 0 ? g : g / 2);
      var x1 = x + w - (cell[0] + cell[2] >= .999 ? g : g / 2), y1 = y + h - (cell[1] + cell[3] >= .999 ? g : g / 2);
      var cw = Math.max(1, x1 - x0), ch = Math.max(1, y1 - y0), im = p.image;
      var k = Math.max(cw / im.width, ch / im.height), sw = cw / k, sh = ch / k;
      c.save(); rr(c, x0, y0, cw, ch, r); c.clip(); c.imageSmoothingQuality = "high";
      c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x0, y0, cw, ch); c.restore();
    });
  }
  function draw() {
    $("st-gap-o").textContent = gap.value + " px"; $("st-radius-o").textContent = rad.value + " px";
    var d = SIZES[val("size")]; if (canvas.width !== d[0]) canvas.width = d[0]; if (canvas.height !== d[1]) canvas.height = d[1];
    paint(ctx, d[0], d[1]);
    var ok = photos.length >= 2; $("st-download").disabled = !ok; $("st-share").disabled = !ok;
  }
  function renderList() {
    list.innerHTML = "";
    photos.forEach(function (p, i) {
      var li = document.createElement("li"); li.className = "st-item";
      var th = document.createElement("canvas"); th.width = 96; th.height = 96; th.setAttribute("aria-hidden", "true");
      var tc = th.getContext("2d"), im = p.image, k = Math.max(96 / im.width, 96 / im.height);
      tc.drawImage(im, (96 - im.width * k) / 2, (96 - im.height * k) / 2, im.width * k, im.height * k);
      var nm = document.createElement("span"); nm.className = "s2-name"; nm.textContent = (i + 1) + ". " + p.name;
      var acts = document.createElement("span"); acts.className = "s2-acts";
      function btn(t, label, dis, fn) { var b = document.createElement("button"); b.type = "button"; b.className = "st-btn st-ghost"; b.textContent = t; b.setAttribute("aria-label", label); b.disabled = dis; b.addEventListener("click", fn); acts.appendChild(b); }
      btn("↑", "Move photo " + (i + 1) + " up", i === 0, function () { move(i, -1); });
      btn("↓", "Move photo " + (i + 1) + " down", i === photos.length - 1, function () { move(i, 1); });
      btn("✕", "Remove photo " + (i + 1), photos.length <= 1, function () { photos.splice(i, 1); refresh(); S.say("Photo removed."); });
      li.appendChild(th); li.appendChild(nm); li.appendChild(acts); list.appendChild(li);
    });
  }
  function move(i, d) { var j = i + d, t = photos[i]; photos[i] = photos[j]; photos[j] = t; refresh(); S.say("Photo moved to place " + (j + 1) + "."); }
  function refresh() { fillLayouts(); renderList(); draw(); }
  function add(files, replace) {
    var my = ++gen;
    Promise.all(files.map(function (f) { return S.decode(f).then(function (d) { return { image: d.image, name: f.name || "photo" }; }); })).then(function (ps) {
      if (my !== gen) return;
      photos = (replace ? [] : photos).concat(ps).slice(0, 4); refresh();
      S.say(photos.length < 2 ? "Add at least one more photo." : photos.length + " photos in the collage.");
    }).catch(function () { if (my === gen) S.say("Could not open one of those images."); });
  }
  [gap, rad, bgc].forEach(function (el) { el.addEventListener("input", draw); });
  sel.addEventListener("change", function () { draw(); S.say(sel.options[sel.selectedIndex].textContent + " layout."); });
  document.querySelectorAll('input[name="size"]').forEach(function (r) { r.addEventListener("change", function () { draw(); S.say(r.nextElementSibling.textContent + " selected."); }); });
  var fresh = true;
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], multiple: true, max: 4, onFiles: function (f) { add(f, fresh); fresh = false; } });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (photos.length < 2) return null;
      var d = SIZES[val("size")], type = val("fmt") === "png" ? "image/png" : "image/jpeg", out = document.createElement("canvas");
      out.width = d[0]; out.height = d[1]; paint(out.getContext("2d"), d[0], d[1]);
      return S.toBlob(out, type, .92).then(function (b) { return { blob: b, name: "collage." + S.extFor(type) }; });
    }
  });
  var EX = [["/studio/example-photo.jpg?v=20261206-studio", "example-photo.jpg"], ["/funny/example-face.jpg?v=20261206-funny", "example-face.jpg"],
            ["/meme/example-before.jpg?v=20261206-meme", "example-house-rain.jpg"], ["/meme/example-after.jpg?v=20261206-meme", "example-house-sun.jpg"]];
  function example() {
    var my = ++gen; fresh = true;
    Promise.all(EX.map(function (e) { return S.fetchBlob(e[0]).then(S.decode).then(function (d) { return { image: d.image, name: e[1] }; }); })).then(function (ps) {
      if (my !== gen) return; photos = ps; sel.value = ""; refresh(); S.say("Four example images loaded.");
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  fillLayouts(); draw(); example();
})();

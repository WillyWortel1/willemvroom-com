/* Crop Preview: shows how X crops 1–4 images in the feed. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var list = $("st-items"), empty = $("st-items-empty");
  var px = $("st-px"), py = $("st-py"), zoom = $("st-zoom");
  var imgs = [], sel = 0, layout = 2, cells = [], nextId = 1, gen = 0;
  var W = 1200, PAD = 36, HEAD = 150, FOOT = 86, GAP = 4;
  var dark = function () { return document.documentElement.classList.contains("dark"); };

  /* Cell rectangles as fractions of the media frame, and the frame aspect (w/h). */
  function frameFor(n) {
    if (n === 1) {
      var im = imgs[0], r = im ? im.w / im.h : 16 / 9;
      return { aspect: Math.max(0.75, Math.min(2, r)), cells: [[0, 0, 1, 1]] };
    }
    var c = n === 2 ? [[0, 0, .5, 1], [.5, 0, .5, 1]]
      : n === 3 ? [[0, 0, .5, 1], [.5, 0, .5, .5], [.5, .5, .5, .5]]
      : [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]];
    return { aspect: 16 / 9, cells: c };
  }

  /* Source rectangle of an image for a cell of aspect ca. */
  function srcRect(im, ca) {
    var ia = im.w / im.h, z = im.zoom, sw, sh;
    if (ia > ca) { sh = im.h / z; sw = sh * ca; } else { sw = im.w / z; sh = sw / ca; }
    return { x: (im.w - sw) * im.px, y: (im.h - sh) * im.py, w: sw, h: sh };
  }

  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

  function draw() {
    var f = frameFor(layout), fw = W - PAD * 2, fh = Math.round(fw / f.aspect);
    var H = HEAD + fh + FOOT;
    if (canvas.height !== H) canvas.height = H;
    canvas.width = W;
    var bg = dark() ? "#000" : "#fff", fg = dark() ? "#e7e9ea" : "#0f1419", mu = dark() ? "#71767b" : "#536471";
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = dark() ? "#333639" : "#cfd9de"; ctx.beginPath(); ctx.arc(PAD + 30, 52, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = fg; ctx.font = "700 28px system-ui, -apple-system, Segoe UI, sans-serif"; ctx.textBaseline = "middle";
    ctx.fillText("Your Name", PAD + 78, 40);
    var nw = ctx.measureText("Your Name").width;
    ctx.fillStyle = mu; ctx.font = "400 26px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.fillText("@yourhandle · 1m", PAD + 90 + nw, 40);
    ctx.fillStyle = fg; ctx.fillText("How does this look in the feed?", PAD + 78, 86);
    var fx = PAD, fy = HEAD - 20;
    ctx.save(); rr(fx, fy, fw, fh, 24); ctx.clip();
    ctx.fillStyle = dark() ? "#16181c" : "#eff3f4"; ctx.fillRect(fx, fy, fw, fh);
    cells = [];
    f.cells.forEach(function (c, i) {
      var x = fx + c[0] * fw + (c[0] > 0 ? GAP / 2 : 0), y = fy + c[1] * fh + (c[1] > 0 ? GAP / 2 : 0);
      var w = c[2] * fw - (f.cells.length > 1 && c[2] < 1 ? GAP / 2 : 0), h = c[3] * fh - (c[3] < 1 ? GAP / 2 : 0);
      var im = imgs[i];
      cells.push({ x: x, y: y, w: w, h: h, i: i });
      if (!im) {
        ctx.fillStyle = mu; ctx.font = "500 24px system-ui, sans-serif"; ctx.textAlign = "center";
        ctx.fillText("Add image " + (i + 1), x + w / 2, y + h / 2); ctx.textAlign = "left";
        return;
      }
      var s = srcRect(im, w / h);
      ctx.drawImage(im.img, s.x, s.y, s.w, s.h, x, y, w, h);
      if (i === sel && imgs.length > 1) { ctx.strokeStyle = "#ff2a3a"; ctx.lineWidth = 6; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6); }
    });
    ctx.restore();
    ctx.strokeStyle = dark() ? "#2f3336" : "#cfd9de"; ctx.lineWidth = 2; rr(fx, fy, fw, fh, 24); ctx.stroke();
    ctx.fillStyle = mu; ctx.font = "400 24px system-ui, sans-serif";
    ["Reply", "Repost", "Like", "Views"].forEach(function (t, k) { ctx.fillText(t, PAD + 78 + k * 250, fy + fh + 44); });
    syncList();
  }

  function visible(i) {
    var c = cells[i], im = imgs[i];
    if (!c || !im) return null;
    var s = srcRect(im, c.w / c.h);
    return Math.round(100 * (s.w * s.h) / (im.w * im.h));
  }

  function syncList() {
    var shown = imgs.length;
    empty.hidden = shown > 0; list.hidden = !shown;
    var html = "";
    imgs.forEach(function (im, i) {
      var v = i < layout ? visible(i) : null;
      var label = "Image " + (i + 1) + " — " + (v == null ? "not in this layout" : v + "% visible");
      html += '<li class="st-item"><button type="button" class="st-pick" data-i="' + i + '" aria-pressed="' + (i === sel) + '">' + label +
        '</button><button type="button" class="st-btn st-ghost" data-del="' + i + '" aria-label="Remove image ' + (i + 1) + '">Remove</button></li>';
    });
    if (list.innerHTML !== html) {
      var had = document.activeElement && list.contains(document.activeElement) ? document.activeElement.getAttribute("data-i") : null;
      list.innerHTML = html;
      if (had != null) { var b = list.querySelector('[data-i="' + had + '"]'); if (b) b.focus(); }
    }
    var im = imgs[sel], on = !!im;
    [px, py, zoom].forEach(function (r) { r.disabled = !on; });
    if (im) { px.value = Math.round(im.px * 100); py.value = Math.round(im.py * 100); zoom.value = Math.round(im.zoom * 100); }
    $("st-px-o").textContent = px.value + "%"; $("st-py-o").textContent = py.value + "%"; $("st-zoom-o").textContent = zoom.value + "%";
    $("st-download").disabled = !on || sel >= layout; $("st-share").disabled = $("st-download").disabled;
    $("st-download-all").disabled = !imgs.length;
  }

  function setLayout(n, quiet) {
    layout = n;
    var r = document.getElementById("st-layout-" + n); if (r) r.checked = true;
    draw();
    if (!quiet) S.say(n + (n === 1 ? " image" : " images") + " layout.");
  }

  function select(i, announce) {
    sel = S.clamp(i, 0, Math.max(0, imgs.length - 1)); draw();
    if (announce && imgs[sel]) { var v = visible(sel); S.say("Image " + (sel + 1) + " selected" + (v != null ? ", " + v + "% visible." : ".")); }
  }

  function add(files, replace) {
    var my = ++gen;
    return Promise.all(files.map(function (f) { return S.decode(f).then(function (d) { return { d: d, f: f }; }, function () { return null; }); }))
      .then(function (res) {
        if (my !== gen) return;
        var ok = res.filter(Boolean);
        if (!ok.length) { S.say("Could not open that image."); return; }
        if (replace) imgs = [];
        ok.forEach(function (r) {
          if (imgs.length < 4) imgs.push({ id: nextId++, img: r.d.image, w: r.d.width, h: r.d.height, px: .5, py: .5, zoom: 1, file: r.f });
        });
        sel = 0; setLayout(Math.max(1, imgs.length), true);
        S.say(imgs.length + (imgs.length === 1 ? " image" : " images") + " loaded.");
      });
  }

  function remove(i) {
    imgs.splice(i, 1);
    sel = Math.min(i, imgs.length - 1); if (sel < 0) sel = 0;
    setLayout(Math.max(1, Math.min(layout, imgs.length || 1)), true);
    S.say("Image " + (i + 1) + " removed.");
    var b = list.querySelector('[data-i="' + sel + '"]'); (b || empty).focus();
  }

  function nudge(dx, dy) {
    var im = imgs[sel], c = cells[sel]; if (!im || !c) return;
    im.px = S.clamp(im.px + dx, 0, 1); im.py = S.clamp(im.py + dy, 0, 1); draw();
  }

  function exportOne(i) {
    var im = imgs[i], c = cells[i]; if (!im || !c) return Promise.resolve(null);
    var s = srcRect(im, c.w / c.h), out = document.createElement("canvas");
    out.width = Math.round(s.w); out.height = Math.round(s.h);
    out.getContext("2d").drawImage(im.img, s.x, s.y, s.w, s.h, 0, 0, out.width, out.height);
    var type = im.file && im.file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    return S.toBlob(out, type, .92).then(function (b) {
      return { blob: b, name: S.baseName(im.file, "-x-crop-" + out.width + "x" + out.height) + "." + S.extFor(type) };
    });
  }

  /* Pointer: pick a cell and drag to reposition. */
  var drag = null;
  canvas.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    var p = S.canvasPoint(canvas, e), hit = cells.filter(function (c) { return p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h && imgs[c.i]; })[0];
    if (!hit) return;
    if (hit.i !== sel) select(hit.i, true);
    drag = { x: p.x, y: p.y, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); e.preventDefault();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var p = S.canvasPoint(canvas, e), im = imgs[sel], c = cells[sel], s = srcRect(im, c.w / c.h);
    var k = s.w / c.w;
    if (im.w > s.w) im.px = S.clamp(im.px - (p.x - drag.x) * k / (im.w - s.w), 0, 1);
    if (im.h > s.h) im.py = S.clamp(im.py - (p.y - drag.y) * k / (im.h - s.h), 0, 1);
    drag.x = p.x; drag.y = p.y; draw();
  });
  canvas.addEventListener("lostpointercapture", function () { if (drag) { drag = null; var v = visible(sel); S.say("Image " + (sel + 1) + " moved."); } });
  canvas.addEventListener("keydown", function (e) {
    var st = e.shiftKey ? .1 : .02, m = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (m && imgs[sel]) { e.preventDefault(); nudge(m[0], m[1]); }
  });

  list.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-del")) remove(+b.getAttribute("data-del"));
    else select(+b.getAttribute("data-i"), true);
  });
  document.querySelectorAll('input[name="layout"]').forEach(function (r) { r.addEventListener("change", function () { setLayout(+r.value); }); });
  [[px, "px"], [py, "py"]].forEach(function (a) {
    a[0].addEventListener("input", function () { if (imgs[sel]) { imgs[sel][a[1]] = a[0].value / 100; draw(); } });
  });
  zoom.addEventListener("input", function () { if (imgs[sel]) { imgs[sel].zoom = zoom.value / 100; draw(); } });

  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], multiple: true, max: 4, onFiles: function (f) { add(f, true); } });
  S.wireExport({ download: $("st-download"), share: $("st-share"), make: function () { return exportOne(sel); } });
  $("st-download-all").addEventListener("click", function () {
    var n = Math.min(layout, imgs.length), i = 0;
    (function next() {
      if (i >= n) { S.say("Downloaded " + n + (n === 1 ? " crop." : " crops.")); return; }
      exportOne(i++).then(function (o) { if (o) S.download(o.blob, o.name); setTimeout(next, 300); });
    })();
  });

  function example() {
    var my = ++gen;
    Promise.all(["/studio/example-photo.jpg", "/studio/example-screen.webp"].map(function (u) {
      return S.fetchBlob(u + "?v=20261206-studio").then(function (b) { return S.decode(b).then(function (d) { return { d: d, f: new File([b], u.split("/").pop(), { type: b.type }) }; }); });
    })).then(function (res) {
      if (my !== gen) return;
      imgs = res.map(function (r) { return { id: nextId++, img: r.d.image, w: r.d.width, h: r.d.height, px: .5, py: .5, zoom: 1, file: r.f }; });
      sel = 0; setLayout(2, true); S.say("Example loaded: two images in a 2-image post.");
    }).catch(function () { draw(); });
  }
  $("st-example").addEventListener("click", example);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  draw(); example();

  window.__crop = { get: function () { return { layout: layout, sel: sel, n: imgs.length, vis: imgs.map(function (_, i) { return visible(i); }), h: canvas.height }; } };
})();

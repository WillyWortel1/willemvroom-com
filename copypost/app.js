/* Copy Post: clean up your own screenshot of a post. Crop with handles or quick trims (plain bands and divider lines are
   found in the pixels), hide areas by filling them with the sampled surrounding colour, then present it on a background
   with padding, rounded corners and a shadow, like Beautifier. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d"), out = $("st-result"), octx = out.getContext("2d");
  var pad = $("st-pad"), rad = $("st-radius"), sh = $("st-shadow"), solid = $("st-solid"), undoB = $("st-h-undo"), clearB = $("st-h-clear");
  var GRAD = { sunset: ["#ff7a59", "#ff3d77", "#7b2ff7"], ocean: ["#00c6ff", "#0072ff", "#1e2a78"], mint: ["#d4fc79", "#96e6a1", "#2bb3a3"],
    grape: ["#f093fb", "#a26bfa", "#4b2bd6"], ink: ["#2b2b33", "#111114", "#000000"], paper: ["#fdfbf7", "#f1ede4", "#e4dfd3"] };
  var img = null, file = null, work = null, gen = 0, raf = 0, crop = null, hides = [], rows = null, cols = null, EDIT_MAX = 1400, live = null;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); else c.rect(x, y, w, h); }

  /* ---- pixels: the screenshot with hidden areas filled ---- */
  function rebuild() {
    work = document.createElement("canvas"); work.width = img.width; work.height = img.height;
    var w = work.getContext("2d", { willReadFrequently: true }); w.drawImage(img, 0, 0);
    hides.forEach(function (h) { w.fillStyle = h.c; w.fillRect(h.x, h.y, h.w, h.h); });
    undoB.disabled = clearB.disabled = !hides.length;
  }
  /* Median colour of a thin ring just outside the box. */
  function sample(b) {
    var w = work.getContext("2d", { willReadFrequently: true }), m = 3, x0 = Math.max(0, b.x - m), y0 = Math.max(0, b.y - m);
    var x1 = Math.min(work.width, b.x + b.w + m), y1 = Math.min(work.height, b.y + b.h + m), d = w.getImageData(x0, y0, x1 - x0, y1 - y0).data, W = x1 - x0;
    var R = [], G = [], B = [];
    for (var y = 0; y < y1 - y0; y++) for (var x = 0; x < W; x++) {
      var ax = x + x0, ay = y + y0;
      if (ax >= b.x && ax < b.x + b.w && ay >= b.y && ay < b.y + b.h) continue;
      var i = (y * W + x) * 4; R.push(d[i]); G.push(d[i + 1]); B.push(d[i + 2]);
    }
    function med(a) { if (!a.length) return 255; a.sort(function (p, q) { return p - q; }); return a[a.length >> 1]; }
    return "rgb(" + med(R) + "," + med(G) + "," + med(B) + ")";
  }

  /* ---- quick trims: rows (or columns) that are one plain colour are gaps; everything else is content ---- */
  function scan() {
    var k = Math.min(1, 300 / img.width), sw = Math.max(1, Math.round(img.width * k)), shh = Math.max(1, Math.round(img.height * k));
    var c = document.createElement("canvas"); c.width = sw; c.height = shh; var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, sw, shh);
    var d = x.getImageData(0, 0, sw, shh).data;
    function line(n, len, at) {
      var u = new Uint8Array(n);
      for (var a = 0; a < n; a++) {
        var r0 = -1, g0, b0, ok = 1, lo = Math.floor(len * .03), hi = Math.ceil(len * .97);
        for (var t = lo; t < hi; t++) {
          var i = at(a, t), r = d[i], g = d[i + 1], b = d[i + 2];
          if (r0 < 0) { r0 = r; g0 = g; b0 = b; } else if (Math.abs(r - r0) + Math.abs(g - g0) + Math.abs(b - b0) > 30) { ok = 0; break; }
        }
        u[a] = ok;
      }
      return { u: u, k: k };
    }
    rows = line(shh, sw, function (y, x) { return (y * sw + x) * 4; });
    cols = line(sw, shh, function (x, y) { return (y * sw + x) * 4; });
  }
  /* Content blocks (in image px) within [a, b), merging blocks separated by a gap shorter than minGap. */
  function blocks(a, b) {
    var u = rows.u, k = rows.k, s = Math.floor(a * k), e = Math.ceil(b * k), out = [], cur = null, minGap = Math.max(2, img.width * k * .02);
    for (var y = s; y < e; y++) {
      if (!u[y]) { if (cur && y - cur[1] <= minGap) cur[1] = y + 1; else { cur = [y, y + 1]; out.push(cur); } }
    }
    return out.map(function (q) { return [q[0] / k, q[1] / k]; });
  }
  function trimTop(n) {
    var bl = blocks(0, img.height); if (bl.length <= n) return S.say("No clear bar found at the top. Drag the top handle instead.");
    var gapEnd = bl[n][0], gapStart = bl[n - 1][1], m = Math.min((gapEnd - gapStart) / 2, img.width * .03);
    crop.h = crop.y + crop.h - (gapEnd - m); crop.y = gapEnd - m; fixCrop(); draw(); S.say(n === 1 ? "Status bar trimmed." : "Status bar and header trimmed.");
  }
  function trimBottom() {
    var bl = blocks(crop.y, crop.y + crop.h);
    while (bl.length > 1 && bl[bl.length - 1][1] - bl[bl.length - 1][0] < img.width * .02) bl.pop(); /* a home indicator line goes with the next row */
    if (bl.length < 2) return S.say("No clear bar found at the bottom. Drag the bottom handle instead.");
    var last = bl[bl.length - 1], prev = bl[bl.length - 2], m = Math.min((last[0] - prev[1]) / 2, img.width * .03);
    crop.h = prev[1] + m - crop.y; fixCrop(); draw(); S.say("Bottom row trimmed. Press Action bar again to trim the next one.");
  }
  function trimEdges() {
    var ru = rows.u, cu = cols.u, k = rows.k, y0 = Math.floor(crop.y * k), y1 = Math.ceil((crop.y + crop.h) * k) - 1, x0 = Math.floor(crop.x * k), x1 = Math.ceil((crop.x + crop.w) * k) - 1;
    while (y0 < y1 && ru[y0]) y0++; while (y1 > y0 && ru[y1]) y1--; while (x0 < x1 && cu[x0]) x0++; while (x1 > x0 && cu[x1]) x1--;
    var m = img.width * .02;
    crop = { x: Math.max(0, x0 / k - m), y: Math.max(0, y0 / k - m), w: 0, h: 0 }; crop.w = Math.min(img.width, (x1 + 1) / k + m) - crop.x; crop.h = Math.min(img.height, (y1 + 1) / k + m) - crop.y;
    fixCrop(); draw(); S.say("Empty edges trimmed.");
  }
  function fixCrop() {
    var min = 24;
    crop.x = S.clamp(crop.x, 0, img.width - min); crop.y = S.clamp(crop.y, 0, img.height - min);
    crop.w = S.clamp(crop.w, min, img.width - crop.x); crop.h = S.clamp(crop.h, min, img.height - crop.y);
    ["x", "y", "w", "h"].forEach(function (k) { crop[k] = Math.round(crop[k]); });
  }

  /* ---- presentation, like Beautifier ---- */
  function present(c, shot, k) {
    var size = val("size"), w = shot.width, h = shot.height, W, H, m, s = 1, dx, dy;
    if (size === "fit") { m = Math.max(w, h) * pad.value / 100; W = w + 2 * m; H = h + 2 * m; }
    else { var p = size.split("x"); W = +p[0]; H = +p[1]; m = Math.min(W, H) * pad.value / 100; s = Math.min((W - 2 * m) / w, (H - 2 * m) / h); }
    W = Math.round(W); H = Math.round(H); dx = (W - w * s) / 2; dy = (H - h * s) / 2; k = k || 1;
    c.canvas.width = Math.round(W * k); c.canvas.height = Math.round(H * k);
    c.save(); c.scale(k, k); c.imageSmoothingQuality = "high";
    var bg = val("bg"), unit = Math.max(W, H) / 1080;
    if (bg === "solid") { c.fillStyle = solid.value; c.fillRect(0, 0, W, H); }
    else if (bg !== "none") { var g = c.createLinearGradient(0, 0, W, H), st = GRAD[bg]; g.addColorStop(0, st[0]); g.addColorStop(.5, st[1]); g.addColorStop(1, st[2]); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    var r = rad.value * unit, sv = sh.value / 100;
    c.save();
    if (sv > 0) { c.shadowColor = "rgba(0,0,0," + (.18 + .32 * sv).toFixed(3) + ")"; c.shadowBlur = 80 * sv * unit; c.shadowOffsetY = 24 * sv * unit; }
    c.fillStyle = "#fff"; rr(c, dx, dy, w * s, h * s, r); c.fill(); c.restore();
    c.save(); rr(c, dx, dy, w * s, h * s, r); c.clip(); c.drawImage(shot, dx, dy, w * s, h * s); c.restore();
    c.restore();
    return { W: W, H: H };
  }
  function cropped() {
    var c = document.createElement("canvas"); c.width = crop.w; c.height = crop.h;
    c.getContext("2d").drawImage(work, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h); return c;
  }

  /* ---- drawing ---- */
  function ek() { return Math.min(1, EDIT_MAX / Math.max(img.width, img.height)); }
  function draw() {
    $("st-pad-o").textContent = pad.value + "%"; $("st-radius-o").textContent = rad.value + " px"; $("st-shadow-o").textContent = sh.value + "%";
    $("st-solid-f").hidden = val("bg") !== "solid";
    if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var k = ek(), W = Math.round(img.width * k), H = Math.round(img.height * k);
      if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H;
      ctx.drawImage(work, 0, 0, W, H);
      var x = crop.x * k, y = crop.y * k, w = crop.w * k, h = crop.h * k;
      ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(0, 0, W, y); ctx.fillRect(0, y + h, W, H - y - h); ctx.fillRect(0, y, x, h); ctx.fillRect(x + w, y, W - x - w, h);
      var u = W / canvas.getBoundingClientRect().width || 1;
      ctx.lineWidth = 2 * u; ctx.strokeStyle = "#fff"; ctx.strokeRect(x, y, w, h);
      if (val("tool") === "crop") {
        var hs = 14 * u;
        [[x, y], [x + w / 2, y], [x + w, y], [x, y + h / 2], [x + w, y + h / 2], [x, y + h], [x + w / 2, y + h], [x + w, y + h]].forEach(function (p) {
          ctx.fillStyle = "#fff"; ctx.fillRect(p[0] - hs / 2, p[1] - hs / 2, hs, hs); ctx.lineWidth = 2 * u; ctx.strokeStyle = "#d62828"; ctx.strokeRect(p[0] - hs / 2, p[1] - hs / 2, hs, hs);
        });
      } else {
        ctx.setLineDash([6 * u, 4 * u]); ctx.lineWidth = 2 * u; ctx.strokeStyle = "#d62828";
        hides.forEach(function (b) { ctx.strokeRect(b.x * k, b.y * k, b.w * k, b.h * k); });
        if (live) ctx.strokeRect(live.x * k, live.y * k, live.w * k, live.h * k);
        ctx.setLineDash([]);
      }
      var shot = cropped(), size = val("size"), mx;
      if (size === "fit") mx = Math.max(shot.width, shot.height) * (1 + 2 * pad.value / 100); else mx = Math.max.apply(null, size.split("x").map(Number));
      present(octx, shot, Math.min(1, 1200 / mx));
      $("st-download").disabled = false; $("st-share").disabled = false;
    });
  }

  /* ---- pointer: crop handles or hide boxes (finger and mouse, pointer capture) ---- */
  var drag = null;
  function imgPoint(e) { var p = S.canvasPoint(canvas, e), k = ek(); return { x: S.clamp(p.x / k, 0, img.width), y: S.clamp(p.y / k, 0, img.height) }; }
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || (e.pointerType === "mouse" && e.button !== 0)) return;
    var p = imgPoint(e), tol = 26 * img.width / canvas.getBoundingClientRect().width;
    if (val("tool") === "hide") { drag = { kind: "hide", x: p.x, y: p.y }; live = { x: p.x, y: p.y, w: 0, h: 0 }; }
    else {
      var L = Math.abs(p.x - crop.x) < tol, R = Math.abs(p.x - crop.x - crop.w) < tol, T = Math.abs(p.y - crop.y) < tol, B = Math.abs(p.y - crop.y - crop.h) < tol;
      var inX = p.x > crop.x - tol && p.x < crop.x + crop.w + tol, inY = p.y > crop.y - tol && p.y < crop.y + crop.h + tol;
      var edges = { l: L && inY, r: R && inY && !L, t: T && inX, b: B && inX && !T };
      if (!edges.l && !edges.r && !edges.t && !edges.b && !(inX && inY)) return;
      drag = { kind: "crop", e: edges, move: !edges.l && !edges.r && !edges.t && !edges.b, p: p, c: { x: crop.x, y: crop.y, w: crop.w, h: crop.h } };
    }
    canvas.setPointerCapture(e.pointerId); e.preventDefault();
  });
  function move(e) {
    var p = imgPoint(e);
    if (drag.kind === "hide") { live = { x: Math.min(p.x, drag.x), y: Math.min(p.y, drag.y), w: Math.abs(p.x - drag.x), h: Math.abs(p.y - drag.y) }; }
    else {
      var c = drag.c, dx = p.x - drag.p.x, dy = p.y - drag.p.y, n = { x: c.x, y: c.y, w: c.w, h: c.h };
      if (drag.move) { n.x = S.clamp(c.x + dx, 0, img.width - c.w); n.y = S.clamp(c.y + dy, 0, img.height - c.h); }
      if (drag.e.l) { n.x = S.clamp(c.x + dx, 0, c.x + c.w - 24); n.w = c.x + c.w - n.x; }
      if (drag.e.r) n.w = S.clamp(c.w + dx, 24, img.width - c.x);
      if (drag.e.t) { n.y = S.clamp(c.y + dy, 0, c.y + c.h - 24); n.h = c.y + c.h - n.y; }
      if (drag.e.b) n.h = S.clamp(c.h + dy, 24, img.height - c.y);
      crop = n; fixCrop();
    }
    draw();
  }
  canvas.addEventListener("pointermove", function (e) { if (drag && canvas.hasPointerCapture(e.pointerId)) move(e); });
  /* the finger's last position counts too, even if the browser merged the final move into the release */
  canvas.addEventListener("pointerup", function (e) { if (drag && canvas.hasPointerCapture(e.pointerId)) move(e); });
  canvas.addEventListener("lostpointercapture", function () {
    if (drag && drag.kind === "hide" && live && live.w > 4 && live.h > 4) {
      var b = { x: Math.round(live.x), y: Math.round(live.y), w: Math.round(live.w), h: Math.round(live.h) }; b.c = sample(b); hides.push(b); rebuild();
      S.say("Area hidden with the colour around it. " + hides.length + (hides.length === 1 ? " area" : " areas") + " hidden.");
    } else if (drag && drag.kind === "crop") S.say("Cropped to " + crop.w + " × " + crop.h + ".");
    drag = null; live = null; draw();
  });
  canvas.addEventListener("keydown", function (e) {
    if (!img || val("tool") !== "crop") return;
    var d = (e.shiftKey ? 40 : 8) * img.width / 780, k = { ArrowUp: ["y", -d], ArrowDown: ["y", d], ArrowLeft: ["x", -d], ArrowRight: ["x", d] }[e.key];
    if (!k) return; e.preventDefault(); crop[k[0]] += k[1]; crop[k[0]] = S.clamp(crop[k[0]], 0, (k[0] === "x" ? img.width - crop.w : img.height - crop.h)); fixCrop(); draw();
  });
  $("st-t-status").addEventListener("click", function () { if (img) trimTop(1); });
  $("st-t-header").addEventListener("click", function () { if (img) trimTop(2); });
  $("st-t-actions").addEventListener("click", function () { if (img) trimBottom(); });
  $("st-t-edges").addEventListener("click", function () { if (img) trimEdges(); });
  $("st-t-full").addEventListener("click", function () { if (!img) return; crop = { x: 0, y: 0, w: img.width, h: img.height }; draw(); S.say("Crop reset to the full image."); });
  undoB.addEventListener("click", function () { hides.pop(); rebuild(); draw(); S.say("Last hidden area undone."); });
  clearB.addEventListener("click", function () { hides = []; rebuild(); draw(); S.say("All hidden areas cleared."); });
  $("st-reset").addEventListener("click", function () { if (!img) return; hides = []; crop = { x: 0, y: 0, w: img.width, h: img.height }; rebuild(); draw(); S.say("Started over."); });
  document.querySelectorAll("#st-form input").forEach(function (el) { el.addEventListener("input", draw); el.addEventListener("change", draw); });
  function setImage(d, f, msg) {
    img = d.image; file = f; hides = []; crop = { x: 0, y: 0, w: img.width, h: img.height }; scan(); rebuild(); draw(); S.say(msg);
  }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my === gen) setImage(d, files[0], "Screenshot opened. Try the quick trims, or drag the crop handles."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var c = document.createElement("canvas"); present(c.getContext("2d"), cropped(), 1);
      return S.toBlob(c, "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-clean") + ".png" }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/copypost/example-post.webp?v=20261207-studio3").then(function (b) {
      return S.decode(b).then(function (d) { if (my === gen) setImage(d, new File([b], "example-post.png", { type: "image/png" }), "Made-up example screenshot loaded. Press Status bar + header to start."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  draw(); example();
})();

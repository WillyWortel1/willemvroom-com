/* Background Remover: cut a person or a tapped object out of a photo and save a PNG with transparency,
   a colour, a gradient or a scene. Segmentation runs on the device with MediaPipe (see /cutout/seg.js).
   Scenes are drawn on demand (see /cutout/scenes.js). Nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, G = window.StudioSeg, SC = window.CutoutScenes, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d"), run = $("st-run"), prog = $("st-prog");
  var cut = $("st-cut"), soft = $("st-soft"), bgc = $("st-bgc"), crop = $("st-crop");
  var zoom = $("st-zoom"), pxI = $("st-px"), pyI = $("st-py"), shadow = $("st-shadow");
  var img = null, file = null, preview = null, gen = 0, pts = [], mask = null, busy = false, raf = 0, PREVIEW_MAX = 1400;
  var placed = false, solid = "#ffffff", grad = null, sceneId = "studio", thumbsReady = false;
  var SCENE_W = 1600, SCENE_H = 1200;
  var COLORS = [
    ["White", "#ffffff"], ["Ivory", "#f6f1e8"], ["Light grey", "#e8e8ed"], ["Warm grey", "#c4b8a8"],
    ["Charcoal", "#2c2c30"], ["Black", "#111111"], ["Blush", "#ffd6d6"], ["Peach", "#ffd8b5"],
    ["Mint", "#c8f0d8"], ["Sky", "#cde8ff"], ["Lilac", "#e3d4ff"], ["Butter", "#ffe9a8"],
    ["Studio red", "#d62828"], ["Coral", "#ff5a5f"], ["Sunshine", "#ffc107"], ["Azure", "#2f80ed"],
    ["Navy", "#0b2545"], ["Forest", "#143328"], ["Wine", "#4a1020"], ["Ink", "#1a1028"]
  ];
  var GRADS = [
    ["Sunset", ["#ff7a59", "#7b2ff7"]], ["Ocean", ["#00c6ff", "#1e2a78"]], ["Mint", ["#d4fc79", "#2bb3a3"]],
    ["Grape", ["#f093fb", "#4b2bd6"]], ["Dawn", ["#ffecd2", "#fcb69f"]], ["Ink", ["#2b2b33", "#000000"]]
  ];
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function fill() { return val("bg"); }

  function pickBtn(list, label, swatch, pressed, on) {
    var li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.className = "st-pick"; b.setAttribute("aria-pressed", pressed ? "true" : "false"); b.setAttribute("aria-label", label);
    b.appendChild(swatch); if (typeof label === "string" && swatch.tagName !== "CANVAS") { /* name is aria-label; colour chips stay compact */ }
    b.addEventListener("click", on); li.appendChild(b); list.appendChild(li); return b;
  }
  COLORS.forEach(function (c) {
    var sw = document.createElement("span"); sw.className = "s3-chip"; sw.style.background = c[1]; sw.setAttribute("aria-hidden", "true");
    pickBtn($("st-color-list"), c[0], sw, c[1] === solid, function () { solid = c[1]; grad = null; bgc.value = c[1]; placedKeep(); draw(); S.say(c[0] + " selected."); });
  });
  GRADS.forEach(function (g) {
    var sw = document.createElement("span"); sw.className = "s3-grad"; sw.style.background = "linear-gradient(135deg," + g[1][0] + "," + g[1][1] + ")"; sw.setAttribute("aria-hidden", "true");
    var name = document.createElement("span"); name.className = "s3-cap"; name.textContent = g[0];
    var li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.className = "st-pick"; b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-label", g[0] + " gradient");
    b.appendChild(sw); b.appendChild(name);
    b.addEventListener("click", function () { grad = g[1]; solid = g[1][0]; placedKeep(); draw(); S.say(g[0] + " gradient selected."); });
    li.appendChild(b); $("st-grad-list").appendChild(li);
  });
  function paintThumbs() {
    if (thumbsReady || !SC) return;
    thumbsReady = true;
    var list = $("st-scene-list"); list.innerHTML = "";
    SC.list.forEach(function (sc) {
      var thumb = SC.get(sc.id, 240, 180);
      var cv = document.createElement("canvas"); cv.width = 240; cv.height = 180; cv.getContext("2d").drawImage(thumb, 0, 0); cv.setAttribute("aria-hidden", "true");
      var name = document.createElement("span"); name.className = "s3-cap"; name.textContent = sc.name;
      var li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.className = "st-pick"; b.dataset.id = sc.id; b.setAttribute("aria-pressed", sc.id === sceneId ? "true" : "false"); b.setAttribute("aria-label", sc.name);
      b.appendChild(cv); b.appendChild(name);
      b.addEventListener("click", function () { sceneId = sc.id; placedKeep(); draw(); S.say(sc.name + " scene selected."); });
      li.appendChild(b); list.appendChild(li);
    });
  }
  function syncPicks() {
    $("st-color-list").querySelectorAll(".st-pick").forEach(function (b, i) {
      b.setAttribute("aria-pressed", !grad && COLORS[i][1].toLowerCase() === solid.toLowerCase() ? "true" : "false");
    });
    $("st-grad-list").querySelectorAll(".st-pick").forEach(function (b, i) {
      b.setAttribute("aria-pressed", !!(grad && GRADS[i][1][0] === grad[0] && GRADS[i][1][1] === grad[1]) ? "true" : "false");
    });
    $("st-scene-list").querySelectorAll(".st-pick").forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.id === sceneId ? "true" : "false");
    });
  }
  function boundsOf() { return G.bounds(G.alphaCanvas(mask, cut.value / 100, 0)) || { x: 0, y: 0, w: 1, h: 1 }; }
  /* When the mask reaches the source bottom, treat that edge as the box bottom so 100% vertical sits flush. */
  function placeBox(b) {
    if (!b) return { x: 0, y: 0, w: 1, h: 1 };
    var box = { x: b.x, y: b.y, w: b.w, h: b.h };
    if (b.touchBottom) box.h = 1 - box.y;
    return box;
  }
  function outSize(srcW, srcH) {
    if (fill() === "none" || val("size") !== "scene") return { W: srcW, H: srcH };
    return { W: SCENE_W, H: SCENE_H };
  }
  /* Default placement: 1:1 on a same-size canvas; on a scene or colour canvas, fill about 85% of the height
     and sit flush on the bottom when the subject's mask reaches the source image bottom. */
  function defaultPlace(W, H, srcW, srcH, b) {
    b = placeBox(b);
    if (W === srcW && H === srcH) {
      zoom.value = 100;
      pxI.value = b.w < 1 ? S.clamp(b.x / (1 - b.w) * 100, 0, 100) : 50;
      pyI.value = b.h < 1 ? S.clamp(b.y / (1 - b.h) * 100, 0, 100) : 50;
    } else {
      var fit = Math.min((W * .92) / (b.w * srcW), (H * .85) / (b.h * srcH));
      zoom.value = S.clamp(Math.round(fit * 100), 40, 220);
      pxI.value = 50; pyI.value = (b.y + b.h >= .999) ? 100 : 72;
    }
    if (fill() === "scene" && +shadow.value === 0) shadow.value = 40;
  }
  function placedKeep() { /* changing colour/scene keeps the current place */ }

  var cutCache = { key: "", canvas: null };
  function cutoutOf(src, W, H) {
    var key = (src === img ? "img" : "prev") + "|" + W + "x" + H + "|" + cut.value + "|" + soft.value + "|" + gen;
    if (cutCache.key === key) return cutCache.canvas;
    var ac = G.alphaCanvas(mask, cut.value / 100, +soft.value, W);
    var srcC = src;
    if (src.width !== W || src.height !== H) {
      srcC = document.createElement("canvas"); srcC.width = W; srcC.height = H;
      var sx = srcC.getContext("2d"); sx.imageSmoothingQuality = "high"; sx.drawImage(src, 0, 0, W, H);
    }
    cutCache = { key: key, canvas: G.cutout(srcC, ac) }; return cutCache.canvas;
  }
  function paintFill(x, W, H) {
    var kind = fill();
    if (kind === "color") {
      if (grad) { var g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, grad[0]); g.addColorStop(1, grad[1]); x.fillStyle = g; }
      else x.fillStyle = solid;
      x.fillRect(0, 0, W, H);
    } else if (kind === "scene" && SC) x.drawImage(SC.get(sceneId, W, H), 0, 0, W, H);
  }
  function place(W, H, srcW, srcH, b) {
    var k = zoom.value / 100, dw = b.w * srcW * k, dh = b.h * srcH * k;
    var bx = (W - dw) * pxI.value / 100, by = (H - dh) * pyI.value / 100;
    return { k: k, dw: dw, dh: dh, bx: bx, by: by, x: bx - b.x * srcW * k, y: by - b.y * srcH * k };
  }
  function compose(src, W, H) {
    var kind = fill();
    if (kind === "none") {
      var sub0 = cutoutOf(src, W, H), ac = G.alphaCanvas(mask, cut.value / 100, +soft.value, W), b0 = crop.checked ? G.bounds(ac) : null;
      var sx = 0, sy = 0, sw = W, sh = H;
      if (b0) { var m = .02; sx = Math.max(0, (b0.x - m) * W); sy = Math.max(0, (b0.y - m) * H); sw = Math.min(W, (b0.x + b0.w + m) * W) - sx; sh = Math.min(H, (b0.y + b0.h + m) * H) - sy; }
      var c = document.createElement("canvas"); c.width = Math.round(sw); c.height = Math.round(sh);
      var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(sub0, -sx, -sy, W, H); return c;
    }
    var sz = outSize(W, H), c = document.createElement("canvas"); c.width = sz.W; c.height = sz.H;
    var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; paintFill(x, sz.W, sz.H);
    var sub = cutoutOf(src, W, H), b = placeBox(boundsOf()), p = place(sz.W, sz.H, W, H, b), s = shadow.value / 100;
    if (s > 0) {
      x.save(); x.shadowColor = "rgba(0,0,0," + (.15 + .4 * s).toFixed(2) + ")"; x.shadowBlur = Math.max(sz.W, sz.H) * (.02 + .04 * s); x.shadowOffsetY = Math.max(sz.W, sz.H) * .012 * s;
      x.drawImage(sub, p.x, p.y, W * p.k, H * p.k); x.restore();
    }
    x.drawImage(sub, p.x, p.y, W * p.k, H * p.k); return c;
  }
  function dots() {
    if (val("mode") !== "tap" || fill() !== "none") return;
    var r = Math.max(8, canvas.width / 90);
    pts.forEach(function (p) {
      ctx.beginPath(); ctx.arc(p.x * canvas.width, p.y * canvas.height, r, 0, Math.PI * 2);
      ctx.fillStyle = "#d62828"; ctx.fill(); ctx.lineWidth = r * .35; ctx.strokeStyle = "#fff"; ctx.stroke();
    });
  }
  function outputs() {
    $("st-cut-o").textContent = cut.value; $("st-soft-o").textContent = soft.value + " px";
    $("st-zoom-o").textContent = zoom.value + "%"; $("st-px-o").textContent = Math.round(pxI.value) + "%"; $("st-py-o").textContent = Math.round(pyI.value) + "%"; $("st-shadow-o").textContent = shadow.value;
    var kind = fill();
    $("st-colors-f").hidden = kind !== "color"; $("st-scenes-f").hidden = kind !== "scene";
    $("st-place-f").hidden = kind === "none" || !mask; $("st-crop-f").hidden = kind !== "none";
    if (kind === "scene") paintThumbs();
    canvas.classList.toggle("s3-grab", !!(mask && kind !== "none"));
    syncPicks();
  }
  function draw() {
    outputs(); if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var out = mask ? compose(preview, preview.width, preview.height) : preview;
      if (canvas.width !== out.width) canvas.width = out.width; if (canvas.height !== out.height) canvas.height = out.height;
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(out, 0, 0);
      if (!mask || (fill() === "none" && !crop.checked)) dots();
      $("st-download").disabled = !mask; $("st-share").disabled = !mask; run.disabled = busy;
    });
  }
  function segment() {
    if (!img || busy) return;
    busy = true; run.disabled = true; prog.hidden = false; prog.removeAttribute("value");
    var mode = val("mode"), my = gen, first = !G.loaded(mode);
    S.say(first ? "Loading the AI model from this site (about 16 MB, once)…" : "Finding the cut-out…");
    (mode === "person" ? G.person(img) : G.tap(img, pts)).then(function (m) {
      if (my !== gen) return;
      mask = m; placed = false; cutCache.key = "";
      var b = boundsOf();
      if (fill() !== "none") {
        var srcW = preview.width, srcH = preview.height, sz = outSize(srcW, srcH);
        defaultPlace(sz.W, sz.H, srcW, srcH, b || { x: 0, y: 0, w: 1, h: 1 });
      }
      draw();
      S.say(!b ? "Nothing found to keep. Tap the subject, or try A person." : mode === "tap" ? "Background removed. Tap another part to add it, or pick a colour or a scene." : "Background removed. Pick a colour or a scene, or download the PNG.");
    }).catch(function () {
      S.say("The AI model could not load or run in this browser. Check your connection and try again.");
    }).then(function () { busy = false; prog.hidden = true; run.disabled = false; });
  }
  run.addEventListener("click", segment);

  /* pointer: tap to pick a subject, or drag/pinch to place it on a background */
  var pointers = {}, drag = null, pinch = null;
  function pcount() { return Object.keys(pointers).length; }
  function pvals() { return Object.keys(pointers).map(function (k) { return pointers[k]; }); }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function placing() { return !!(mask && fill() !== "none" && !busy); }
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || busy || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (placing()) {
      pointers[e.pointerId] = S.canvasPoint(canvas, e);
      if (pcount() === 1) {
        var srcW = preview.width, srcH = preview.height, sz = outSize(srcW, srcH), b = boundsOf(), pl = place(sz.W, sz.H, srcW, srcH, b);
        var k = canvas.width / sz.W;
        drag = { x: pointers[e.pointerId].x, y: pointers[e.pointerId].y, px: +pxI.value, py: +pyI.value, slopX: (sz.W - pl.dw) * k, slopY: (sz.H - pl.dh) * k, k: k, sz: sz, srcW: srcW, srcH: srcH, b: b };
      } else if (pcount() === 2) {
        var pts2 = pvals(); pinch = { d: dist(pts2[0], pts2[1]), zoom: +zoom.value, mid: mid(pts2[0], pts2[1]), px: +pxI.value, py: +pyI.value }; drag = null;
      }
      canvas.setPointerCapture(e.pointerId); canvas.classList.add("s3-grabbing"); e.preventDefault(); return;
    }
    if (val("mode") !== "tap") return;
    if (mask && crop.checked) { S.say("Turn off Crop to the cut-out to tap more parts."); return; }
    var q = S.canvasPoint(canvas, e), p = { x: S.clamp(q.x / canvas.width, 0, 1), y: S.clamp(q.y / canvas.height, 0, 1) };
    if (!mask) pts = [p]; else pts.push(p);
    e.preventDefault(); draw();
    if (mask) segment(); else S.say("Point set. Press Remove background.");
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!pointers[e.pointerId]) return;
    pointers[e.pointerId] = S.canvasPoint(canvas, e);
    if (pinch && pcount() >= 2) {
      var pts2 = pvals(), d = dist(pts2[0], pts2[1]);
      if (d > 1) { zoom.value = S.clamp(Math.round(pinch.zoom * (d / pinch.d)), 40, 220); placed = true; draw(); }
    } else if (drag && pcount() === 1) {
      var p = pointers[e.pointerId];
      if (drag.slopX > 0) pxI.value = S.clamp(drag.px + (p.x - drag.x) / drag.slopX * 100, 0, 100);
      if (drag.slopY > 0) pyI.value = S.clamp(drag.py + (p.y - drag.y) / drag.slopY * 100, 0, 100);
      placed = true; draw();
    }
  });
  function endPtr(e) { delete pointers[e.pointerId]; if (pcount() < 2) pinch = null; if (pcount() === 0) { drag = null; canvas.classList.remove("s3-grabbing"); } }
  canvas.addEventListener("pointerup", endPtr);
  canvas.addEventListener("pointercancel", endPtr);
  canvas.addEventListener("lostpointercapture", endPtr);
  canvas.addEventListener("keydown", function (e) {
    if (placing()) {
      var d = e.shiftKey ? 8 : 2, move = { ArrowLeft: [pxI, -d], ArrowRight: [pxI, d], ArrowUp: [pyI, -d], ArrowDown: [pyI, d] }[e.key];
      if (move) { e.preventDefault(); move[0].value = S.clamp(+move[0].value + move[1], 0, 100); placed = true; draw(); return; }
      if (e.key === "+" || e.key === "=") { e.preventDefault(); zoom.value = S.clamp(+zoom.value + (e.shiftKey ? 10 : 4), 40, 220); placed = true; draw(); return; }
      if (e.key === "-" || e.key === "_") { e.preventDefault(); zoom.value = S.clamp(+zoom.value - (e.shiftKey ? 10 : 4), 40, 220); placed = true; draw(); return; }
    }
    if ((e.key === "Enter" || e.key === " ") && img) { e.preventDefault(); segment(); }
  });

  document.querySelectorAll('input[name="mode"]').forEach(function (r) {
    r.addEventListener("change", function () { if (mask) segment(); else draw(); });
  });
  document.querySelectorAll('input[name="bg"]').forEach(function (r) {
    r.addEventListener("change", function () {
      if (fill() === "scene") { paintThumbs(); $("st-size-scene").checked = true; placed = false; }
      if (fill() !== "none" && mask && !placed) {
        var srcW = preview.width, srcH = preview.height, sz = outSize(srcW, srcH);
        defaultPlace(sz.W, sz.H, srcW, srcH, boundsOf());
      }
      if (fill() === "none") { shadow.value = 0; }
      draw(); S.say(r.nextElementSibling.textContent + " selected.");
    });
  });
  document.querySelectorAll('input[name="size"]').forEach(function (r) {
    r.addEventListener("change", function () {
      if (mask) { placed = false; var srcW = preview.width, srcH = preview.height, sz = outSize(srcW, srcH); defaultPlace(sz.W, sz.H, srcW, srcH, boundsOf()); }
      draw();
    });
  });
  bgc.addEventListener("input", function () { solid = bgc.value; grad = null; placedKeep(); draw(); });
  [cut, soft, zoom, pxI, pyI, shadow].forEach(function (el) { el.addEventListener("input", function () { if (el === zoom || el === pxI || el === pyI || el === shadow) placed = true; draw(); }); });
  crop.addEventListener("change", draw);

  function startOver(say) { gen++; mask = null; cutCache.key = ""; pts = [{ x: .5, y: .55 }]; busy = false; prog.hidden = true; placed = false; zoom.value = 100; pxI.value = 50; pyI.value = 58; shadow.value = 0; draw(); if (say) S.say("Cleared. Tap what you want to keep."); }
  $("st-reset").addEventListener("click", function () { startOver(true); });
  function setImage(d, f, msg) {
    img = d.image; file = f;
    var k = Math.min(1, PREVIEW_MAX / Math.max(img.width, img.height));
    preview = document.createElement("canvas"); preview.width = Math.round(img.width * k); preview.height = Math.round(img.height * k);
    preview.getContext("2d").drawImage(img, 0, 0, preview.width, preview.height);
    startOver(false); S.say(msg);
  }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my === gen) setImage(d, files[0], "Photo opened. Tap what you want to keep, then press Remove background."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img || !mask) return null;
      var tag = fill() === "scene" ? "-" + sceneId : fill() === "color" ? (grad ? "-gradient" : "-bg") : "-cutout";
      return S.toBlob(compose(img, img.width, img.height), "image/png").then(function (b) { return { blob: b, name: S.baseName(file, tag) + ".png" }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-portrait.jpg?v=20261207-studio3").then(function (b) {
      return S.decode(b).then(function (d) { if (my === gen) setImage(d, new File([b], "example-portrait.jpg", { type: "image/jpeg" }), "Example photo loaded: a generated photo, not a real person. Press Remove background."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  draw(); example();
})();

/* Device Frame: a screenshot inside a simple, generic phone, tablet or laptop frame (no brand, no logo), on a transparent,
   solid or gradient background, with padding and a shadow. You can crop the screenshot, then fit or fill the screen,
   zoom and drag. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d"), c1 = $("st-c1"), c2 = $("st-c2"), pad = $("st-pad"), shadow = $("st-shadow");
  var zoom = $("st-zoom"), pxI = $("st-px"), pyI = $("st-py");
  var img = null, file = null, gen = 0, raf = 0, isExample = "", PREVIEW_MAX = 1400, ZMIN = 40, ZMAX = 400;
  var crop = null, applied = null, edgeCache = { key: "", color: "#000000" };
  var COL = { black: ["#16161a", "#34343c", "#0b0b0d"], silver: ["#c9ccd1", "#e6e8eb", "#9a9ea6"], white: ["#f4f4f5", "#ffffff", "#c8c8cf"] };
  function val(n) { var el = document.querySelector('input[name="' + n + '"]:checked'); return el ? el.value : ""; }
  function cropping() { return val("view") === "crop"; }
  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); else c.rect(x, y, w, h); }
  /* Geometry of the device for a screen width sw (px). */
  function device(sw) {
    var dev = val("dev"), land = val("orient") === "landscape" && dev !== "laptop", g = {};
    if (dev === "phone") { g.sa = 9 / 19.5; g.b = .04; g.r = .15; g.cam = "hole"; }
    else if (dev === "tablet") { g.sa = 3 / 4; g.b = .055; g.r = .065; g.cam = "bezel"; }
    else { g.sa = 16 / 10; g.b = .028; g.r = .03; g.cam = "lid"; }
    if (land) g.sa = 1 / g.sa;
    var shortSide = land ? sw / g.sa : sw;
    var scrW = sw, scrH = sw / g.sa, b = (dev === "laptop" ? sw : shortSide) * g.b;
    g.land = land; g.dev = dev; g.scrW = scrW; g.scrH = scrH; g.bz = b;
    g.top = dev === "laptop" ? b * 1.5 : b; g.bot = dev === "laptop" ? b * 1.3 : b;
    g.W = scrW + 2 * b; g.H = scrH + g.top + g.bot; g.R = (dev === "laptop" ? sw : shortSide) * g.r;
    g.baseH = dev === "laptop" ? g.W * .045 : 0; g.baseOver = dev === "laptop" ? g.W * .07 : 0;
    g.totalW = g.W + 2 * g.baseOver; g.totalH = g.H + g.baseH;
    return g;
  }
  function screenWidth() {
    var land = val("orient") === "landscape" && val("dev") !== "laptop";
    if (val("dev") === "laptop") return S.clamp(img.width, 1000, 2400);
    return land ? S.clamp(img.width, 1000, 3200) : S.clamp(img.width, 600, 1600);
  }
  /* User padding plus extra room so a drop shadow is not clipped to a square canvas edge. */
  function margins(g) {
    var P = pad.value / 100 * Math.max(g.totalW, g.totalH), blur = 0, offY = 0;
    if (shadow.checked) { blur = g.totalW * .045; offY = g.totalW * .02; }
    var spread = blur * 3;
    return { pad: P, left: P + spread, right: P + spread, top: P + spread, bot: P + spread + offY, blur: blur, offY: offY };
  }
  function fullRect() { return { x: 0, y: 0, w: img.width, h: img.height }; }
  function src() { return applied || fullRect(); }
  function screenAspect() { var g = device(screenWidth()); return g.scrW / g.scrH; }
  function wantedAspect() { return val("aspect") === "screen" ? screenAspect() : 0; }
  /* Largest rectangle of aspect a inside the image, centred on (cx, cy) when possible. */
  function maxAspectRect(a, cx, cy) {
    var nw = Math.min(img.width, img.height * a), nh = nw / a;
    if (nh > img.height) { nh = img.height; nw = nh * a; }
    return { x: S.clamp(cx - nw / 2, 0, img.width - nw), y: S.clamp(cy - nh / 2, 0, img.height - nh), w: nw, h: nh };
  }
  function applyAspect(box) {
    var a = wantedAspect();
    if (!a || !box) return box;
    return maxAspectRect(a, box.x + box.w / 2, box.y + box.h / 2);
  }
  function clampCrop(b) {
    var min = 24;
    b.w = S.clamp(b.w, min, img.width);
    b.h = S.clamp(b.h, min, img.height);
    b.x = S.clamp(b.x, 0, img.width - b.w);
    b.y = S.clamp(b.y, 0, img.height - b.h);
    return b;
  }
  /* Average colour of the source rectangle's edges, used for letterbox bars. */
  function edgeColor(r) {
    var key = [r.x, r.y, r.w, r.h, img.width, img.height].join(",");
    if (edgeCache.key === key) return edgeCache.color;
    var k = Math.min(1, 80 / Math.max(r.w, r.h)), sw = Math.max(2, Math.round(r.w * k)), sh = Math.max(2, Math.round(r.h * k));
    var c = document.createElement("canvas"); c.width = sw; c.height = sh;
    var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, sw, sh);
    var d, i;
    try { d = x.getImageData(0, 0, sw, sh).data; } catch (e) { edgeCache = { key: key, color: "#000000" }; return edgeCache.color; }
    var R = 0, G = 0, B = 0, n = 0;
    function add(i0) { R += d[i0]; G += d[i0 + 1]; B += d[i0 + 2]; n++; }
    for (i = 0; i < sw; i++) { add(i * 4); add(((sh - 1) * sw + i) * 4); }
    for (i = 1; i < sh - 1; i++) { add(i * sw * 4); add((i * sw + sw - 1) * 4); }
    edgeCache = { key: key, color: n ? "rgb(" + Math.round(R / n) + "," + Math.round(G / n) + "," + Math.round(B / n) + ")" : "#000000" };
    return edgeCache.color;
  }
  /* Place the (cropped) screenshot in the device screen. 100% zoom is contain (Fit) or cover (Fill). */
  function place(g, sx, sy) {
    var r = src(), z = (+zoom.value || 100) / 100, ia = r.w / r.h, sa = g.scrW / g.scrH, dw, dh;
    if (val("fit") === "fill") {
      if (ia > sa) { dh = g.scrH * z; dw = dh * ia; } else { dw = g.scrW * z; dh = dw / ia; }
    } else {
      if (ia > sa) { dw = g.scrW * z; dh = dw / ia; } else { dh = g.scrH * z; dw = dh * ia; }
    }
    return { r: r, dw: dw, dh: dh, x: sx + (g.scrW - dw) * ((+pxI.value || 50) / 100), y: sy + (g.scrH - dh) * ((+pyI.value || 50) / 100) };
  }
  function render(c, k) {
    var g = device(screenWidth()), sc = k || 1, m = margins(g);
    var W = Math.round((g.totalW + m.left + m.right) * sc), H = Math.round((g.totalH + m.top + m.bot) * sc);
    c.canvas.width = W; c.canvas.height = H; c.save(); c.scale(sc, sc); c.imageSmoothingQuality = "high";
    var bg = val("bg"), TW = W / sc + 1, TH = H / sc + 1;
    if (bg === "solid") { c.fillStyle = c1.value; c.fillRect(0, 0, TW, TH); }
    else if (bg === "grad") { var lg = c.createLinearGradient(0, 0, TW, TH); lg.addColorStop(0, c1.value); lg.addColorStop(1, c2.value); c.fillStyle = lg; c.fillRect(0, 0, TW, TH); }
    var fc = COL[val("fc")], x0 = m.left + g.baseOver, y0 = m.top;
    /* body (with shadow along the same rounded path; no backing fill on transparent) */
    c.save();
    if (shadow.checked) { c.shadowColor = "rgba(0,0,0,.32)"; c.shadowBlur = m.blur; c.shadowOffsetY = m.offY; }
    c.fillStyle = fc[0]; rr(c, x0, y0, g.W, g.H, g.R); c.fill();
    if (g.dev === "laptop") { rr(c, m.left, y0 + g.H - g.baseH * .1, g.totalW, g.baseH, g.baseH * .5); c.fill(); }
    c.restore();
    /* thin edge highlight */
    c.lineWidth = Math.max(1, g.W * .003); c.strokeStyle = fc[1]; rr(c, x0 + c.lineWidth / 2, y0 + c.lineWidth / 2, g.W - c.lineWidth, g.H - c.lineWidth, g.R); c.stroke();
    if (g.dev === "laptop") {
      var bx = m.left, by = y0 + g.H - g.baseH * .1, bw = g.totalW, bh = g.baseH;
      var lgb = c.createLinearGradient(0, by, 0, by + bh); lgb.addColorStop(0, fc[1]); lgb.addColorStop(1, fc[2]);
      c.fillStyle = lgb; rr(c, bx, by, bw, bh, bh * .5); c.fill();
      c.fillStyle = fc[2]; rr(c, bx + bw / 2 - bw * .07, by, bw * .14, bh * .35, bh * .3); c.fill();
    }
    if (g.dev !== "laptop") { /* side buttons */
      c.fillStyle = fc[2]; var bt = g.W * .012;
      if (!g.land) { rr(c, x0 + g.W - bt * .3, y0 + g.H * .2, bt, g.H * .09, bt / 2); c.fill(); rr(c, x0 - bt * .7, y0 + g.H * .17, bt, g.H * .06, bt / 2); c.fill(); }
      else { rr(c, x0 + g.W * .18, y0 - bt * .7, g.W * .09, bt, bt / 2); c.fill(); }
    }
    /* screen */
    var sx = x0 + g.bz, sy = y0 + g.top, sR = g.dev === "laptop" ? g.bz * .3 : Math.max(0, g.R - g.bz);
    var pl = place(g, sx, sy);
    c.save(); rr(c, sx, sy, g.scrW, g.scrH, sR); c.clip();
    c.fillStyle = edgeColor(pl.r); c.fillRect(sx, sy, g.scrW, g.scrH);
    c.drawImage(img, pl.r.x, pl.r.y, pl.r.w, pl.r.h, pl.x, pl.y, pl.dw, pl.dh);
    c.restore();
    /* generic camera dot */
    c.fillStyle = "#050507";
    var cr = Math.max(3, Math.min(g.scrW, g.scrH) * .016);
    if (g.cam === "hole") { c.beginPath(); if (g.land) c.arc(sx + cr * 3.2, sy + g.scrH / 2, cr, 0, Math.PI * 2); else c.arc(sx + g.scrW / 2, sy + cr * 3.2, cr, 0, Math.PI * 2); c.fill(); }
    else { c.fillStyle = val("fc") === "black" ? "#2c2c33" : "#5b5d63"; c.beginPath(); if (g.land) c.arc(x0 + g.bz / 2, y0 + g.H / 2, Math.min(g.bz * .18, cr), 0, Math.PI * 2); else c.arc(x0 + g.W / 2, y0 + g.top / 2, Math.min(g.top * .18, cr), 0, Math.PI * 2); c.fill(); }
    c.restore();
  }
  function renderCrop() {
    var k = Math.min(1, PREVIEW_MAX / Math.max(img.width, img.height));
    var W = Math.max(1, Math.round(img.width * k)), H = Math.max(1, Math.round(img.height * k));
    canvas.width = W; canvas.height = H;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, W, H);
    var b = crop || fullRect(), x = b.x * k, y = b.y * k, w = b.w * k, h = b.h * k;
    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.fillRect(0, 0, W, y); ctx.fillRect(0, y, x, h); ctx.fillRect(x + w, y, W - x - w, h); ctx.fillRect(0, y + h, W, H - y - h);
    var u = Math.max(1, W / 400);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 * u; ctx.strokeRect(x, y, w, h);
    var hs = Math.max(18, 22 * u), pts = [
      [x, y], [x + w / 2, y], [x + w, y],
      [x, y + h / 2], [x + w, y + h / 2],
      [x, y + h], [x + w / 2, y + h], [x + w, y + h]
    ];
    pts.forEach(function (p) {
      ctx.fillStyle = "#fff"; ctx.fillRect(p[0] - hs / 2, p[1] - hs / 2, hs, hs);
      ctx.lineWidth = 2 * u; ctx.strokeStyle = "#d62828"; ctx.strokeRect(p[0] - hs / 2, p[1] - hs / 2, hs, hs);
    });
  }
  function outputs() {
    $("st-pad-o").textContent = pad.value + "%";
    $("st-zoom-o").textContent = zoom.value + "%";
    $("st-px-o").textContent = Math.round(pxI.value) + "%";
    $("st-py-o").textContent = Math.round(pyI.value) + "%";
    var bg = val("bg");
    $("st-c1-f").hidden = bg === "none"; $("st-c2-f").hidden = bg !== "grad";
    var lap = val("dev") === "laptop"; document.querySelectorAll('input[name="orient"]').forEach(function (r) { r.disabled = lap; });
    var cropMode = cropping();
    $("st-crop-f").hidden = !cropMode; $("st-place-f").hidden = cropMode;
    canvas.classList.toggle("s3-grab", !cropMode);
    canvas.setAttribute("aria-label", cropMode
      ? "Crop the screenshot. Drag the box or its handles, then press Apply."
      : "Preview of your screenshot in a device frame. Drag to move it, pinch or use the scroll wheel to zoom.");
  }
  function draw() {
    outputs(); if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      if (cropping()) renderCrop();
      else {
        var g = device(screenWidth()), m = margins(g), k = Math.min(1, PREVIEW_MAX / Math.max(g.totalW + m.left + m.right, g.totalH + m.top + m.bot));
        render(ctx, k);
      }
      $("st-download").disabled = false; $("st-share").disabled = false;
    });
  }
  function resetPlace() {
    zoom.value = 100; pxI.value = 50; pyI.value = 50; draw(); S.say("Position reset.");
  }
  function resetCropBox(msg) {
    crop = val("aspect") === "screen" ? maxAspectRect(screenAspect(), img.width / 2, img.height / 2) : fullRect();
    applied = null; edgeCache.key = ""; draw(); S.say(msg || "Crop reset to the full image.");
  }
  function applyCrop() {
    if (!img || !crop) return;
    clampCrop(crop);
    applied = { x: crop.x, y: crop.y, w: crop.w, h: crop.h };
    edgeCache.key = "";
    zoom.value = 100; pxI.value = 50; pyI.value = 50;
    $("st-view-frame").checked = true;
    draw(); S.say("Crop applied: " + Math.round(applied.w) + " × " + Math.round(applied.h) + ".");
  }
  /* ---- pointer: crop handles, or drag/pinch to place the screenshot ---- */
  var pointers = {}, drag = null, pinch = null;
  function pcount() { return Object.keys(pointers).length; }
  function pvals() { return Object.keys(pointers).map(function (k) { return pointers[k]; }); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function imgPoint(e) {
    var p = S.canvasPoint(canvas, e), k = canvas.width / img.width;
    return { x: S.clamp(p.x / k, 0, img.width), y: S.clamp(p.y / k, 0, img.height) };
  }
  function hitCrop(p) {
    var b = crop, k = canvas.getBoundingClientRect().width / img.width, tol = 28 / k;
    var L = Math.abs(p.x - b.x) < tol, R = Math.abs(p.x - b.x - b.w) < tol, T = Math.abs(p.y - b.y) < tol, B = Math.abs(p.y - b.y - b.h) < tol;
    var inX = p.x > b.x - tol && p.x < b.x + b.w + tol, inY = p.y > b.y - tol && p.y < b.y + b.h + tol;
    return { l: L && inY, r: R && inY && !L, t: T && inX, b: B && inX && !T, in: inX && inY };
  }
  /* Resize a box with optional aspect lock, keeping the opposite edge or corner fixed. */
  function resizeBox(c0, e, dx, dy) {
    var n = { x: c0.x, y: c0.y, w: c0.w, h: c0.h }, a = wantedAspect(), min = 24;
    if (e.l) { n.x = S.clamp(c0.x + dx, 0, c0.x + c0.w - min); n.w = c0.x + c0.w - n.x; }
    if (e.r) n.w = S.clamp(c0.w + dx, min, img.width - c0.x);
    if (e.t) { n.y = S.clamp(c0.y + dy, 0, c0.y + c0.h - min); n.h = c0.y + c0.h - n.y; }
    if (e.b) n.h = S.clamp(c0.h + dy, min, img.height - c0.y);
    if (a) {
      var corner = (e.l || e.r) && (e.t || e.b);
      if (corner) {
        var fromW = Math.abs((e.r ? n.x + n.w : n.x) - (e.r ? c0.x : c0.x + c0.w));
        n.w = fromW; n.h = n.w / a;
        if (e.l) n.x = (c0.x + c0.w) - n.w;
        if (e.t) n.y = (c0.y + c0.h) - n.h;
      } else if (e.l || e.r) {
        n.h = n.w / a; n.y = c0.y + (c0.h - n.h) / 2;
      } else if (e.t || e.b) {
        n.w = n.h * a; n.x = c0.x + (c0.w - n.w) / 2;
      }
      if (n.w > img.width) { n.w = img.width; n.h = n.w / a; }
      if (n.h > img.height) { n.h = img.height; n.w = n.h * a; }
      if (n.x < 0) n.x = 0;
      if (n.y < 0) n.y = 0;
      if (n.x + n.w > img.width) n.x = img.width - n.w;
      if (n.y + n.h > img.height) n.y = img.height - n.h;
    }
    return clampCrop(n);
  }
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (cropping()) {
      var p = imgPoint(e), h = hitCrop(p);
      if (!h.l && !h.r && !h.t && !h.b && !h.in) return;
      drag = { kind: "crop", e: h, move: !h.l && !h.r && !h.t && !h.b, p: p, c: { x: crop.x, y: crop.y, w: crop.w, h: crop.h } };
      canvas.setPointerCapture(e.pointerId); e.preventDefault(); return;
    }
    pointers[e.pointerId] = S.canvasPoint(canvas, e);
    if (pcount() === 1) {
      var g = device(screenWidth()), m = margins(g), k = canvas.width / (g.totalW + m.left + m.right);
      var sx = (m.left + g.baseOver + g.bz) * k, sy = (m.top + g.top) * k;
      var pl = place(g, m.left + g.baseOver + g.bz, m.top + g.top);
      drag = { kind: "place", x: pointers[e.pointerId].x, y: pointers[e.pointerId].y, px: +pxI.value, py: +pyI.value, slopX: (g.scrW - pl.dw) * k, slopY: (g.scrH - pl.dh) * k };
    } else if (pcount() === 2) {
      var pts = pvals(); pinch = { d: dist(pts[0], pts[1]), zoom: +zoom.value }; drag = null;
    }
    canvas.setPointerCapture(e.pointerId); canvas.classList.add("s3-grabbing"); e.preventDefault();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (drag && drag.kind === "crop" && canvas.hasPointerCapture(e.pointerId)) {
      var p = imgPoint(e), dx = p.x - drag.p.x, dy = p.y - drag.p.y, c0 = drag.c, n;
      if (drag.move) n = clampCrop({ x: c0.x + dx, y: c0.y + dy, w: c0.w, h: c0.h });
      else n = resizeBox(c0, drag.e, dx, dy);
      crop = n; draw(); return;
    }
    if (!pointers[e.pointerId]) return;
    pointers[e.pointerId] = S.canvasPoint(canvas, e);
    if (pinch && pcount() >= 2) {
      var pts = pvals(), d = dist(pts[0], pts[1]);
      if (d > 1) { zoom.value = S.clamp(Math.round(pinch.zoom * (d / pinch.d)), ZMIN, ZMAX); draw(); }
    } else if (drag && drag.kind === "place" && pcount() === 1) {
      var q = pointers[e.pointerId];
      /* slop is (screen - image) in preview pixels; 0–100% covers that range, including zoomed-in overflow. */
      if (Math.abs(drag.slopX) > 0.5) pxI.value = S.clamp(drag.px + (q.x - drag.x) / drag.slopX * 100, 0, 100);
      if (Math.abs(drag.slopY) > 0.5) pyI.value = S.clamp(drag.py + (q.y - drag.y) / drag.slopY * 100, 0, 100);
      draw();
    }
  });
  function endPtr(e) {
    delete pointers[e.pointerId];
    if (pcount() < 2) pinch = null;
    if (pcount() === 0) {
      if (drag && drag.kind === "crop") S.say("Crop " + Math.round(crop.w) + " × " + Math.round(crop.h) + ". Press Apply to use it.");
      drag = null; canvas.classList.remove("s3-grabbing");
    }
  }
  canvas.addEventListener("pointerup", endPtr);
  canvas.addEventListener("pointercancel", endPtr);
  canvas.addEventListener("lostpointercapture", endPtr);
  canvas.addEventListener("wheel", function (e) {
    if (!img || cropping()) return;
    e.preventDefault();
    var step = (e.deltaY > 0 ? -8 : 8) * (e.shiftKey ? 2 : 1);
    zoom.value = S.clamp(+zoom.value + step, ZMIN, ZMAX);
    draw();
  }, { passive: false });
  canvas.addEventListener("keydown", function (e) {
    if (!img) return;
    if (cropping()) {
      var step = (e.shiftKey ? 40 : 8) * img.width / 780, move = { ArrowUp: ["y", -step], ArrowDown: ["y", step], ArrowLeft: ["x", -step], ArrowRight: ["x", step] }[e.key];
      if (!move) return;
      e.preventDefault(); crop[move[0]] += move[1]; clampCrop(crop); if (wantedAspect()) crop = applyAspect(crop); draw(); return;
    }
    var d = e.shiftKey ? 8 : 2, mv = { ArrowLeft: [pxI, -d], ArrowRight: [pxI, d], ArrowUp: [pyI, -d], ArrowDown: [pyI, d] }[e.key];
    if (mv) { e.preventDefault(); mv[0].value = S.clamp(+mv[0].value + mv[1], 0, 100); draw(); return; }
    if (e.key === "+" || e.key === "=") { e.preventDefault(); zoom.value = S.clamp(+zoom.value + (e.shiftKey ? 20 : 8), ZMIN, ZMAX); draw(); return; }
    if (e.key === "-" || e.key === "_") { e.preventDefault(); zoom.value = S.clamp(+zoom.value - (e.shiftKey ? 20 : 8), ZMIN, ZMAX); draw(); }
  });
  document.querySelectorAll("#st-form input").forEach(function (el) { el.addEventListener("input", draw); el.addEventListener("change", draw); });
  document.querySelectorAll('input[name="view"]').forEach(function (r) {
    r.addEventListener("change", function () {
      if (cropping()) {
        crop = applied ? { x: applied.x, y: applied.y, w: applied.w, h: applied.h } : fullRect();
        if (wantedAspect()) crop = applyAspect(crop);
        S.say("Drag the box or its handles, then press Apply.");
      }
      draw();
    });
  });
  document.querySelectorAll('input[name="aspect"]').forEach(function (r) {
    r.addEventListener("change", function () {
      if (!img) return;
      if (val("aspect") === "screen") { crop = applyAspect(crop || fullRect()); S.say("Crop locked to the screen ratio."); }
      else S.say("Crop is free.");
      draw();
    });
  });
  document.querySelectorAll('input[name="dev"], input[name="orient"]').forEach(function (r) {
    r.addEventListener("change", function () {
      if (cropping() && val("aspect") === "screen" && crop) crop = applyAspect(crop);
    });
  });
  document.querySelectorAll('input[name="dev"]').forEach(function (r) {
    r.addEventListener("change", function () {
      var wide = r.value === "laptop";
      if (isExample && (isExample === "wide") !== wide) loadExample(wide ? "wide" : "phone");
    });
  });
  $("st-reset").addEventListener("click", function () { if (img) resetPlace(); });
  $("st-crop-apply").addEventListener("click", applyCrop);
  $("st-crop-reset").addEventListener("click", function () { if (img) resetCropBox(); });
  function setImage(d, f, msg) {
    img = d.image; file = f; crop = fullRect(); applied = null; edgeCache.key = "";
    zoom.value = 100; pxI.value = 50; pyI.value = 50;
    $("st-view-frame").checked = true;
    draw(); S.say(msg);
  }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) {
      if (my !== gen) return; isExample = "";
      setImage(d, files[0], "Screenshot opened. Fit shows all of it. Switch to Crop to trim it first.");
    }).catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var c = document.createElement("canvas"); render(c.getContext("2d"), 1);
      return S.toBlob(c, "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-" + val("dev")) + ".png" }; });
    }
  });
  function loadExample(kind) {
    var my = ++gen, url = kind === "wide" ? "/frame/example-desktop.webp?v=20261207-studio3" : "/frame/example-phone.webp?v=20261207-studio3";
    S.fetchBlob(url).then(function (b) {
      return S.decode(b).then(function (d) {
        if (my === gen) {
          isExample = kind;
          setImage(d, new File([b], kind === "wide" ? "example-desktop.png" : "example-phone.png", { type: "image/png" }), "Example screenshot loaded: made-up data.");
        }
      });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", function () { loadExample(val("dev") === "laptop" ? "wide" : "phone"); });
  outputs(); loadExample("phone");
})();

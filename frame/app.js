/* Device Frame: a screenshot inside a simple, generic phone, tablet or laptop frame (no brand, no logo), on a transparent,
   solid or gradient background, with padding and a shadow. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d"), c1 = $("st-c1"), c2 = $("st-c2"), pad = $("st-pad"), shadow = $("st-shadow");
  var img = null, file = null, gen = 0, raf = 0, isExample = "", PREVIEW_MAX = 1400;
  var COL = { black: ["#16161a", "#34343c", "#0b0b0d"], silver: ["#c9ccd1", "#e6e8eb", "#9a9ea6"], white: ["#f4f4f5", "#ffffff", "#c8c8cf"] };
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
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
  function screenWidth(g0) {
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
    c.save(); rr(c, sx, sy, g.scrW, g.scrH, sR); c.clip(); c.fillStyle = "#000"; c.fillRect(sx, sy, g.scrW, g.scrH);
    var ia = img.width / img.height, sa = g.scrW / g.scrH, dw, dh;
    if ((val("fit") === "fill") === (ia > sa)) { dh = g.scrH; dw = dh * ia; } else { dw = g.scrW; dh = dw / ia; }
    c.drawImage(img, sx + (g.scrW - dw) / 2, val("fit") === "fill" ? sy : sy + (g.scrH - dh) / 2, dw, dh);
    c.restore();
    /* generic camera dot */
    c.fillStyle = "#050507";
    var cr = Math.max(3, Math.min(g.scrW, g.scrH) * .016);
    if (g.cam === "hole") { c.beginPath(); if (g.land) c.arc(sx + cr * 3.2, sy + g.scrH / 2, cr, 0, Math.PI * 2); else c.arc(sx + g.scrW / 2, sy + cr * 3.2, cr, 0, Math.PI * 2); c.fill(); }
    else { c.fillStyle = val("fc") === "black" ? "#2c2c33" : "#5b5d63"; c.beginPath(); if (g.land) c.arc(x0 + g.bz / 2, y0 + g.H / 2, Math.min(g.bz * .18, cr), 0, Math.PI * 2); else c.arc(x0 + g.W / 2, y0 + g.top / 2, Math.min(g.top * .18, cr), 0, Math.PI * 2); c.fill(); }
    c.restore();
  }
  function outputs() {
    $("st-pad-o").textContent = pad.value + "%"; var bg = val("bg");
    $("st-c1-f").hidden = bg === "none"; $("st-c2-f").hidden = bg !== "grad";
    var lap = val("dev") === "laptop"; document.querySelectorAll('input[name="orient"]').forEach(function (r) { r.disabled = lap; });
  }
  function draw() {
    outputs(); if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var g = device(screenWidth()), m = margins(g), k = Math.min(1, PREVIEW_MAX / Math.max(g.totalW + m.left + m.right, g.totalH + m.top + m.bot));
      render(ctx, k); $("st-download").disabled = false; $("st-share").disabled = false;
    });
  }
  document.querySelectorAll("#st-form input").forEach(function (el) { el.addEventListener("input", draw); el.addEventListener("change", draw); });
  document.querySelectorAll('input[name="dev"]').forEach(function (r) {
    r.addEventListener("change", function () {
      var wide = r.value === "laptop";
      if (isExample && (isExample === "wide") !== wide) loadExample(wide ? "wide" : "phone"); else draw();
    });
  });
  function setImage(d, f, msg) { img = d.image; file = f; draw(); S.say(msg); }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) {
      if (my !== gen) return; isExample = "";
      if (d.width > d.height * 1.2 && val("dev") === "phone") { $("st-dev-laptop").checked = true; }
      setImage(d, files[0], "Screenshot opened.");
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
      return S.decode(b).then(function (d) { if (my === gen) { isExample = kind; setImage(d, new File([b], kind === "wide" ? "example-desktop.png" : "example-phone.png", { type: "image/png" }), "Example screenshot loaded: made-up data."); } });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", function () { loadExample(val("dev") === "laptop" ? "wide" : "phone"); });
  outputs(); loadExample("phone");
})();

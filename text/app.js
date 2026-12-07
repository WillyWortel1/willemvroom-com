/* Text on Photo: a heading or caption on a photo with font, size, colour, shadow, an optional band and position
   (drag or sliders). The Poster font is Anton, self-hosted under /meme/ (SIL OFL). Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var txt = $("st-text"), size = $("st-size"), width = $("st-width"), col = $("st-color"), sh = $("st-shadow"), band = $("st-band"), bandc = $("st-bandc"), bando = $("st-bando");
  var xI = $("st-x"), yI = $("st-y"), bold = $("st-bold");
  var img = null, file = null, preview = null, gen = 0, raf = 0, box = null, PREVIEW_MAX = 1600, posterReady = false;
  var FONTS = { sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif', serif: 'Georgia, "Times New Roman", ui-serif, serif', poster: 'Anton, "Arial Narrow", Impact, sans-serif', mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' };
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function loadPoster() {
    if (posterReady || !window.FontFace) return Promise.resolve();
    var f = new FontFace("Anton", "url(/meme/Anton-Regular-latin.woff2) format('woff2')");
    return f.load().then(function (ff) { document.fonts.add(ff); posterReady = true; }).catch(function () {});
  }
  function fontFor(px) { var f = val("font"); return (f === "poster" ? "400 " : bold.checked ? "700 " : "400 ") + Math.round(px) + "px " + FONTS[f]; }
  function wrap(c, maxW) {
    var out = [];
    txt.value.split(/\r?\n/).forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), line = "";
      if (!words.length) { out.push(""); return; }
      words.forEach(function (w) {
        var t = line ? line + " " + w : w;
        if (line && c.measureText(t).width > maxW) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }
  /* Lay out and draw the text block on a canvas of W × H. Returns the block rectangle. */
  function render(c, W, H, src) {
    c.drawImage(src, 0, 0, W, H);
    var fs = H * size.value / 100, lh = fs * (val("font") === "poster" ? 1.1 : 1.2), maxW = W * width.value / 100;
    c.font = fontFor(fs); c.textBaseline = "alphabetic";
    var lines = wrap(c, maxW), ws = lines.map(function (l) { return c.measureText(l).width; });
    var bw = Math.min(W, Math.max.apply(null, ws.concat([1]))), bh = lh * lines.length, pad = band.checked ? fs * .4 : 0;
    var bx = pad + (W - bw - 2 * pad) * xI.value / 100, by = pad + (H - bh - 2 * pad) * yI.value / 100;
    if (band.checked) {
      c.save(); c.globalAlpha = bando.value / 100; c.fillStyle = bandc.value; c.beginPath();
      if (c.roundRect) c.roundRect(bx - pad, by - pad, bw + 2 * pad, bh + 2 * pad, fs * .25); else c.rect(bx - pad, by - pad, bw + 2 * pad, bh + 2 * pad);
      c.fill(); c.restore();
    }
    var s = sh.value / 100, al = val("align");
    c.save(); c.fillStyle = col.value;
    if (s > 0) { c.shadowColor = "rgba(0,0,0," + (.35 + .45 * s).toFixed(2) + ")"; c.shadowBlur = fs * .3 * s; c.shadowOffsetY = fs * .06 * s; }
    lines.forEach(function (l, i) {
      var x = al === "left" ? bx : al === "right" ? bx + bw - ws[i] : bx + (bw - ws[i]) / 2;
      c.fillText(l, x, by + lh * i + fs * .9);
    });
    c.restore();
    return { x: bx - pad, y: by - pad, w: bw + 2 * pad, h: bh + 2 * pad, bw: bw, bh: bh, pad: pad };
  }
  function outputs() {
    $("st-size-o").textContent = (+size.value) + "%"; $("st-width-o").textContent = width.value + "%"; $("st-shadow-o").textContent = sh.value;
    $("st-x-o").textContent = Math.round(xI.value) + "%"; $("st-y-o").textContent = Math.round(yI.value) + "%"; $("st-bando-o").textContent = bando.value + "%";
    $("st-bandc-f").hidden = $("st-bando-f").hidden = !band.checked; bold.disabled = val("font") === "poster";
  }
  function draw() {
    outputs(); if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      if (canvas.width !== preview.width) canvas.width = preview.width; if (canvas.height !== preview.height) canvas.height = preview.height;
      box = render(ctx, preview.width, preview.height, preview);
      $("st-download").disabled = false; $("st-share").disabled = false;
    });
  }
  document.querySelectorAll("#st-form input, #st-form textarea").forEach(function (el) { el.addEventListener("input", draw); el.addEventListener("change", draw); });
  document.querySelectorAll('input[name="font"]').forEach(function (r) { r.addEventListener("change", function () { if (r.value === "poster") loadPoster().then(draw); }); });
  /* drag the text block (pointer capture: finger and mouse) */
  var drag = null;
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || !box || (e.pointerType === "mouse" && e.button !== 0)) return;
    var p = S.canvasPoint(canvas, e), slack = canvas.width * .03;
    if (p.x < box.x - slack || p.x > box.x + box.w + slack || p.y < box.y - slack || p.y > box.y + box.h + slack) {
      /* tap outside the text: move the block's centre there */
      setFromXY(p.x - box.w / 2, p.y - box.h / 2); draw();
    }
    drag = { x: p.x, y: p.y, bx: box.x, by: box.y };
    canvas.setPointerCapture(e.pointerId); canvas.classList.add("s3-grabbing"); e.preventDefault();
  });
  function setFromXY(x, y) {
    var W = canvas.width, H = canvas.height, ax = W - box.w, ay = H - box.h;
    xI.value = ax > 0 ? S.clamp(x / ax * 100, 0, 100) : 50; yI.value = ay > 0 ? S.clamp(y / ay * 100, 0, 100) : 50;
  }
  canvas.addEventListener("pointermove", function (e) {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    var p = S.canvasPoint(canvas, e); setFromXY(drag.bx + p.x - drag.x, drag.by + p.y - drag.y); draw();
  });
  canvas.addEventListener("lostpointercapture", function () { if (drag) S.say("Text moved."); drag = null; canvas.classList.remove("s3-grabbing"); });
  canvas.addEventListener("keydown", function (e) {
    var d = e.shiftKey ? 10 : 2, k = { ArrowLeft: [xI, -d], ArrowRight: [xI, d], ArrowUp: [yI, -d], ArrowDown: [yI, d] }[e.key];
    if (!k || !img) return; e.preventDefault(); k[0].value = S.clamp(+k[0].value + k[1], 0, 100); draw();
  });
  function reset(say) {
    size.value = 10; width.value = 80; sh.value = 50; xI.value = 50; yI.value = 50; band.checked = false; bando.value = 60; bold.checked = true;
    $("st-align-center").checked = true; $("st-font-sans").checked = true; col.value = "#ffffff"; draw(); if (say) S.say("Style and position reset.");
  }
  $("st-reset").addEventListener("click", function () { reset(true); });
  function setImage(d, f, msg) {
    img = d.image; file = f;
    var k = Math.min(1, PREVIEW_MAX / Math.max(img.width, img.height));
    preview = document.createElement("canvas"); preview.width = Math.round(img.width * k); preview.height = Math.round(img.height * k);
    preview.getContext("2d").drawImage(img, 0, 0, preview.width, preview.height);
    draw(); S.say(msg);
  }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) {
      if (my !== gen) return;
      $("st-fmt-" + (files[0].type === "image/png" ? "png" : "jpeg")).checked = true; setImage(d, files[0], "Photo opened.");
    }).catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var type = val("fmt") === "png" ? "image/png" : "image/jpeg", c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      var cc = c.getContext("2d"); if (type === "image/jpeg") { cc.fillStyle = "#fff"; cc.fillRect(0, 0, c.width, c.height); }
      cc.imageSmoothingQuality = "high"; render(cc, c.width, c.height, img);
      return S.toBlob(c, type, .92).then(function (b) { return { blob: b, name: S.baseName(file, "-text") + "." + S.extFor(type) }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-photo.jpg?v=20261206-studio").then(function (b) {
      return S.decode(b).then(function (d) { if (my === gen) { yI.value = 22; setImage(d, new File([b], "example-photo.jpg", { type: "image/jpeg" }), "Example photo loaded. Drag the text to move it."); } });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  outputs(); example();
})();

/* Adjust: brightness, contrast, saturation, rotate 90°, flip and straighten. Pixel maths in the page, so it looks the
   same in every browser. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
  var br = $("st-bright"), ct = $("st-contrast"), sa = $("st-sat"), stv = $("st-straight");
  var fh = $("st-flip-h"), fv = $("st-flip-v");
  var img = null, file = null, gen = 0, rot = 0, flipH = false, flipV = false, preview = null, raf = 0;
  var PREVIEW_MAX = 1400;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }

  /* geometry: rotate by quarter turns, flip, then straighten (tilt and crop so no corners are empty) */
  function geom(src, scale) {
    var q = rot % 2 === 1, sw = src.width * scale, sh = src.height * scale;
    var W = Math.max(1, Math.round(q ? sh : sw)), H = Math.max(1, Math.round(q ? sw : sh));
    var out = document.createElement("canvas"); out.width = W; out.height = H;
    var c = out.getContext("2d", { willReadFrequently: true }), a = +stv.value * Math.PI / 180, t = Math.abs(a);
    var k = Math.cos(t) + Math.max(W / H, H / W) * Math.sin(t);
    c.imageSmoothingQuality = "high";
    c.translate(W / 2, H / 2); c.rotate(a); c.scale(k, k);
    c.scale(flipH ? -1 : 1, flipV ? -1 : 1); c.rotate(rot * Math.PI / 2);
    c.drawImage(src, -sw / 2, -sh / 2, sw, sh);
    return { canvas: out, ctx: c, W: W, H: H };
  }
  function lut() {
    var b = +br.value / 100 * 128, C = +ct.value * 2.55, f = (259 * (C + 255)) / (255 * (259 - C)), t = new Uint8ClampedArray(256);
    for (var i = 0; i < 256; i++) t[i] = f * (i + b - 128) + 128;
    return t;
  }
  function colour(c, W, H) {
    var b = +br.value, k = +ct.value, s = +sa.value;
    if (!b && !k && !s) return;
    var id = c.getImageData(0, 0, W, H), d = id.data, L = lut(), m = 1 + s / 100;
    for (var i = 0; i < d.length; i += 4) {
      var r = L[d[i]], g = L[d[i + 1]], bl = L[d[i + 2]];
      if (s) { var y = .2126 * r + .7152 * g + .0722 * bl; r = y + (r - y) * m; g = y + (g - y) * m; bl = y + (bl - y) * m; }
      d[i] = r; d[i + 1] = g; d[i + 2] = bl;
    }
    c.putImageData(id, 0, 0);
  }
  function render(src, scale) { var g = geom(src, scale); colour(g.ctx, g.W, g.H); return g; }
  function outputs() {
    $("st-bright-o").textContent = br.value; $("st-contrast-o").textContent = ct.value; $("st-sat-o").textContent = sa.value;
    $("st-straight-o").textContent = (+stv.value).toFixed(1).replace(/\.0$/, "") + "°";
    fh.setAttribute("aria-pressed", flipH ? "true" : "false"); fv.setAttribute("aria-pressed", flipV ? "true" : "false");
  }
  function draw() {
    outputs(); if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var g = render(preview, 1);
      if (canvas.width !== g.W) canvas.width = g.W; if (canvas.height !== g.H) canvas.height = g.H;
      ctx.drawImage(g.canvas, 0, 0);
      $("st-download").disabled = false; $("st-share").disabled = false;
    });
  }
  function setImage(d, f, msg) {
    img = d.image; file = f;
    var k = Math.min(1, PREVIEW_MAX / Math.max(img.width, img.height));
    preview = document.createElement("canvas"); preview.width = Math.round(img.width * k); preview.height = Math.round(img.height * k);
    preview.getContext("2d").drawImage(img, 0, 0, preview.width, preview.height);
    draw(); S.say(msg);
  }
  function reset(say) {
    br.value = 0; ct.value = 0; sa.value = 0; stv.value = 0; rot = 0; flipH = flipV = false; draw();
    if (say) S.say("All changes reset.");
  }
  [br, ct, sa, stv].forEach(function (el) { el.addEventListener("input", draw); });
  $("st-rot-l").addEventListener("click", function () { rot = (rot + 3) % 4; draw(); S.say("Rotated left."); });
  $("st-rot-r").addEventListener("click", function () { rot = (rot + 1) % 4; draw(); S.say("Rotated right."); });
  fh.addEventListener("click", function () { flipH = !flipH; draw(); S.say(flipH ? "Flipped horizontally." : "Horizontal flip off."); });
  fv.addEventListener("click", function () { flipV = !flipV; draw(); S.say(flipV ? "Flipped vertically." : "Vertical flip off."); });
  $("st-reset").addEventListener("click", function () { reset(true); });
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) {
      if (my !== gen) return;
      document.getElementById("st-fmt-" + (files[0].type === "image/png" ? "png" : "jpeg")).checked = true;
      reset(false); setImage(d, files[0], "Photo opened.");
    }).catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var type = val("fmt") === "png" ? "image/png" : "image/jpeg", g = render(img, 1), out = g.canvas;
      if (type === "image/jpeg") {
        var j = document.createElement("canvas"); j.width = g.W; j.height = g.H; var jc = j.getContext("2d");
        jc.fillStyle = "#fff"; jc.fillRect(0, 0, g.W, g.H); jc.drawImage(out, 0, 0); out = j;
      }
      return S.toBlob(out, type, .92).then(function (b) { return { blob: b, name: S.baseName(file, "-adjusted") + "." + S.extFor(type) }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-photo.jpg?v=20261206-studio").then(function (b) {
      return S.decode(b).then(function (d) { if (my !== gen) return; reset(false); setImage(d, new File([b], "example-photo.jpg", { type: "image/jpeg" }), "Example photo loaded."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  outputs(); example();
})();

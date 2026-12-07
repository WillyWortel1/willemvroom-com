/* Background Remover: cut a person or a tapped object out of a photo and save a PNG with transparency.
   Segmentation runs on the device with MediaPipe (see /cutout/seg.js). Nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, G = window.StudioSeg, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d"), run = $("st-run"), prog = $("st-prog");
  var cut = $("st-cut"), soft = $("st-soft"), bgc = $("st-bgc"), crop = $("st-crop");
  var img = null, file = null, preview = null, gen = 0, pts = [], mask = null, busy = false, raf = 0, PREVIEW_MAX = 1400;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function compose(src, W, H) {
    var ac = G.alphaCanvas(mask, cut.value / 100, +soft.value, W), c = document.createElement("canvas"), x = c.getContext("2d"), b = crop.checked ? G.bounds(ac) : null;
    var sx = 0, sy = 0, sw = W, sh = H;
    if (b) { var m = .02; sx = Math.max(0, (b.x - m) * W); sy = Math.max(0, (b.y - m) * H); sw = Math.min(W, (b.x + b.w + m) * W) - sx; sh = Math.min(H, (b.y + b.h + m) * H) - sy; }
    c.width = Math.round(sw); c.height = Math.round(sh);
    x.imageSmoothingQuality = "high";
    x.drawImage(src, -sx, -sy, W, H);
    x.globalCompositeOperation = "destination-in"; x.drawImage(ac, -sx, -sy, W, H);
    var bg = val("bg");
    if (bg !== "none") { x.globalCompositeOperation = "destination-over"; x.fillStyle = bg === "white" ? "#ffffff" : bgc.value; x.fillRect(0, 0, c.width, c.height); }
    return c;
  }
  function dots() {
    if (val("mode") !== "tap") return;
    var r = Math.max(8, canvas.width / 90);
    pts.forEach(function (p) {
      ctx.beginPath(); ctx.arc(p.x * canvas.width, p.y * canvas.height, r, 0, Math.PI * 2);
      ctx.fillStyle = "#d62828"; ctx.fill(); ctx.lineWidth = r * .35; ctx.strokeStyle = "#fff"; ctx.stroke();
    });
  }
  function draw() {
    $("st-cut-o").textContent = cut.value; $("st-soft-o").textContent = soft.value + " px";
    $("st-bgc-f").hidden = val("bg") !== "color";
    if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var out = mask ? compose(preview, preview.width, preview.height) : preview;
      if (canvas.width !== out.width) canvas.width = out.width; if (canvas.height !== out.height) canvas.height = out.height;
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(out, 0, 0);
      if (!mask || !crop.checked) dots();
      $("st-download").disabled = !mask; $("st-share").disabled = !mask; run.disabled = busy;
    });
  }
  function segment() {
    if (!img || busy) return;
    busy = true; run.disabled = true; prog.hidden = false; prog.removeAttribute("value");
    var mode = val("mode"), my = gen, first = !G.loaded(mode);
    S.say(first ? "Loading the AI model from this site (" + "about 16 MB" + ", once)…" : "Finding the cut-out…");
    var p = mode === "person" ? G.person(img) : G.tap(img, pts);
    p.then(function (m) {
      if (my !== gen) return;
      mask = m; draw();
      var b = G.bounds(G.alphaCanvas(m, cut.value / 100, 0));
      S.say(!b ? "Nothing found to keep. Tap the subject, or try A person." : mode === "tap" ? "Background removed. Tap another part to add it, or download the PNG." : "Background removed. Download the PNG.");
    }).catch(function () {
      S.say("The AI model could not load or run in this browser. Check your connection and try again.");
    }).then(function () { busy = false; prog.hidden = true; run.disabled = false; });
  }
  run.addEventListener("click", segment);
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || busy || val("mode") !== "tap" || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (mask && crop.checked) { S.say("Turn off Crop to the cut-out to tap more parts."); return; }
    var q = S.canvasPoint(canvas, e), p = { x: S.clamp(q.x / canvas.width, 0, 1), y: S.clamp(q.y / canvas.height, 0, 1) };
    if (!mask) pts = [p]; else pts.push(p);
    e.preventDefault(); draw();
    if (mask) segment(); else S.say("Point set. Press Remove background.");
  });
  canvas.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && img) { e.preventDefault(); segment(); } });
  document.querySelectorAll('input[name="mode"]').forEach(function (r) {
    r.addEventListener("change", function () { if (mask) segment(); else draw(); });
  });
  [cut, soft, bgc].forEach(function (el) { el.addEventListener("input", draw); });
  [crop].concat([].slice.call(document.querySelectorAll('input[name="bg"]'))).forEach(function (el) { el.addEventListener("change", draw); });
  function startOver(say) { gen++; mask = null; pts = [{ x: .5, y: .55 }]; busy = false; prog.hidden = true; draw(); if (say) S.say("Cleared. Tap what you want to keep."); }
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
      return S.toBlob(compose(img, img.width, img.height), "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-cutout") + ".png" }; });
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

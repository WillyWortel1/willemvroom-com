/* Round Profile: crop a photo to a circle with zoom and position, an optional solid or gradient ring and gap,
   and export a square PNG (transparent outside the circle, or a colour). Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var zoom = $("st-zoom"), pxI = $("st-px"), pyI = $("st-py"), c1 = $("st-c1"), c2 = $("st-c2"), rw = $("st-ringw"), gap = $("st-gap"), gapc = $("st-gapc"), outc = $("st-outc");
  var img = null, file = null, gen = 0, raf = 0, P = 800;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function geo(Sz) {
    var ring = val("ring"), w = ring === "none" ? 0 : Sz * rw.value / 100, g = ring === "none" ? 0 : Sz * gap.value / 100;
    var r = Sz / 2 - w - g, D = 2 * r, k = D / Math.min(img.width, img.height) * zoom.value / 100;
    var dw = img.width * k, dh = img.height * k;
    return { ring: ring, w: w, g: g, r: r, D: D, dw: dw, dh: dh, x: Sz / 2 - r - (dw - D) * pxI.value / 100, y: Sz / 2 - r - (dh - D) * pyI.value / 100 };
  }
  function render(c, Sz) {
    var m = geo(Sz), h = Sz / 2;
    c.clearRect(0, 0, Sz, Sz);
    if (val("out") === "color") { c.fillStyle = outc.value; c.fillRect(0, 0, Sz, Sz); }
    if (m.ring !== "none") {
      var f = c1.value;
      if (m.ring === "grad") { f = c.createLinearGradient(0, Sz, Sz, 0); f.addColorStop(0, c1.value); f.addColorStop(1, c2.value); }
      c.fillStyle = f; c.beginPath(); c.arc(h, h, h, 0, Math.PI * 2); c.fill();
      c.fillStyle = gapc.value; c.beginPath(); c.arc(h, h, h - m.w, 0, Math.PI * 2); c.fill();
      if (m.g === 0 && val("out") !== "color") { /* no gap: photo sits right on the ring */ }
    }
    c.save(); c.beginPath(); c.arc(h, h, m.r, 0, Math.PI * 2); c.clip();
    c.imageSmoothingQuality = "high"; c.drawImage(img, m.x, m.y, m.dw, m.dh); c.restore();
  }
  function outputs() {
    $("st-zoom-o").textContent = zoom.value + "%"; $("st-px-o").textContent = pxI.value + "%"; $("st-py-o").textContent = pyI.value + "%";
    $("st-ringw-o").textContent = rw.value + "%"; $("st-gap-o").textContent = gap.value + "%";
    var ring = val("ring");
    $("st-c1-f").hidden = ring === "none"; $("st-c2-f").hidden = ring !== "grad"; $("st-gapc-f").hidden = ring === "none";
    rw.disabled = gap.disabled = ring === "none"; $("st-outc-f").hidden = val("out") !== "color";
  }
  function draw() {
    outputs(); if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () { render(ctx, P); $("st-download").disabled = false; $("st-share").disabled = false; });
  }
  document.querySelectorAll("#st-form input").forEach(function (el) { el.addEventListener("input", draw); el.addEventListener("change", draw); });
  /* drag the photo inside the circle (pointer capture: finger and mouse) */
  var drag = null;
  canvas.classList.add("s3-grab");
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || (e.pointerType === "mouse" && e.button !== 0)) return;
    var p = S.canvasPoint(canvas, e), m = geo(P);
    drag = { x: p.x, y: p.y, px: +pxI.value, py: +pyI.value, sx: m.dw - m.D, sy: m.dh - m.D };
    canvas.setPointerCapture(e.pointerId); canvas.classList.add("s3-grabbing"); e.preventDefault();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    var p = S.canvasPoint(canvas, e);
    if (drag.sx > 0) pxI.value = S.clamp(drag.px - (p.x - drag.x) / drag.sx * 100, 0, 100);
    if (drag.sy > 0) pyI.value = S.clamp(drag.py - (p.y - drag.y) / drag.sy * 100, 0, 100);
    draw();
  });
  canvas.addEventListener("lostpointercapture", function () { drag = null; canvas.classList.remove("s3-grabbing"); });
  canvas.addEventListener("keydown", function (e) {
    var d = e.shiftKey ? 10 : 2, k = { ArrowLeft: [pxI, d], ArrowRight: [pxI, -d], ArrowUp: [pyI, d], ArrowDown: [pyI, -d] }[e.key];
    if (!k || !img) return; e.preventDefault(); k[0].value = S.clamp(+k[0].value + k[1], 0, 100); draw();
  });
  function reset(say) { zoom.value = 100; pxI.value = 50; pyI.value = 40; draw(); if (say) S.say("Position reset."); }
  $("st-reset").addEventListener("click", function () { reset(true); });
  function setImage(d, f, msg, z, x, y) { img = d.image; file = f; zoom.value = z || 100; pxI.value = x == null ? 50 : x; pyI.value = y == null ? 40 : y; draw(); S.say(msg); }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my === gen) setImage(d, files[0], "Photo opened. Drag it to place the face in the circle."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var n = +val("size"), c = document.createElement("canvas"); c.width = c.height = n; render(c.getContext("2d"), n);
      return S.toBlob(c, "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-round-" + n) + ".png" }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-portrait.jpg?v=20261207-studio3").then(function (b) {
      return S.decode(b).then(function (d) { if (my === gen) setImage(d, new File([b], "example-portrait.jpg", { type: "image/jpeg" }), "Example photo loaded. This is a generated photo, not a real person.", 190, 44, 18); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  outputs(); example();
})();

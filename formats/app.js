/* Formats: X post, header, profile and OG image sizes, fill or fit. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var px = $("st-px"), py = $("st-py"), zoom = $("st-zoom"), bgc = $("st-bgc"), guide = $("st-guide");
  var P = { post: [1600, 900, "X post"], header: [1500, 500, "X header"], profile: [400, 400, "X profile photo"], og: [1200, 630, "OG image"] };
  var img = null, file = null, gen = 0, st = { px: .5, py: .5, zoom: 1 };
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }

  function layout(W, H) {
    var iw = img.width, ih = img.height, fill = val("fit") === "fill";
    var k = fill ? Math.max(W / iw, H / ih) * st.zoom : Math.min(W / iw, H / ih);
    var dw = iw * k, dh = ih * k;
    return { fill: fill, dw: dw, dh: dh, x: fill ? (W - dw) * st.px : (W - dw) / 2, y: fill ? (H - dh) * st.py : (H - dh) / 2 };
  }
  function paint(c, W, H) {
    c.fillStyle = bgc.value; c.fillRect(0, 0, W, H);
    var l = layout(W, H); c.imageSmoothingQuality = "high"; c.drawImage(img, l.x, l.y, l.dw, l.dh);
  }
  function draw() {
    var p = P[val("preset")], W = p[0], H = p[1];
    $("st-px-o").textContent = px.value + "%"; $("st-py-o").textContent = py.value + "%"; $("st-zoom-o").textContent = zoom.value + "%";
    var fill = val("fit") === "fill";
    [px, py, zoom].forEach(function (r) { r.disabled = !fill || !img; });
    if (!img) return;
    canvas.width = W; canvas.height = H; paint(ctx, W, H);
    if (guide.checked) {
      ctx.save(); ctx.strokeStyle = "#ff2a3a"; ctx.lineWidth = Math.max(2, W / 400); ctx.setLineDash([W / 80, W / 120]);
      if (val("preset") === "profile") {
        ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(W / 2, H / 2, W / 2, 0, Math.PI * 2, true); ctx.fill("evenodd");
        ctx.beginPath(); ctx.arc(W / 2, H / 2, W / 2 - ctx.lineWidth, 0, Math.PI * 2); ctx.stroke();
      } else if (val("preset") === "header") {
        ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.arc(W * .1, H * 1.02, H * .42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeRect(W * .04, H * .14, W * .92, H * .72);
      }
      ctx.restore();
    }
    canvas.setAttribute("aria-label", p[2] + " preview, " + W + " by " + H + " pixels, " + (fill ? "filled and cropped" : "whole image on a background colour") + ". Drag or use the arrow keys to move the image.");
    $("st-download").disabled = false; $("st-share").disabled = false;
  }
  function sync() { st.px = px.value / 100; st.py = py.value / 100; st.zoom = zoom.value / 100; draw(); }
  function setSliders() { px.value = Math.round(st.px * 100); py.value = Math.round(st.py * 100); zoom.value = Math.round(st.zoom * 100); draw(); }

  var drag = null;
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || e.button !== 0 || val("fit") !== "fill") return;
    drag = { p: S.canvasPoint(canvas, e), id: e.pointerId }; canvas.setPointerCapture(e.pointerId); e.preventDefault();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var p = S.canvasPoint(canvas, e), l = layout(canvas.width, canvas.height);
    var ex = canvas.width - l.dw, ey = canvas.height - l.dh;
    if (ex < 0) st.px = S.clamp(st.px + (p.x - drag.p.x) / ex, 0, 1);
    if (ey < 0) st.py = S.clamp(st.py + (p.y - drag.p.y) / ey, 0, 1);
    drag.p = p; setSliders();
  });
  canvas.addEventListener("lostpointercapture", function () { if (drag) { drag = null; S.say("Image moved."); } });
  canvas.addEventListener("keydown", function (e) {
    if (!img || val("fit") !== "fill") return;
    var s = e.shiftKey ? .1 : .02, m = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
    if (!m) return; e.preventDefault();
    st.px = S.clamp(st.px + m[0], 0, 1); st.py = S.clamp(st.py + m[1], 0, 1); setSliders();
  });
  [px, py, zoom].forEach(function (r) { r.addEventListener("input", sync); });
  bgc.addEventListener("input", draw); guide.addEventListener("change", draw);
  document.querySelectorAll('input[name="preset"],input[name="fit"]').forEach(function (r) {
    r.addEventListener("change", function () { draw(); S.say(r.nextElementSibling.textContent + " selected."); });
  });
  function use(d, f, msg) { img = d.image; file = f; st = { px: .5, py: .5, zoom: 1 }; setSliders(); S.say(msg); }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my === gen) use(d, files[0], "Image opened."); }).catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({ download: $("st-download"), share: $("st-share"), make: function () {
    if (!img) return null;
    var p = P[val("preset")], out = document.createElement("canvas"); out.width = p[0]; out.height = p[1];
    paint(out.getContext("2d"), p[0], p[1]);
    var type = val("type") === "png" ? "image/png" : "image/jpeg";
    return S.toBlob(out, type, .92).then(function (b) { return { blob: b, name: S.baseName(file, "-" + val("preset") + "-" + p[0] + "x" + p[1]) + "." + S.extFor(type) }; });
  } });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-photo.jpg?v=20261206-studio").then(function (b) {
      return S.decode(b).then(function (d) { if (my === gen) { use(d, new File([b], "example-photo.jpg", { type: "image/jpeg" }), "Example photo loaded as an X header."); st.py = .62; setSliders(); } });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  draw(); example();
})();

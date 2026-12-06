/* Before / After: two images with a divider and labels. PNG, or a GIF sweep made with the GIF Maker's worker (gifenc, MIT).
   Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var GIF_VER = "20261206-gif";
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var pos = $("st-pos"), lw = $("st-line"), lc = $("st-linec"), lab = $("st-labels"), la = $("st-la"), lb = $("st-lb");
  var gifImg = $("st-gif"), prog = $("st-prog"), gifBtn = $("st-gif-make"), gifDl = $("st-gif-dl");
  var A = null, B = null, nameA = "before", gen = 0, gifBlob = null, gifUrl = null, worker = null;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }

  function cover(c, im, W, H) {
    var k = Math.max(W / im.width, H / im.height), sw = W / k, sh = H / k;
    c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, W, H);
  }
  function label(c, t, x, y, alignRight, s) {
    if (!t) return;
    var fs = Math.round(28 * s), px = 14 * s, py = 8 * s;
    c.font = "700 " + fs + "px system-ui, -apple-system, Segoe UI, sans-serif";
    var w = c.measureText(t).width + px * 2, h = fs + py * 2, x0 = alignRight ? x - w : x;
    c.fillStyle = "rgba(0,0,0,.62)"; c.beginPath();
    if (c.roundRect) c.roundRect(x0, y, w, h, h / 2); else c.rect(x0, y, w, h);
    c.fill(); c.fillStyle = "#fff"; c.textBaseline = "middle"; c.fillText(t, x0 + px, y + h / 2 + 1);
  }
  /* p is 0..1: how much of the first (before) image shows */
  function paint(c, W, H, p) {
    var v = val("dir") === "v", s = Math.max(W, H) / 1000;
    cover(c, B, W, H);
    c.save(); c.beginPath();
    if (v) c.rect(0, 0, W * p, H); else c.rect(0, 0, W, H * p);
    c.clip(); cover(c, A, W, H); c.restore();
    var line = +lw.value * s;
    if (line > 0) {
      c.fillStyle = lc.value;
      if (v) c.fillRect(W * p - line / 2, 0, line, H); else c.fillRect(0, H * p - line / 2, W, line);
      var r = Math.max(10, 18 * s), cx = v ? W * p : W / 2, cy = v ? H / 2 : H * p;
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "rgba(0,0,0,.55)"; c.lineWidth = Math.max(2, 2.5 * s); c.lineCap = "round"; c.lineJoin = "round"; c.beginPath();
      var a = r * .45;
      if (v) { c.moveTo(cx - a * .4, cy - a); c.lineTo(cx - a * 1.2, cy); c.lineTo(cx - a * .4, cy + a); c.moveTo(cx + a * .4, cy - a); c.lineTo(cx + a * 1.2, cy); c.lineTo(cx + a * .4, cy + a); }
      else { c.moveTo(cx - a, cy - a * .4); c.lineTo(cx, cy - a * 1.2); c.lineTo(cx + a, cy - a * .4); c.moveTo(cx - a, cy + a * .4); c.lineTo(cx, cy + a * 1.2); c.lineTo(cx + a, cy + a * .4); }
      c.stroke();
    }
    if (lab.checked) {
      var m = 20 * s;
      label(c, la.value.trim(), m, m, false, s);
      if (v) label(c, lb.value.trim(), W - m, m, true, s); else label(c, lb.value.trim(), m, H - m - (28 + 16) * s, false, s);
    }
  }
  function draw() {
    $("st-pos-o").textContent = pos.value + "%"; $("st-line-o").textContent = lw.value + " px";
    canvas.classList.toggle("s2-ew", val("dir") === "v"); canvas.classList.toggle("s2-ns", val("dir") === "h");
    if (!A || !B) return;
    if (canvas.width !== A.width) canvas.width = A.width; if (canvas.height !== A.height) canvas.height = A.height;
    paint(ctx, canvas.width, canvas.height, pos.value / 100);
    $("st-download").disabled = false; $("st-share").disabled = false; gifBtn.disabled = false;
  }
  function staleGif() {
    if (!gifBlob) return; gifBlob = null; if (gifUrl) URL.revokeObjectURL(gifUrl); gifUrl = null;
    gifImg.hidden = true; gifImg.removeAttribute("src"); canvas.style.visibility = ""; gifDl.hidden = true; gifDl.disabled = true;
  }
  function changed() { staleGif(); draw(); }
  function openOne(which, files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) {
      if (my !== gen) return;
      if (which === "a") { A = d.image; nameA = S.baseName(files[0]); } else B = d.image;
      changed(); S.say(which === "a" ? "Before image opened." : "After image opened.");
    }).catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  $("st-file-a").addEventListener("change", function () { var f = this.files && this.files[0]; this.value = ""; if (f) openOne("a", [f]); });
  $("st-file-b").addEventListener("change", function () { var f = this.files && this.files[0]; this.value = ""; if (f) openOne("b", [f]); });
  /* Drop or paste: one file fills the before image first, then the after image; two files fill both. */
  var nextSlot = "a";
  S.wireInput({ zone: $("st-preview"), inputs: [], multiple: true, max: 2, onFiles: function (files) {
    if (files.length >= 2) { openOne("a", [files[0]]); setTimeout(function () { openOne("b", [files[1]]); }, 0); nextSlot = "a"; return; }
    openOne(nextSlot, files); nextSlot = nextSlot === "a" ? "b" : "a";
  } });

  [pos, lw, lc, la, lb].forEach(function (el) { el.addEventListener("input", changed); });
  lab.addEventListener("change", changed);
  document.querySelectorAll('input[name="dir"]').forEach(function (r) { r.addEventListener("change", function () { changed(); S.say(r.nextElementSibling.textContent + " selected."); }); });
  document.querySelectorAll('input[name="gw"],input[name="gs"]').forEach(function (r) { r.addEventListener("change", staleGif); });

  var dragging = false;
  function setFromPointer(e) {
    var p = S.canvasPoint(canvas, e), f = val("dir") === "v" ? p.x / canvas.width : p.y / canvas.height;
    pos.value = Math.round(S.clamp(f, 0, 1) * 100); changed();
  }
  canvas.addEventListener("pointerdown", function (e) { if (!A || !B) return; dragging = true; canvas.setPointerCapture(e.pointerId); setFromPointer(e); });
  canvas.addEventListener("pointermove", function (e) { if (dragging) setFromPointer(e); });
  canvas.addEventListener("pointerup", function () { if (dragging) { dragging = false; S.say("Divider at " + pos.value + "%."); } });
  canvas.addEventListener("pointercancel", function () { dragging = false; });
  canvas.addEventListener("keydown", function (e) {
    var d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!d) return;
    e.preventDefault(); pos.value = S.clamp(+pos.value + d * (e.shiftKey ? 10 : 2), 0, 100); changed(); S.say("Divider at " + pos.value + "%.");
  });

  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!A || !B) return null;
      var out = document.createElement("canvas"); out.width = A.width; out.height = A.height;
      paint(out.getContext("2d"), out.width, out.height, pos.value / 100);
      return S.toBlob(out, "image/png").then(function (b) { return { blob: b, name: nameA + "-before-after.png" }; });
    }
  });

  function makeGif() {
    if (!A || !B) return;
    var gw = +val("gw"), W = Math.min(gw, A.width), H = Math.max(2, Math.round(A.height * W / A.width));
    var spd = val("gs"), steps = spd === "slow" ? 36 : spd === "fast" ? 16 : 24, hold = 700, delay = spd === "slow" ? 60 : spd === "fast" ? 40 : 50;
    var my = ++gen, c = document.createElement("canvas"); c.width = W; c.height = H; var cx = c.getContext("2d", { willReadFrequently: true });
    var ps = [], i;
    for (i = 0; i <= steps; i++) ps.push(1 - i / steps);
    for (i = 1; i < steps; i++) ps.push(i / steps);
    function ease(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
    gifBtn.disabled = true; prog.hidden = false; prog.value = 0; S.say("Making the GIF…");
    if (worker) worker.terminate();
    try { worker = new Worker("/gif/worker.js?v=" + GIF_VER, { type: "module" }); }
    catch (e) { gifBtn.disabled = false; prog.hidden = true; S.say("Your browser cannot make the GIF here."); return; }
    worker.onmessage = function (ev) {
      var m = ev.data; if (my !== gen) return;
      if (m.type === "progress") prog.value = Math.round(100 * m.done / m.total);
      else if (m.type === "done") {
        worker.terminate(); worker = null; prog.hidden = true; gifBtn.disabled = false;
        gifBlob = new Blob([m.bytes], { type: "image/gif" }); if (gifUrl) URL.revokeObjectURL(gifUrl); gifUrl = URL.createObjectURL(gifBlob);
        gifImg.src = gifUrl; gifImg.width = W; gifImg.height = H; gifImg.hidden = false; canvas.style.visibility = "hidden";
        gifDl.hidden = false; gifDl.disabled = false;
        S.say("GIF ready: " + W + " × " + H + ", " + S.fmtBytes(gifBlob.size) + ". Change any setting to go back to the still image.");
      } else if (m.type === "error") { worker.terminate(); worker = null; prog.hidden = true; gifBtn.disabled = false; S.say("Could not make the GIF. Try a smaller width."); }
    };
    worker.postMessage({ type: "start", width: W, height: H, colors: 255, dither: false, repeat: 0 });
    ps.forEach(function (p, k) {
      paint(cx, W, H, ease(p));
      var buf = cx.getImageData(0, 0, W, H).data.buffer;
      var d = (k === 0 || k === steps) ? hold : delay;
      worker.postMessage({ type: "frame", buf: buf, delay: d }, [buf]);
    });
    worker.postMessage({ type: "end" });
  }
  gifBtn.addEventListener("click", makeGif);
  gifDl.addEventListener("click", function () { if (gifBlob) { S.download(gifBlob, nameA + "-before-after.gif"); S.say("Downloaded the GIF (" + S.fmtBytes(gifBlob.size) + ")."); } });

  function example() {
    var my = ++gen; staleGif();
    Promise.all(["/meme/example-before.jpg?v=20261206-meme", "/meme/example-after.jpg?v=20261206-meme"].map(function (u) { return S.fetchBlob(u).then(S.decode); }))
      .then(function (ds) { if (my !== gen) return; A = ds[0].image; B = ds[1].image; nameA = "example"; draw(); S.say("Example images loaded."); }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  draw(); example();
})();

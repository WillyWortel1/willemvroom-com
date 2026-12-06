/* Screenshot Beautifier: background, padding, rounded corners and shadow. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var pad = $("st-pad"), rad = $("st-radius"), sh = $("st-shadow"), solid = $("st-solid");
  var img = null, file = null, gen = 0;
  var SIZES = { wide: [1920, 1080], square: [1080, 1080], portrait: [1080, 1350], xpost: [1600, 900] };
  var GRAD = {
    sunset: ["#ff7a59", "#ff3d77", "#7b2ff7"], ocean: ["#00c6ff", "#0072ff", "#1e2a78"], mint: ["#d4fc79", "#96e6a1", "#2bb3a3"],
    grape: ["#f093fb", "#a26bfa", "#4b2bd6"], ink: ["#2b2b33", "#111114", "#000000"], paper: ["#fdfbf7", "#f1ede4", "#e4dfd3"]
  };
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }

  function bg(c, W, H) {
    var k = val("bg");
    if (k === "solid") { c.fillStyle = solid.value; c.fillRect(0, 0, W, H); return; }
    var g = c.createLinearGradient(0, 0, W, H), s = GRAD[k];
    g.addColorStop(0, s[0]); g.addColorStop(.55, s[1]); g.addColorStop(1, s[2]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function size() {
    var a = val("aspect");
    if (a !== "auto") return SIZES[a];
    var p = 1 + 2 * pad.value / 100;
    return [Math.round(img.width * p), Math.round(img.height * p)];
  }
  function paint(c, W, H) {
    bg(c, W, H);
    var m = Math.min(W, H) * pad.value / 100, aw = W - 2 * m, ah = H - 2 * m;
    var k = Math.min(aw / img.width, ah / img.height), w = img.width * k, h = img.height * k;
    var x = (W - w) / 2, y = (H - h) / 2, unit = Math.max(W, H) / 1600, r = rad.value * unit;
    if (+sh.value > 0) {
      c.save(); var s = sh.value / 100;
      c.shadowColor = "rgba(0,0,0," + (0.18 + 0.32 * s).toFixed(3) + ")"; c.shadowBlur = 80 * s * unit; c.shadowOffsetY = 24 * s * unit;
      rr(c, x, y, w, h, r); c.fillStyle = "#000"; c.fill(); c.restore();
    }
    c.save(); rr(c, x, y, w, h, r); c.clip(); c.imageSmoothingQuality = "high"; c.drawImage(img, x, y, w, h); c.restore();
  }
  function draw() {
    $("st-pad-o").textContent = pad.value + "%"; $("st-radius-o").textContent = rad.value + " px"; $("st-shadow-o").textContent = sh.value + "%";
    $("st-solid-f").hidden = val("bg") !== "solid";
    if (!img) return;
    var d = size(); if (canvas.width !== d[0]) canvas.width = d[0]; if (canvas.height !== d[1]) canvas.height = d[1];
    paint(ctx, d[0], d[1]);
    $("st-download").disabled = false; $("st-share").disabled = false;
  }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my !== gen) return; img = d.image; file = files[0]; draw(); S.say("Screenshot opened."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  [pad, rad, sh, solid].forEach(function (el) { el.addEventListener("input", draw); });
  document.querySelectorAll('input[name="aspect"],input[name="bg"]').forEach(function (r) {
    r.addEventListener("change", function () { draw(); S.say(r.nextElementSibling.textContent + " selected."); });
  });
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var d = size(), out = document.createElement("canvas"); out.width = d[0]; out.height = d[1]; paint(out.getContext("2d"), d[0], d[1]);
      return S.toBlob(out, "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-beautified") + ".png" }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-screen.webp?v=20261206-studio").then(function (b) {
      return S.decode(b).then(function (d) { if (my !== gen) return; img = d.image; file = new File([b], "example-screenshot.png", { type: "image/png" }); draw(); S.say("Example screenshot loaded."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  draw(); example();
})();

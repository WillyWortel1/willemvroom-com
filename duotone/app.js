/* Duotone & Filters: map a photo to two colours (shadows and highlights) or apply a classic filter, with strength and grain.
   Pixel maths in the page, so it looks the same in every browser. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
  var amt = $("st-amt"), dk = $("st-dark"), lt = $("st-light"), con = $("st-con"), grain = $("st-grain"), presetsEl = $("st-presets");
  var img = null, file = null, preview = null, gen = 0, raf = 0, PREVIEW_MAX = 1400;
  var PRESETS = [
    ["Ink & coral", "#1d0b3a", "#ff5a5f"], ["Ocean", "#0b2545", "#5ad1e6"], ["Sunset", "#3d1452", "#ffb347"], ["Mint", "#06302b", "#9ef0c9"],
    ["Grape", "#2b0b3f", "#e0a3ff"], ["Newsprint", "#1a1a1a", "#f2efe6"], ["Lemon", "#103a2e", "#ffe45c"], ["Studio red", "#2a0a0a", "#ff2a3a"]
  ];
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function hex(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function apply(c, W, H) {
    var fx = val("fx"), m = amt.value / 100, gr = grain.value / 100 * 60;
    var id = c.getImageData(0, 0, W, H), d = id.data, i, r, g, b, y, R, G, B;
    var D = hex(dk.value), L = hex(lt.value), cf = 1 + con.value / 50, seed = 12345;
    var lutR = new Uint8ClampedArray(256), lutG = new Uint8ClampedArray(256), lutB = new Uint8ClampedArray(256);
    for (i = 0; i < 256; i++) {
      var t = Math.max(0, Math.min(1, (i / 255 - .5) * cf + .5));
      lutR[i] = D[0] + (L[0] - D[0]) * t; lutG[i] = D[1] + (L[1] - D[1]) * t; lutB[i] = D[2] + (L[2] - D[2]) * t;
    }
    for (i = 0; i < d.length; i += 4) {
      r = d[i]; g = d[i + 1]; b = d[i + 2]; y = .2126 * r + .7152 * g + .0722 * b;
      if (fx === "duo") { var yi = y | 0; R = lutR[yi]; G = lutG[yi]; B = lutB[yi]; }
      else if (fx === "bw") { var yb = (y - 128) * 1.08 + 128; R = G = B = yb; }
      else if (fx === "sepia") { R = .393 * r + .769 * g + .189 * b; G = .349 * r + .686 * g + .168 * b; B = .272 * r + .534 * g + .131 * b; }
      else if (fx === "warm") { R = r * 1.08 + 12; G = g * 1.02 + 4; B = b * .88; }
      else if (fx === "cool") { R = r * .9; G = g * 1.0 + 4; B = b * 1.1 + 14; }
      else if (fx === "fade") { var fr = y + (r - y) * .75, fg = y + (g - y) * .75, fb = y + (b - y) * .75; R = 40 + fr * .8; G = 38 + fg * .8; B = 44 + fb * .8; }
      else if (fx === "vintage") { var sr = .393 * r + .769 * g + .189 * b, sg = .349 * r + .686 * g + .168 * b, sb = .272 * r + .534 * g + .131 * b; R = 30 + (r * .5 + sr * .5) * .85; G = 24 + (g * .5 + sg * .5) * .82; B = 20 + (b * .5 + sb * .5) * .72; }
      else { R = y + (r - y) * 1.45; G = y + (g - y) * 1.45; B = y + (b - y) * 1.45; R = (R - 128) * 1.1 + 128; G = (G - 128) * 1.1 + 128; B = (B - 128) * 1.1 + 128; }
      R = r + (R - r) * m; G = g + (G - g) * m; B = b + (B - b) * m;
      if (gr) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; var n = (seed / 0x7fffffff - .5) * gr; R += n; G += n; B += n; }
      d[i] = R; d[i + 1] = G; d[i + 2] = B;
    }
    c.putImageData(id, 0, 0);
  }
  function outputs() {
    $("st-amt-o").textContent = amt.value + "%"; $("st-con-o").textContent = con.value; $("st-grain-o").textContent = grain.value;
    $("st-duo-f").hidden = val("fx") !== "duo";
    presetsEl.querySelectorAll(".st-pick").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.d === dk.value && b.dataset.l === lt.value ? "true" : "false"); });
  }
  function draw() {
    outputs(); if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      if (canvas.width !== preview.width) canvas.width = preview.width; if (canvas.height !== preview.height) canvas.height = preview.height;
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(preview, 0, 0); apply(ctx, canvas.width, canvas.height);
      $("st-download").disabled = false; $("st-share").disabled = false;
    });
  }
  PRESETS.forEach(function (p) {
    var li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.className = "st-pick"; b.dataset.d = p[1]; b.dataset.l = p[2]; b.setAttribute("aria-pressed", "false");
    b.innerHTML = '<span class="s3-chip" style="background:linear-gradient(135deg,' + p[1] + ' 50%,' + p[2] + ' 50%)" aria-hidden="true"></span>';
    b.appendChild(document.createTextNode(p[0]));
    b.addEventListener("click", function () { dk.value = p[1]; lt.value = p[2]; draw(); S.say(p[0] + " preset."); });
    li.appendChild(b); presetsEl.appendChild(li);
  });
  document.querySelectorAll("#st-form input").forEach(function (el) { el.addEventListener("input", draw); el.addEventListener("change", draw); });
  function reset(say) { amt.value = 100; con.value = 10; grain.value = 0; dk.value = PRESETS[0][1]; lt.value = PRESETS[0][2]; $("st-fx-duo").checked = true; draw(); if (say) S.say("Reset to the first preset."); }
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
      if (my !== gen) return; $("st-fmt-" + (files[0].type === "image/png" ? "png" : "jpeg")).checked = true; setImage(d, files[0], "Photo opened.");
    }).catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var type = val("fmt") === "png" ? "image/png" : "image/jpeg", c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      var x = c.getContext("2d", { willReadFrequently: true }); if (type === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
      x.drawImage(img, 0, 0); apply(x, c.width, c.height);
      return S.toBlob(c, type, .92).then(function (b) { return { blob: b, name: S.baseName(file, "-" + val("fx")) + "." + S.extFor(type) }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-portrait.jpg?v=20261207-studio3").then(function (b) {
      return S.decode(b).then(function (d) { if (my === gen) setImage(d, new File([b], "example-portrait.jpg", { type: "image/jpeg" }), "Example photo loaded: a generated photo, not a real person."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  outputs(); example();
})();

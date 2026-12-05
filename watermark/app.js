/* Watermark: text or logo, with position, opacity and size. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d");
  var txt = $("st-text"), op = $("st-opacity"), size = $("st-size");
  var img = null, file = null, logo = null, gen = 0;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }

  function paint(c, W, H) {
    c.drawImage(img, 0, 0, W, H);
    var kind = val("kind"), pos = val("pos"), w = W * size.value / 100, m = Math.round(Math.min(W, H) * .04);
    var mark = document.createElement("canvas"), mc = mark.getContext("2d"), mw, mh;
    if (kind === "image") {
      if (!logo) return;
      mw = Math.max(1, Math.round(w)); mh = Math.max(1, Math.round(w * logo.height / logo.width));
      mark.width = mw; mark.height = mh; mc.drawImage(logo, 0, 0, mw, mh);
    } else {
      var t = (txt.value || " ").slice(0, 60), fs = 100;
      mc.font = "700 " + fs + "px system-ui, -apple-system, Segoe UI, sans-serif";
      fs = Math.max(8, Math.round(fs * w / Math.max(1, mc.measureText(t).width)));
      var font = "700 " + fs + "px system-ui, -apple-system, Segoe UI, sans-serif";
      mc.font = font; mw = Math.ceil(mc.measureText(t).width + fs * .4); mh = Math.ceil(fs * 1.35);
      mark.width = mw; mark.height = mh; mc.font = font; mc.textBaseline = "middle";
      var white = val("color") === "white";
      mc.shadowColor = white ? "rgba(0,0,0,.45)" : "rgba(255,255,255,.45)"; mc.shadowBlur = fs * .12;
      mc.fillStyle = white ? "#fff" : "#111"; mc.fillText(t, fs * .2, mh / 2);
    }
    c.save(); c.globalAlpha = op.value / 100;
    if (pos === "tile") {
      var sx = mw * 1.6, sy = mh * 3;
      c.translate(W / 2, H / 2); c.rotate(-Math.PI / 8);
      var R = Math.hypot(W, H) / 2;
      for (var y = -R, row = 0; y < R; y += sy, row++) for (var x = -R - (row % 2) * sx / 2; x < R; x += sx) c.drawImage(mark, x, y);
    } else {
      var x0 = pos[1] === "l" ? m : pos[1] === "r" ? W - mw - m : (W - mw) / 2;
      var y0 = pos[0] === "t" ? m : pos[0] === "b" ? H - mh - m : (H - mh) / 2;
      c.drawImage(mark, x0, y0);
    }
    c.restore();
  }

  function draw() {
    $("st-opacity-o").textContent = op.value + "%"; $("st-size-o").textContent = size.value + "%";
    $("st-text-f").hidden = val("kind") !== "text"; $("st-logo-f").hidden = val("kind") !== "image";
    if (!img) return;
    canvas.width = img.width; canvas.height = img.height; paint(ctx, canvas.width, canvas.height);
    $("st-download").disabled = false; $("st-share").disabled = false;
  }

  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) {
      if (my !== gen) return; img = d.image; file = files[0];
      document.getElementById("st-fmt-" + (file.type === "image/png" ? "png" : "jpeg")).checked = true;
      draw(); S.say("Image opened.");
    }).catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  $("st-logo").addEventListener("change", function () {
    var f = this.files && this.files[0]; this.value = ""; if (!f) return;
    S.decode(f).then(function (d) { logo = d.image; $("st-logo-h").textContent = "Logo: " + (f.name || "image") + ". A PNG with a transparent background works best."; draw(); S.say("Logo added."); })
      .catch(function () { S.say("Could not open that logo."); });
  });
  [txt, op, size].forEach(function (el) { el.addEventListener("input", draw); });
  document.querySelectorAll('input[name="kind"],input[name="pos"],input[name="color"]').forEach(function (r) {
    r.addEventListener("change", function () {
      draw();
      if (r.name === "kind" && r.value === "image" && !logo) S.say("Choose a logo image to use it as a watermark.");
      else S.say(r.nextElementSibling.textContent + " selected.");
    });
  });
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img) return null;
      var type = val("fmt") === "png" ? "image/png" : "image/jpeg", out = document.createElement("canvas");
      out.width = img.width; out.height = img.height; var c = out.getContext("2d");
      if (type === "image/jpeg") { c.fillStyle = "#fff"; c.fillRect(0, 0, out.width, out.height); }
      paint(c, out.width, out.height);
      return S.toBlob(out, type, .92).then(function (b) { return { blob: b, name: S.baseName(file, "-watermark") + "." + S.extFor(type) }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-photo.jpg?v=20261206-studio").then(function (b) {
      return S.decode(b).then(function (d) { if (my !== gen) return; img = d.image; file = new File([b], "example-photo.jpg", { type: "image/jpeg" }); draw(); S.say("Example photo loaded."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  draw(); example();
})();

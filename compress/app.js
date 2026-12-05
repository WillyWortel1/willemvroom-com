/* Resize & Compress: resize and re-encode with a live size readout. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var out = $("st-out"), scale = $("st-scale"), wIn = $("st-w"), hIn = $("st-h"), q = $("st-q");
  var src = null, file = null, blob = null, url = null, gen = 0, job = 0, t = 0;
  function fmt() { return document.querySelector('input[name="fmt"]:checked').value; }

  var webpOk = (function () { try { var c = document.createElement("canvas"); c.width = c.height = 1; return c.toDataURL("image/webp").indexOf("data:image/webp") === 0; } catch (e) { return false; } })();
  if (!webpOk) { var wr = $("st-fmt-webp"); wr.disabled = true; wr.nextElementSibling.title = "Your browser cannot save WebP"; }

  function dims() {
    var w = S.clamp(Math.round(+wIn.value || 1), 1, 8192), h = S.clamp(Math.round(+hIn.value || 1), 1, 8192);
    return { w: w, h: h };
  }
  function setFromScale() {
    if (!src) return;
    var k = scale.value / 100; wIn.value = Math.max(1, Math.round(src.width * k)); hIn.value = Math.max(1, Math.round(src.height * k));
  }

  function render() {
    $("st-scale-o").textContent = scale.value + "%"; $("st-q-o").textContent = q.value + "%";
    q.disabled = fmt() === "png";
    if (!src) return;
    var my = ++job, d = dims(), c = document.createElement("canvas");
    c.width = d.w; c.height = d.h;
    var x = c.getContext("2d"), type = "image/" + fmt();
    x.imageSmoothingQuality = "high";
    if (type === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, d.w, d.h); }
    x.drawImage(src.image, 0, 0, d.w, d.h);
    S.toBlob(c, type, q.value / 100).then(function (b) {
      if (my !== job) return;
      blob = b;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(b); out.style.aspectRatio = d.w + " / " + d.h; out.src = url;
      var saved = file.size ? Math.round(100 * (1 - b.size / file.size)) : 0;
      $("st-o-size").textContent = S.fmtBytes(file.size); $("st-o-dim").textContent = "Original, " + src.width + " × " + src.height;
      $("st-n-size").textContent = S.fmtBytes(b.size); $("st-n-dim").textContent = "New, " + d.w + " × " + d.h + (b.type !== type ? " (saved as " + S.extFor(b.type).toUpperCase() + ")" : "");
      $("st-saved").textContent = saved >= 0 ? saved + "%" : "Larger by " + (-saved) + "%";
      out.alt = "Preview of the new image, " + d.w + " by " + d.h + " pixels, " + S.fmtBytes(b.size) + ".";
      $("st-download").disabled = false; $("st-share").disabled = false;
    }).catch(function () { if (my === job) S.say("Could not make this size. Try a smaller one."); });
  }
  function later() { clearTimeout(t); t = setTimeout(render, 180); }

  function use(d, f, msg) {
    src = d; file = f; scale.value = 100; setFromScale();
    document.getElementById("st-fmt-" + (f.type === "image/png" ? "png" : f.type === "image/webp" && webpOk ? "webp" : "jpeg")).checked = true;
    render(); S.say(msg + " " + d.width + " × " + d.height + ", " + S.fmtBytes(f.size) + ".");
  }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my === gen) use(d, files[0], "Image opened."); }).catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  scale.addEventListener("input", function () { setFromScale(); later(); });
  wIn.addEventListener("input", function () { if (src && +wIn.value > 0) { hIn.value = Math.max(1, Math.round(+wIn.value * src.height / src.width)); scale.value = S.clamp(Math.round(100 * wIn.value / src.width), 5, 100); later(); } });
  hIn.addEventListener("input", function () { if (src && +hIn.value > 0) { wIn.value = Math.max(1, Math.round(+hIn.value * src.width / src.height)); scale.value = S.clamp(Math.round(100 * hIn.value / src.height), 5, 100); later(); } });
  q.addEventListener("input", later);
  document.querySelectorAll('input[name="fmt"]').forEach(function (r) { r.addEventListener("change", function () { render(); S.say(r.nextElementSibling.textContent + " selected."); }); });
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({ download: $("st-download"), share: $("st-share"), make: function () {
    if (!blob) return null; var d = dims();
    return { blob: blob, name: S.baseName(file, "-" + d.w + "x" + d.h) + "." + S.extFor(blob.type) };
  } });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-photo.jpg?v=20261206-studio").then(function (b) {
      var f = new File([b], "example-photo.jpg", { type: "image/jpeg" });
      return S.decode(b).then(function (d) { if (my === gen) { use(d, f, "Example photo loaded."); scale.value = 50; setFromScale(); render(); } });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  render(); example();
})();

/* Palette: the main colours of an image with k-means clustering on a sample of the pixels.
   Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d"), list = $("st-swatches"), copyAll = $("st-copy-all");
  var img = null, file = null, gen = 0, colours = [], sample = null;
  var W = 1200, H = 630;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function hex(c) { return "#" + c.slice(0, 3).map(function (v) { return ("0" + Math.round(v).toString(16)).slice(-2); }).join("").toUpperCase(); }
  function lum(c) { return (.2126 * c[0] + .7152 * c[1] + .0722 * c[2]) / 255; }
  function hue(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < .06) return 400 + lum(c); /* greys last, dark to light */
    var h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }
  /* Resizing a big photo is the slow part, so let the browser do it off the main thread with createImageBitmap where it can. */
  function resized(sx, sy, sw, sh, w, h, q) {
    if (window.createImageBitmap) {
      return createImageBitmap(img, sx, sy, sw, sh, { resizeWidth: w, resizeHeight: h, resizeQuality: q }).catch(function () { return null; });
    }
    return Promise.resolve(null);
  }
  function getSample(small) {
    var k = Math.min(1, SAMPLE / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
    var c = document.createElement("canvas"); c.width = w; c.height = h; var cc = c.getContext("2d", { willReadFrequently: true });
    cc.drawImage(small || img, 0, 0, w, h);
    var d = cc.getImageData(0, 0, w, h).data, px = [];
    for (var i = 0; i < d.length; i += 4) if (d[i + 3] > 125) px.push(d[i], d[i + 1], d[i + 2]);
    return new Float32Array(px);
  }
  /* k-means with k-means++ seeding from a fixed seed, so the same image always gives the same palette */
  function kmeans(px, k) {
    var n = px.length / 3; if (!n) return [];
    var seed = 12345; function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    var cen = [], dist = new Float32Array(n), i, j, c;
    var f = Math.floor(rnd() * n); cen.push([px[f * 3], px[f * 3 + 1], px[f * 3 + 2]]);
    while (cen.length < k) {
      var sum = 0;
      for (i = 0; i < n; i++) {
        var best = 1e12;
        for (c = 0; c < cen.length; c++) { var dr = px[i * 3] - cen[c][0], dg = px[i * 3 + 1] - cen[c][1], db = px[i * 3 + 2] - cen[c][2], dd = dr * dr + dg * dg + db * db; if (dd < best) best = dd; }
        dist[i] = best; sum += best;
      }
      if (!sum) break;
      var r = rnd() * sum; for (i = 0; i < n; i++) { r -= dist[i]; if (r <= 0) break; }
      i = Math.min(i, n - 1); cen.push([px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]);
    }
    var asg = new Int16Array(n), cnt;
    for (var it = 0; it < 14; it++) {
      var acc = cen.map(function () { return [0, 0, 0, 0]; }), moved = 0;
      for (i = 0; i < n; i++) {
        var bi = 0, bd = 1e12;
        for (c = 0; c < cen.length; c++) { var er = px[i * 3] - cen[c][0], eg = px[i * 3 + 1] - cen[c][1], eb = px[i * 3 + 2] - cen[c][2], ed = er * er + eg * eg + eb * eb; if (ed < bd) { bd = ed; bi = c; } }
        if (asg[i] !== bi) moved++; asg[i] = bi; var a = acc[bi]; a[0] += px[i * 3]; a[1] += px[i * 3 + 1]; a[2] += px[i * 3 + 2]; a[3]++;
      }
      for (c = 0; c < cen.length; c++) if (acc[c][3]) cen[c] = [acc[c][0] / acc[c][3], acc[c][1] / acc[c][3], acc[c][2] / acc[c][3]];
      if (it > 2 && moved < n * .002) break;
    }
    cnt = new Array(cen.length).fill(0); for (i = 0; i < n; i++) cnt[asg[i]]++;
    return cen.map(function (ce, ix) { return { rgb: ce, share: cnt[ix] / n }; }).filter(function (x) { return x.share > 0; });
  }
  function sorted() {
    var s = val("sort"), out = colours.slice();
    if (s === "share") out.sort(function (a, b) { return b.share - a.share; });
    else if (s === "light") out.sort(function (a, b) { return lum(a.rgb) - lum(b.rgb); });
    else out.sort(function (a, b) { return hue(a.rgb) - hue(b.rgb); });
    return out;
  }
  var TOP = 330, strip = null, SAMPLE = 120; /* longest side of the pixel sample */
  function stripBox() { var k = Math.max(W / img.width, TOP / img.height), sw = W / k, sh = TOP / k; return [(img.width - sw) / 2, (img.height - sh) / 2, sw, sh]; }
  function paint(c) {
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, W, H);
    var cs = sorted(), n = cs.length || 1, cw = W / n, top = 330, sh = 500;
    if (strip) c.drawImage(strip, 0, 0, W, top);
    else if (img) { var k = stripBox(), sw = k[2], shh = k[3]; c.imageSmoothingQuality = "high"; c.drawImage(img, k[0], k[1], sw, shh, 0, 0, W, top); }
    cs.forEach(function (col, i) {
      var x = Math.round(i * cw), w = Math.round((i + 1) * cw) - x;
      c.fillStyle = hex(col.rgb); c.fillRect(x, top, w, sh - top);
      c.fillStyle = "#111"; c.textAlign = "center"; c.textBaseline = "alphabetic";
      c.font = "700 " + (n > 6 ? 24 : 28) + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace';
      c.fillText(hex(col.rgb), x + w / 2, sh + 58);
      c.fillStyle = "#6e6e76"; c.font = "500 22px system-ui, -apple-system, Segoe UI, sans-serif";
      c.fillText(Math.round(col.share * 100) + "%", x + w / 2, sh + 96);
    });
    c.textAlign = "left";
  }
  function copy(text, what) {
    function ok() { S.say("Copied " + what + "."); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); ok(); } catch (e) { S.say("Could not copy. The code is " + text + "."); } ta.remove();
    }
  }
  function renderList() {
    list.innerHTML = "";
    sorted().forEach(function (col) {
      var h = hex(col.rgb), li = document.createElement("li"); li.className = "st-item";
      var chip = document.createElement("span"); chip.className = "s2-chip"; chip.style.background = h; chip.setAttribute("aria-hidden", "true");
      var t = document.createElement("span"); t.className = "s2-hex"; t.textContent = h;
      var sm = document.createElement("small"); sm.textContent = "rgb(" + col.rgb.map(Math.round).join(", ") + ") · " + Math.round(col.share * 100) + "%"; t.appendChild(sm);
      var b = document.createElement("button"); b.type = "button"; b.className = "st-btn st-ghost"; b.textContent = "Copy"; b.setAttribute("aria-label", "Copy " + h);
      b.addEventListener("click", function () { copy(h, h); });
      li.appendChild(chip); li.appendChild(t); li.appendChild(b); list.appendChild(li);
    });
    copyAll.disabled = !colours.length;
  }
  /* yield between the steps, so no single task blocks input for long */
  function pause() { return window.scheduler && scheduler.yield ? scheduler.yield() : new Promise(function (r) { setTimeout(r, 0); }); }
  function compute() {
    if (!img) return Promise.resolve();
    var my = ++run;
    return pause().then(function () {
      if (my !== run) return;
      if (sample) return;
      var k = Math.min(1, SAMPLE / Math.max(img.width, img.height)), b = stripBox();
      return Promise.all([resized(0, 0, img.width, img.height, Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)), "medium"),
        resized(b[0], b[1], b[2], b[3], W, TOP, "high")]).then(function (r) {
        if (my !== run) return;
        strip = r[1]; sample = getSample(r[0]);
      });
    }).then(function () {
      if (my !== run) return;
      return pause().then(function () {
        if (my !== run) return;
        colours = kmeans(sample, +val("k"));
        renderList();
        return pause().then(function () {
          if (my !== run) return;
          paint(ctx);
          $("st-download").disabled = false; $("st-share").disabled = false;
        });
      });
    });
  }
  var run = 0;
  function setImage(d, f, msg) { img = d.image; file = f; sample = null; strip = null; compute().then(function () { S.say(msg + " " + colours.length + " colours found."); }); }
  copyAll.addEventListener("click", function () { copy(sorted().map(function (c) { return hex(c.rgb); }).join(", "), "all hex codes"); });
  document.querySelectorAll('input[name="k"],input[name="sort"]').forEach(function (r) {
    r.addEventListener("change", function () { if (r.name === "k") compute(); else { renderList(); paint(ctx); } S.say(r.nextElementSibling.textContent + " selected."); });
  });
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my !== gen) return; setImage(d, files[0], "Image opened."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!colours.length) return null;
      var out = document.createElement("canvas"); out.width = W; out.height = H; paint(out.getContext("2d"));
      return S.toBlob(out, "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-palette") + ".png" }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-photo.jpg?v=20261206-studio").then(function (b) {
      return S.decode(b).then(function (d) { if (my !== gen) return; setImage(d, new File([b], "example-photo.jpg", { type: "image/jpeg" }), "Example photo loaded."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  /* load the example when the page is idle, so it never competes with the first paint */
  if (window.requestIdleCallback) requestIdleCallback(example, { timeout: 1200 }); else setTimeout(example, 0);
})();

/* Long Image Splitter: cut a tall image into 2 to 4 parts, with overlap, numbering and optional 3:4 padding.
   The ZIP is written here with a small built-in writer (stored, no compression: PNG is already compressed).
   Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d"), list = $("st-parts"), zipBtn = $("st-zip"), shareBtn = $("st-share");
  var ov = $("st-overlap"), num = $("st-num"), padc = $("st-padc");
  var img = null, file = null, gen = 0;
  var GAP = 40, PREVIEW_H = 1200;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }

  function plan() {
    var n = +val("n"), o = ov.value / 100, W = img.width, H = img.height;
    var h = Math.min(H, Math.ceil(H / (n - (n - 1) * o))), step = (H - h) / (n - 1), parts = [];
    for (var i = 0; i < n; i++) {
      var y = Math.round(i * step), sh = Math.min(h, H - y), cw = W, ch = sh;
      if (val("shape") === "34") { if (W / sh > 3 / 4) ch = Math.round(W * 4 / 3); else cw = Math.round(sh * 3 / 4); }
      parts.push({ i: i, n: n, y: y, h: sh, W: cw, H: ch });
    }
    return parts;
  }
  function badge(c, t, W, s) {
    var fs = Math.round(30 * s), px = 14 * s, py = 8 * s;
    c.font = "700 " + fs + "px system-ui, -apple-system, Segoe UI, sans-serif";
    var w = c.measureText(t).width + px * 2, h = fs + py * 2, m = 18 * s, x = W - w - m;
    c.fillStyle = "rgba(17,17,17,.78)"; c.beginPath();
    if (c.roundRect) c.roundRect(x, m, w, h, h / 2); else c.rect(x, m, w, h);
    c.fill(); c.fillStyle = "#fff"; c.textBaseline = "middle"; c.fillText(t, x + px, m + h / 2 + 1);
  }
  function renderPart(p, c, ox, oy, k) {
    k = k || 1;
    c.fillStyle = padc.value; c.fillRect(ox, oy, p.W * k, p.H * k);
    var dx = ox + (p.W - img.width) / 2 * k, dy = oy + (p.H - p.h) / 2 * k;
    c.imageSmoothingQuality = "high";
    c.drawImage(img, 0, p.y, img.width, p.h, dx, dy, img.width * k, p.h * k);
    if (num.checked) { c.save(); c.translate(ox, oy); badge(c, (p.i + 1) + "/" + p.n, p.W * k, Math.max(p.W, p.H) * k / 1100); c.restore(); }
  }
  function partCanvas(p) {
    var c = document.createElement("canvas"); c.width = p.W; c.height = p.H; renderPart(p, c.getContext("2d"), 0, 0, 1); return c;
  }
  function draw() {
    $("st-overlap-o").textContent = ov.value + "%"; $("st-padc-f").hidden = val("shape") !== "34";
    if (!img) return;
    var ps = plan(), maxH = Math.max.apply(null, ps.map(function (p) { return p.H; })), k = Math.min(1, PREVIEW_H / maxH);
    var W = Math.round(ps.reduce(function (a, p) { return a + p.W * k; }, 0) + GAP * (ps.length - 1)), H = Math.round(maxH * k);
    if (canvas.width !== W) canvas.width = W; if (canvas.height !== H) canvas.height = H;
    ctx.clearRect(0, 0, W, H);
    var x = 0; ps.forEach(function (p) { renderPart(p, ctx, x, 0, k); x += p.W * k + GAP; });
    renderList(ps);
    zipBtn.disabled = false; shareBtn.disabled = false;
  }
  function name(p) { return S.baseName(file) + "-part-" + (p.i + 1) + "-of-" + p.n + ".png"; }
  function renderList(ps) {
    list.innerHTML = "";
    ps.forEach(function (p) {
      var li = document.createElement("li"); li.className = "st-item";
      var th = document.createElement("canvas"); th.width = 96; th.height = 96; th.setAttribute("aria-hidden", "true");
      var tc = th.getContext("2d"), k = Math.min(96 / p.W, 96 / p.H); tc.save(); tc.translate((96 - p.W * k) / 2, (96 - p.H * k) / 2); renderPart(p, tc, 0, 0, k); tc.restore();
      var nm = document.createElement("span"); nm.className = "s2-name"; nm.textContent = "Part " + (p.i + 1) + " of " + p.n + " · " + p.W + " × " + p.H;
      var b = document.createElement("button"); b.type = "button"; b.className = "st-btn st-ghost"; b.textContent = "Download"; b.setAttribute("aria-label", "Download part " + (p.i + 1));
      b.addEventListener("click", function () {
        S.toBlob(partCanvas(p), "image/png").then(function (bl) { S.download(bl, name(p)); S.say("Downloaded " + name(p) + " (" + S.fmtBytes(bl.size) + ")."); })
          .catch(function () { S.say("Could not make that part."); });
      });
      li.appendChild(th); li.appendChild(nm); li.appendChild(b); list.appendChild(li);
    });
  }
  function blobs() {
    var ps = plan();
    return Promise.all(ps.map(function (p) { return S.toBlob(partCanvas(p), "image/png").then(function (b) { return { name: name(p), blob: b }; }); }));
  }

  /* ---- tiny ZIP writer (store only) ---- */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var now = new Date(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var nm = enc.encode(f.name), d = f.data, crc = crc32(d);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true);
      lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nm, d);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true);
      ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), nm);
      off += 30 + nm.length + d.length;
    });
    var csize = central.reduce(function (a, b) { return a + b.length; }, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: "application/zip" });
  }
  zipBtn.addEventListener("click", function () {
    if (!img) return; zipBtn.disabled = true; S.say("Making the ZIP…");
    blobs().then(function (bs) { return Promise.all(bs.map(function (b) { return b.blob.arrayBuffer().then(function (ab) { return { name: b.name, data: new Uint8Array(ab) }; }); })); })
      .then(function (fs) { var z = zip(fs), n = S.baseName(file) + "-parts.zip"; S.download(z, n); S.say("Downloaded " + n + " with " + fs.length + " parts (" + S.fmtBytes(z.size) + ")."); })
      .catch(function () { S.say("Could not make the ZIP. Try fewer parts or download them one by one."); })
      .then(function () { zipBtn.disabled = false; });
  });
  if (S.canShareFiles()) shareBtn.hidden = false;
  shareBtn.addEventListener("click", function () {
    blobs().then(function (bs) { return navigator.share({ files: bs.map(function (b) { return new File([b.blob], b.name, { type: "image/png" }); }) }); })
      .then(function () { S.say("Shared."); }, function (e) { if (!e || e.name !== "AbortError") S.say("Could not share. Download the ZIP instead."); });
  });
  [ov, padc].forEach(function (el) { el.addEventListener("input", draw); });
  num.addEventListener("change", draw);
  document.querySelectorAll('input[name="n"],input[name="shape"]').forEach(function (r) { r.addEventListener("change", function () { draw(); S.say(r.nextElementSibling.textContent + " selected."); }); });
  function setImage(d, f, msg) {
    img = d.image; file = f; draw();
    S.say(msg + (img.height < img.width * 1.3 ? " This image is not very tall; the parts will be wide strips." : ""));
  }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my !== gen) return; setImage(d, files[0], "Image opened."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  function example() {
    var my = ++gen;
    S.fetchBlob("/split/example-long.webp?v=20261206-studio2").then(function (b) {
      return S.decode(b).then(function (d) { if (my !== gen) return; setImage(d, new File([b], "example-long.png", { type: "image/png" }), "Example long screenshot loaded."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  draw(); example();
})();

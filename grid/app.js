/* X Photo Grid: split one photo into 2 (side by side) or 4 (2 × 2) parts that line up as one picture in a post.
   Same 16:9 media frame as Crop Preview. The ZIP is written with a small built-in writer (stored, PNG is already compressed).
   Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d"), list = $("st-parts"), zipBtn = $("st-zip"), shareBtn = $("st-share");
  var zoom = $("st-zoom"), pxI = $("st-px"), pyI = $("st-py"), gapon = $("st-gapon");
  var img = null, file = null, gen = 0, raf = 0, PW = 1600, GAPF = .008;
  var LAYOUT = { 2: { c: 2, r: 1, a: 8 / 9, W: 1200, H: 1350 }, 4: { c: 2, r: 2, a: 16 / 9, W: 1200, H: 675 } };
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  /* The crop rectangle in the photo and the source rectangle of each part. */
  function plan() {
    var L = LAYOUT[val("n")], g = gapon.checked ? GAPF : 0;
    var Fw = L.c + (L.c - 1) * g, Fh = L.r / L.a + (L.r - 1) * g, fa = Fw / Fh, ia = img.width / img.height, z = zoom.value / 100, sw, sh;
    if (ia > fa) { sh = img.height / z; sw = sh * fa; } else { sw = img.width / z; sh = sw / fa; }
    var sx = (img.width - sw) * pxI.value / 100, sy = (img.height - sh) * pyI.value / 100, u = sw / Fw, parts = [];
    for (var r = 0; r < L.r; r++) for (var c = 0; c < L.c; c++)
      parts.push({ i: parts.length, n: L.c * L.r, x: sx + c * (1 + g) * u, y: sy + r * (1 / L.a + g) * u, w: u, h: u / L.a, W: L.W, H: L.H });
    return { L: L, sx: sx, sy: sy, sw: sw, sh: sh, parts: parts };
  }
  function partCanvas(p) {
    var c = document.createElement("canvas"); c.width = p.W; c.height = p.H; var x = c.getContext("2d");
    x.imageSmoothingQuality = "high"; x.drawImage(img, p.x, p.y, p.w, p.h, 0, 0, p.W, p.H); return c;
  }
  function badge(c, t, x, y, s) {
    var fs = Math.round(30 * s), pd = 12 * s; c.font = "700 " + fs + "px system-ui, -apple-system, Segoe UI, sans-serif";
    var w = c.measureText(t).width + pd * 2, h = fs + pd * 1.4;
    c.fillStyle = "rgba(17,17,17,.78)"; c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, h / 2); else c.rect(x, y, w, h); c.fill();
    c.fillStyle = "#fff"; c.textBaseline = "middle"; c.fillText(t, x + pd, y + h / 2 + 1);
  }
  function draw() {
    $("st-zoom-o").textContent = zoom.value + "%"; $("st-px-o").textContent = Math.round(pxI.value) + "%"; $("st-py-o").textContent = Math.round(pyI.value) + "%";
    if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var P = plan(), k = PW / P.sw, H = Math.round(P.sh * k), dark = document.documentElement.classList.contains("dark");
      if (canvas.width !== PW) canvas.width = PW; if (canvas.height !== H) canvas.height = H;
      ctx.fillStyle = dark ? "#000" : "#fff"; ctx.fillRect(0, 0, PW, H);
      ctx.imageSmoothingQuality = "high";
      P.parts.forEach(function (p) {
        var x = (p.x - P.sx) * k, y = (p.y - P.sy) * k, w = p.w * k, h = p.h * k;
        ctx.drawImage(img, p.x, p.y, p.w, p.h, x, y, w, h);
        badge(ctx, String(p.i + 1), x + 16, y + 16, 1);
      });
      renderList(P.parts); zipBtn.disabled = false; shareBtn.disabled = false;
    });
  }
  function name(p) { return S.baseName(file) + "-grid-" + (p.i + 1) + "-of-" + p.n + ".png"; }
  function renderList(ps) {
    list.innerHTML = "";
    ps.forEach(function (p) {
      var li = document.createElement("li"); li.className = "st-item";
      var th = document.createElement("canvas"); th.width = 96; th.height = 96; th.setAttribute("aria-hidden", "true");
      var tc = th.getContext("2d"), k = Math.min(96 / p.W, 96 / p.H); tc.drawImage(img, p.x, p.y, p.w, p.h, (96 - p.W * k) / 2, (96 - p.H * k) / 2, p.W * k, p.H * k);
      var nm = document.createElement("span"); nm.className = "s2-name"; nm.textContent = "Part " + (p.i + 1) + " of " + p.n + " · " + p.W + " × " + p.H;
      var b = document.createElement("button"); b.type = "button"; b.className = "st-btn st-ghost"; b.textContent = "Download"; b.setAttribute("aria-label", "Download part " + (p.i + 1));
      b.addEventListener("click", function () {
        S.toBlob(partCanvas(p), "image/png").then(function (bl) { S.download(bl, name(p)); S.say("Downloaded " + name(p) + " (" + S.fmtBytes(bl.size) + ")."); })
          .catch(function () { S.say("Could not make that part."); });
      });
      li.appendChild(th); li.appendChild(nm); li.appendChild(b); list.appendChild(li);
    });
  }
  function blobs() { return Promise.all(plan().parts.map(function (p) { return S.toBlob(partCanvas(p), "image/png").then(function (b) { return { name: name(p), blob: b }; }); })); }
  /* ---- tiny ZIP writer (store only), same as Splitter ---- */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var now = new Date(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var nm = enc.encode(f.name), d = f.data, crc = crc32(d), lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true);
      lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nm, d);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true);
      ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), nm); off += 30 + nm.length + d.length;
    });
    var csize = central.reduce(function (a, b) { return a + b.length; }, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: "application/zip" });
  }
  zipBtn.addEventListener("click", function () {
    if (!img) return; zipBtn.disabled = true; S.say("Making the ZIP…");
    blobs().then(function (bs) { return Promise.all(bs.map(function (b) { return b.blob.arrayBuffer().then(function (ab) { return { name: b.name, data: new Uint8Array(ab) }; }); })); })
      .then(function (fs) { var z = zip(fs), n = S.baseName(file) + "-grid.zip"; S.download(z, n); S.say("Downloaded " + n + " with " + fs.length + " parts (" + S.fmtBytes(z.size) + ")."); })
      .catch(function () { S.say("Could not make the ZIP. Download the parts one by one."); })
      .then(function () { zipBtn.disabled = false; });
  });
  if (S.canShareFiles()) shareBtn.hidden = false;
  shareBtn.addEventListener("click", function () {
    blobs().then(function (bs) { return navigator.share({ files: bs.map(function (b) { return new File([b.blob], b.name, { type: "image/png" }); }) }); })
      .then(function () { S.say("Shared."); }, function (e) { if (!e || e.name !== "AbortError") S.say("Could not share. Download the ZIP instead."); });
  });
  [zoom, pxI, pyI].forEach(function (el) { el.addEventListener("input", draw); });
  gapon.addEventListener("change", draw);
  document.querySelectorAll('input[name="n"]').forEach(function (r) { r.addEventListener("change", function () { draw(); S.say(r.nextElementSibling.textContent + " selected."); }); });
  var drag = null;
  canvas.classList.add("s3-grab");
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || (e.pointerType === "mouse" && e.button !== 0)) return;
    var P = plan(), q = S.canvasPoint(canvas, e);
    drag = { x: q.x, y: q.y, px: +pxI.value, py: +pyI.value, k: canvas.width / P.sw, ex: img.width - P.sw, ey: img.height - P.sh };
    canvas.setPointerCapture(e.pointerId); canvas.classList.add("s3-grabbing"); e.preventDefault();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    var q = S.canvasPoint(canvas, e);
    if (drag.ex > 0) pxI.value = S.clamp(drag.px - (q.x - drag.x) / drag.k / drag.ex * 100, 0, 100);
    if (drag.ey > 0) pyI.value = S.clamp(drag.py - (q.y - drag.y) / drag.k / drag.ey * 100, 0, 100);
    draw();
  });
  canvas.addEventListener("lostpointercapture", function () { drag = null; canvas.classList.remove("s3-grabbing"); });
  canvas.addEventListener("keydown", function (e) {
    var d = e.shiftKey ? 10 : 2, k = { ArrowLeft: [pxI, d], ArrowRight: [pxI, -d], ArrowUp: [pyI, d], ArrowDown: [pyI, -d] }[e.key];
    if (!k || !img) return; e.preventDefault(); k[0].value = S.clamp(+k[0].value + k[1], 0, 100); draw();
  });
  $("st-reset").addEventListener("click", function () { zoom.value = 100; pxI.value = 50; pyI.value = 50; draw(); S.say("Position reset."); });
  function setImage(d, f, msg) { img = d.image; file = f; draw(); S.say(msg); }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my === gen) setImage(d, files[0], "Photo opened. Drag it to choose what shows."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-photo.jpg?v=20261206-studio").then(function (b) {
      return S.decode(b).then(function (d) { if (my === gen) setImage(d, new File([b], "example-photo.jpg", { type: "image/jpeg" }), "Example photo loaded."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  draw(); example();
})();

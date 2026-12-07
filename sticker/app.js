/* Sticker: a layered die-cut sticker. The photo becomes a rounded card with a thick border; the subject is cut out
   (on-device MediaPipe segmentation, see /cutout/seg.js) and laid on top with its own outline, so it can pop out of the card.
   Soft shadow, transparent PNG by default. Card only needs no AI. Runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  var S = window.Studio, G = window.StudioSeg, G2 = window.StudioSeg, $ = S.$;
  var canvas = $("st-canvas"), ctx = canvas.getContext("2d"), run = $("st-run"), prog = $("st-prog");
  var radius = $("st-radius"), border = $("st-border"), top = $("st-top"), sides = $("st-sides"), outw = $("st-outw"), oc = $("st-oc"), shadow = $("st-shadow"), pop = $("st-pop"), bgc = $("st-bgc");
  var BG = { white: "#ffffff", grey: "#ececef", black: "#111111", yellow: "#ffe08a", sky: "#bfe3ff" };
  var img = null, file = null, preview = null, gen = 0, mask = null, pts = [{ x: .5, y: .5 }], busy = false, raf = 0, PREVIEW_MAX = 1100, EXPORT_MAX = 2400;
  function val(n) { return document.querySelector('input[name="' + n + '"]:checked').value; }
  function scaled(src, max) {
    var k = Math.min(1, max / Math.max(src.width, src.height)); if (k === 1 && src.getContext) return src;
    var c = document.createElement("canvas"); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); return c;
  }
  function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); else c.rect(x, y, w, h); }
  /* A solid-colour copy of a placed alpha shape (canvas W × H), grown by r pixels (drawn at offsets around a circle). */
  function grow(src, r, colour) {
    var c = document.createElement("canvas"); c.width = src.width; c.height = src.height; var x = c.getContext("2d");
    x.drawImage(src, 0, 0);
    if (r > 0) [1, .66, .33].forEach(function (f) {
      var n = Math.min(48, Math.max(12, Math.round(r * f * 1.2)));
      for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; x.drawImage(src, Math.cos(a) * r * f, Math.sin(a) * r * f); }
    });
    x.globalCompositeOperation = "source-in"; x.fillStyle = colour; x.fillRect(0, 0, c.width, c.height);
    return c;
  }
  function blank(W, H) { var c = document.createElement("canvas"); c.width = W; c.height = H; return c; }
  /* Shapes in the strip above the card top that stand out from the strip's main colour (for example big letters),
     kept only where they touch the card, smoothed, as an alpha canvas at low resolution covering the photo. */
  function riseMask(src, cx, cy, cw) {
    var k = Math.min(1, 400 / src.width), lw = Math.max(1, Math.round(src.width * k)), lh = Math.max(1, Math.round(src.height * k)), top = Math.round(cy * k);
    if (top < 2) return null;
    var c = blank(lw, lh), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, lw, lh);
    var d = x.getImageData(0, 0, lw, top + 1).data, x0 = Math.round(cx * k), x1 = Math.round((cx + cw) * k);
    var R = [], G = [], B = [], i, X, Y;
    for (Y = 0; Y < top; Y += 2) for (X = x0; X < x1; X += 2) { i = (Y * lw + X) * 4; R.push(d[i]); G.push(d[i + 1]); B.push(d[i + 2]); }
    function med(a) { a.sort(function (p, q) { return p - q; }); return a[a.length >> 1] || 0; }
    var mr = med(R), mg = med(G), mb = med(B), sel = new Uint8Array(lw * (top + 1)), keep = new Uint8ClampedArray(lw * lh), st = [];
    for (Y = 0; Y <= top; Y++) for (X = x0; X < x1; X++) { i = (Y * lw + X) * 4; if (Math.abs(d[i] - mr) + Math.abs(d[i + 1] - mg) + Math.abs(d[i + 2] - mb) > 110) sel[Y * lw + X] = 1; }
    for (X = x0; X < x1; X++) if (sel[top * lw + X]) { keep[top * lw + X] = 255; st.push(top * lw + X); }
    while (st.length) {
      var q = st.pop(), qx = q % lw, qy = (q - qx) / lw;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o) {
        var nx = qx + o[0], ny = qy + o[1], ni = ny * lw + nx;
        if (nx >= x0 && nx < x1 && ny >= 0 && ny <= top && sel[ni] && !keep[ni]) { keep[ni] = 255; st.push(ni); }
      });
    }
    var any = false; for (i = 0; i < top * lw; i++) if (keep[i]) { any = true; break; }
    if (!any) return null;
    for (Y = top; Y < lh; Y++) for (X = x0; X < x1; X++) keep[Y * lw + X] = 255; /* overlap with the card so the blur joins them */
    /* blur, then a low threshold: rounds the shapes and grows them a little, so a margin of background shows around them */
    var r = Math.max(2, Math.round(lw * .018)), sm = G2.blur(G2.blur(keep, lw, lh, r), lw, lh, r), id = x.createImageData(lw, lh);
    for (i = 0; i < lw * lh; i++) { var v = sm[i] > 40 ? 255 : sm[i] > 20 ? (sm[i] - 20) * 12 : 0; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = v; }
    x.putImageData(id, 0, 0); return c;
  }
  /* Draw the whole sticker for a source image; returns a canvas. */
  function build(src) {
    var style = val("style"), w = src.width, h = src.height, sh = Math.min(w, h), colour = oc.value;
    var B = sh * border.value / 100, O = sh * outw.value / 100, s = shadow.value / 100;
    if (style !== "card" && !mask) style = "card";
    var useSub = style !== "card", ac = useSub ? G.alphaCanvas(mask, .5, Math.max(1, sh / 600), w) : null;
    var M = Math.round(B + O + sh * .02 + s * sh * .06);
    var cx = sides.value / 100 * w, cy = top.value / 100 * h, cw = w - 2 * cx, ch = h - cy, R = radius.value / 100 * Math.min(cw, ch);
    var rise = style !== "cut" && $("st-rise").checked ? riseMask(src, cx, cy, cw) : null;
    /* the area to show, in photo pixels */
    var L = cx, Rt = cx + cw, T = cy, Bt = h, bs;
    if (style === "cut") { bs = G.bounds(ac) || { x: 0, y: 0, w: 1, h: 1 }; L = bs.x * w; Rt = (bs.x + bs.w) * w; T = bs.y * h; Bt = (bs.y + bs.h) * h; }
    else {
      if (rise) { bs = G.bounds(rise); if (bs) T = Math.min(T, bs.y * h); }
      if (useSub && (pop.checked || style === "cut")) { bs = G.bounds(ac); if (bs) { L = Math.min(L, bs.x * w); Rt = Math.max(Rt, (bs.x + bs.w) * w); T = Math.min(T, bs.y * h); Bt = Math.max(Bt, (bs.y + bs.h) * h); } }
    }
    var W = Math.round(Rt - L + 2 * M), H = Math.round(Bt - T + 2 * M), ox = M - L, oy = M - T;
    var out = blank(W, H), x = out.getContext("2d"); x.imageSmoothingQuality = "high";
    var bg = val("bg");
    if (bg !== "none") { x.fillStyle = bg === "custom" ? bgc.value : BG[bg]; x.fillRect(0, 0, W, H); }
    var card = null, sub = null;
    if (style !== "cut") {
      card = blank(W, H); var cc = card.getContext("2d"); cc.fillStyle = "#fff"; rrect(cc, ox + cx, oy + cy, cw, ch, R); cc.fill();
      if (rise) { cc.imageSmoothingQuality = "high"; cc.drawImage(rise, ox, oy, w, h); }
    }
    if (useSub) { sub = blank(W, H); sub.getContext("2d").drawImage(ac, ox, oy, w, h); }
    var subOut = sub ? grow(sub, O, colour) : null;
    if (subOut && style === "layer") {
      /* where the subject runs off the photo (usually the bottom), keep its outline inside the card border */
      var so = subOut.getContext("2d"), eb = Math.max(B, 1);
      so.clearRect(0, oy + h + eb, W, H); so.clearRect(0, 0, ox - eb, H); so.clearRect(ox + w + eb, 0, W, H);
    }
    /* silhouette: the card grown by its border, plus the subject grown by its outline */
    var sil = blank(W, H), sx = sil.getContext("2d");
    if (card && rise) sx.drawImage(grow(card, B, colour), 0, 0);
    else if (card) { sx.fillStyle = colour; rrect(sx, ox + cx - B, oy + cy - B, cw + 2 * B, ch + 2 * B, R + B); sx.fill(); } /* a plain card: just a bigger rounded rectangle */
    if (subOut && (style === "cut" || pop.checked)) sx.drawImage(subOut, 0, 0);
    if (s > 0) {
      x.save(); x.shadowColor = "rgba(0,0,0," + (.12 + .33 * s).toFixed(2) + ")"; x.shadowBlur = sh * (.012 + .045 * s); x.shadowOffsetY = sh * (.004 + .018 * s);
      x.drawImage(sil, 0, 0); x.restore();
    }
    x.drawImage(sil, 0, 0);
    if (card) { var ph = blank(W, H), pc = ph.getContext("2d"); pc.drawImage(src, ox, oy, w, h); pc.globalCompositeOperation = "destination-in"; pc.drawImage(card, 0, 0); x.drawImage(ph, 0, 0); }
    if (sub) {
      var lay = blank(W, H), lc = lay.getContext("2d");
      if (style === "layer") lc.drawImage(subOut, 0, 0);
      var sj = blank(W, H), jc = sj.getContext("2d"); jc.drawImage(src, ox, oy, w, h); jc.globalCompositeOperation = "destination-in"; jc.drawImage(sub, 0, 0);
      lc.drawImage(sj, 0, 0);
      if (style === "layer" && !pop.checked) { lc.globalCompositeOperation = "destination-in"; lc.drawImage(card, 0, 0); }
      x.save();
      if (style === "layer" && s > 0) { x.shadowColor = "rgba(0,0,0," + (.1 + .2 * s).toFixed(2) + ")"; x.shadowBlur = sh * .012 * (.5 + s); x.shadowOffsetY = sh * .005 * (.5 + s); }
      x.drawImage(lay, 0, 0); x.restore();
    }
    return out;
  }
  function outputs() {
    $("st-radius-o").textContent = radius.value + "%"; $("st-border-o").textContent = border.value + "%"; $("st-top-o").textContent = top.value + "%";
    $("st-sides-o").textContent = sides.value + "%"; $("st-outw-o").textContent = outw.value + "%"; $("st-shadow-o").textContent = shadow.value;
    var st = val("style"); $("st-find-f").hidden = st === "card"; $("st-pop-f").hidden = st !== "layer"; $("st-outw-f").hidden = st === "card";
    radius.disabled = border.disabled = top.disabled = sides.disabled = $("st-rise").disabled = st === "cut";
    $("st-bgc-f").hidden = val("bg") !== "custom"; run.hidden = st === "card";
  }
  function draw() {
    outputs(); if (!img) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var st = val("style"), out = (st !== "card" && !mask && val("find") === "tap") ? preview : build(preview);
      if (canvas.width !== out.width) canvas.width = out.width; if (canvas.height !== out.height) canvas.height = out.height;
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(out, 0, 0);
      if (out === preview && val("find") === "tap") pts.forEach(function (p) {
        var r = Math.max(8, canvas.width / 90); ctx.beginPath(); ctx.arc(p.x * canvas.width, p.y * canvas.height, r, 0, Math.PI * 2);
        ctx.fillStyle = "#d62828"; ctx.fill(); ctx.lineWidth = r * .35; ctx.strokeStyle = "#fff"; ctx.stroke();
      });
      var ready = st === "card" || !!mask; $("st-download").disabled = !ready; $("st-share").disabled = !ready; run.disabled = busy;
    });
  }
  function segment() {
    if (!img || busy) return;
    var kind = val("find"), my = gen; busy = true; run.disabled = true; prog.hidden = false; prog.removeAttribute("value");
    S.say(G.loaded(kind) ? "Cutting out the subject…" : "Loading the AI model from this site (" + "about 16 MB" + ", once)…");
    (kind === "person" ? G.person(img) : G.tap(img, pts)).then(function (m) {
      if (my !== gen) return;
      mask = m; draw();
      S.say(G.bounds(G.alphaCanvas(m, .5, 0)) ? "Sticker made. Shape it with the sliders, then download the PNG." : "No subject found. Try What I tap and tap it, or use Card only.");
    }).catch(function () { S.say("The AI model could not load or run in this browser. Card only still works."); })
      .then(function () { busy = false; prog.hidden = true; run.disabled = false; });
  }
  run.addEventListener("click", segment);
  canvas.addEventListener("pointerdown", function (e) {
    if (!img || busy || val("style") === "card" || val("find") !== "tap" || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (mask) { S.say("Press Reset to pick the subject again."); return; }
    var q = S.canvasPoint(canvas, e); pts = [{ x: S.clamp(q.x / canvas.width, 0, 1), y: S.clamp(q.y / canvas.height, 0, 1) }];
    e.preventDefault(); draw(); S.say("Point set. Press Make sticker.");
  });
  canvas.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && img && val("style") !== "card") { e.preventDefault(); segment(); } });
  document.querySelectorAll("#st-form input").forEach(function (el) { el.addEventListener("input", draw); el.addEventListener("change", draw); });
  document.querySelectorAll('input[name="find"]').forEach(function (r) { r.addEventListener("change", function () { mask = null; gen++; draw(); }); });
  function clear() { gen++; mask = null; pts = [{ x: .5, y: .5 }]; busy = false; prog.hidden = true; }
  $("st-reset").addEventListener("click", function () { clear(); draw(); S.say("Reset. Press Make sticker to cut out the subject again."); });
  function setImage(d, f, msg) { img = scaled(d.image, EXPORT_MAX); file = f; preview = scaled(img, PREVIEW_MAX); clear(); draw(); S.say(msg); }
  function open(files) {
    var my = ++gen;
    S.decode(files[0]).then(function (d) { if (my === gen) setImage(d, files[0], "Photo opened. Press Make sticker."); })
      .catch(function () { if (my === gen) S.say("Could not open that image."); });
  }
  S.wireInput({ zone: $("st-preview"), inputs: [$("st-file")], onFiles: open });
  S.wireExport({
    download: $("st-download"), share: $("st-share"), make: function () {
      if (!img || (val("style") !== "card" && !mask)) return null;
      return S.toBlob(build(img), "image/png").then(function (b) { return { blob: b, name: S.baseName(file, "-sticker") + ".png" }; });
    }
  });
  function example() {
    var my = ++gen;
    S.fetchBlob("/studio/example-portrait.jpg?v=20261207-studio3").then(function (b) {
      return S.decode(b).then(function (d) { if (my === gen) setImage(d, new File([b], "example-portrait.jpg", { type: "image/jpeg" }), "Example photo loaded: a generated photo, not a real person. Press Make sticker."); });
    }).catch(function () {});
  }
  $("st-example").addEventListener("click", example);
  outputs(); example();
})();

/* Image Studio: shared on-device segmentation for Background Remover and Sticker.
   MediaPipe Tasks Vision (Apache 2.0) and its WASM runtime are self-hosted in /faceblur/vendor/, the two models in
   /cutout/vendor/ (selfie_segmenter for people, magic_touch for a tapped object). They load from this site only when
   asked. The image never leaves the device. */
(function () {
  "use strict";
  var BASE = "/faceblur/vendor/", MODELS = "/cutout/vendor/", VER = "20261206-studio2", MAX = 1536;
  var mpP = null, segP = {};
  function runtime() {
    return mpP || (mpP = import(BASE + "vision_bundle.mjs?v=" + VER).then(function (m) {
      return m.FilesetResolver.forVisionTasks(BASE + "wasm").then(function (fs) { return { m: m, fs: fs }; });
    }).catch(function (e) { mpP = null; throw e; }));
  }
  /* The WASM runtime prints "INFO: Created TensorFlow Lite XNNPACK delegate" through console.error. That is not an
     error, so only that known INFO line is dropped while the model is created and run; real errors still show. */
  function quiet(fn) {
    var orig = console.error;
    console.error = function (m) { if (typeof m === "string" && /^INFO: /.test(m)) return; return orig.apply(console, arguments); };
    return Promise.resolve().then(fn).then(function (v) { console.error = orig; return v; }, function (e) { console.error = orig; throw e; });
  }
  function segmenter(kind) {
    return segP[kind] || (segP[kind] = runtime().then(function (r) {
      if (kind === "person") return r.m.ImageSegmenter.createFromOptions(r.fs, { baseOptions: { modelAssetPath: MODELS + "selfie_segmenter.tflite?v=20261207-studio3", delegate: "CPU" }, runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false });
      return r.m.InteractiveSegmenter.createFromOptions(r.fs, { baseOptions: { modelAssetPath: MODELS + "magic_touch.tflite?v=20261207-studio3", delegate: "CPU" }, outputConfidenceMasks: true, outputCategoryMask: false });
    }).catch(function (e) { delete segP[kind]; throw e; }));
  }
  /* Downscale the source for the model; the mask is scaled back up when it is applied. */
  function input(src) {
    var w = src.width, h = src.height, k = Math.min(1, MAX / Math.max(w, h));
    var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); return c;
  }
  function grab(res) {
    var m = res.confidenceMasks[0], out = { w: m.width, h: m.height, data: new Float32Array(m.getAsFloat32Array()) };
    if (res.close) res.close();
    return out;
  }
  /* A point well inside the person: the confident pixel closest to the centre of the confident area. */
  function core(m) {
    var w = m.w, h = m.h, d = m.data, sx = 0, sy = 0, n = 0, x, y;
    for (y = 0; y < h; y += 2) for (x = 0; x < w; x += 2) if (d[y * w + x] > .8) { sx += x; sy += y; n++; }
    if (!n) return null;
    var cx = sx / n, cy = sy / n, best = null, bd = Infinity;
    for (y = 0; y < h; y += 2) for (x = 0; x < w; x += 2) if (d[y * w + x] > .9) { var q = (x - cx) * (x - cx) + (y - cy) * (y - cy); if (q < bd) { bd = q; best = { x: x / w, y: y / h }; } }
    return best || { x: cx / w, y: cy / h };
  }
  /* Confidence mask (0..1) of the person. The selfie model finds where the person is; the interactive model, started
     from a point inside that area, then traces a much sharper outline. If that fails, the selfie mask is used. */
  function person(src) {
    return quiet(function () {
      return segmenter("person").then(function (s) {
        var rough = grab(s.segment(input(src))), pt = core(rough);
        if (!pt) return rough;
        return tapRaw(src, [pt]).then(function (m) {
          var a = 0, b = 0; for (var i = 0; i < m.data.length; i += 7) { if (m.data[i] > .5) a++; if (rough.data[i] > .5) b++; }
          return a > b * .25 ? m : rough;
        }, function () { return rough; });
      });
    });
  }
  /* Confidence mask of the object(s) under the tapped points (x, y in 0..1); several taps are merged. */
  function tap(src, pts) { return quiet(function () { return tapRaw(src, pts); }); }
  function tapRaw(src, pts) {
    return (function () { return segmenter("tap").then(function (s) {
      var c = input(src), acc = null;
      pts.forEach(function (p) {
        var m = grab(s.segment(c, { keypoint: { x: p.x, y: p.y } }));
        if (!acc) acc = m; else for (var i = 0; i < acc.data.length; i++) if (m.data[i] > acc.data[i]) acc.data[i] = m.data[i];
      });
      return acc;
    }); })();
  }
  /* Separable box blur on an 8-bit channel, radius r (run twice ≈ soft gaussian). */
  function blur(a, w, h, r) {
    if (r < 1) return a;
    var t = new Float32Array(w * h), o = new Uint8ClampedArray(w * h), d = 2 * r + 1, x, y, s, i;
    for (y = 0; y < h; y++) {
      s = 0; i = y * w;
      for (x = -r; x <= r; x++) s += a[i + Math.min(w - 1, Math.max(0, x))];
      for (x = 0; x < w; x++) { t[i + x] = s / d; s += a[i + Math.min(w - 1, x + r + 1)] - a[i + Math.max(0, x - r)]; }
    }
    for (x = 0; x < w; x++) {
      s = 0;
      for (y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (y = 0; y < h; y++) { o[y * w + x] = s / d; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; }
    }
    return o;
  }
  /* Turn a confidence mask into an alpha canvas at mask size: cut-off (0..1) and edge softness (px at output size). */
  function alphaCanvas(mask, cut, soft, outW) {
    var w = mask.w, h = mask.h, n = w * h, a = new Uint8ClampedArray(n), lo = cut - .08, hi = cut + .08;
    for (var i = 0; i < n; i++) { var v = (mask.data[i] - lo) / (hi - lo); v = v < 0 ? 0 : v > 1 ? 1 : v; a[i] = v * v * (3 - 2 * v) * 255; }
    var r = Math.round(soft * w / (outW || w) / 2);
    if (r >= 1) a = blur(blur(a, w, h, r), w, h, r);
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var x = c.getContext("2d"), id = x.createImageData(w, h);
    for (i = 0; i < n; i++) { id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = a[i]; }
    x.putImageData(id, 0, 0); return c;
  }
  /* Bounding box of the opaque part of an alpha canvas, in 0..1 units, or null if empty.
     touchTop/Right/Bottom/Left is true when the mask reaches that edge of the source. */
  function bounds(ac) {
    var w = ac.width, h = ac.height, d = ac.getContext("2d").getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1, x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    var edge = 2;
    return { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h, touchTop: y0 <= edge, touchBottom: y1 >= h - 1 - edge, touchLeft: x0 <= edge, touchRight: x1 >= w - 1 - edge };
  }
  /* Separable box blur for Float32 channels (two passes ≈ soft gaussian when called twice). */
  function blurF(a, w, h, r) {
    if (r < 1) return a;
    var t = new Float32Array(w * h), o = new Float32Array(w * h), d = 2 * r + 1, x, y, s, i;
    for (y = 0; y < h; y++) {
      s = 0; i = y * w;
      for (x = -r; x <= r; x++) s += a[i + Math.min(w - 1, Math.max(0, x))];
      for (x = 0; x < w; x++) { t[i + x] = s / d; s += a[i + Math.min(w - 1, x + r + 1)] - a[i + Math.max(0, x - r)]; }
    }
    for (x = 0; x < w; x++) {
      s = 0;
      for (y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (y = 0; y < h; y++) { o[y * w + x] = s / d; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; }
    }
    return o;
  }
  function blurF2(a, w, h, r) { return blurF(blurF(a, w, h, r), w, h, r); }
  /* Cut the source with the alpha canvas. Two zones:
     a fully opaque interior (face, sweater, dense hair), and a careful edge in which
     leftover original-background colour that is connected to the outside is flooded away.
     Remaining hair tips are colour-corrected against background sampled just outside the mask.
     The interior is never eroded, so the sweater, face and dense curls keep their shape. */
  function colDist(r1, g1, b1, r2, g2, b2) {
    var dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db);
  }
  function warmth(r, g, b) { return (r - g) + 0.3 * (r - b); }
  function floodEat(eatable, outside, W, H, maxDepth) {
    var n = W * H, depth = new Uint8Array(n), eaten = new Uint8Array(n);
    var qx = new Int32Array(n), qy = new Int32Array(n), qh = 0, qt = 0;
    var x, y, i, j, d, nx, ny, nd, k;
    for (i = 0; i < n; i++) depth[i] = 255;
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        if (!outside[i]) continue;
        if (y > 0 && !outside[i - W] || y < H - 1 && !outside[i + W] || x > 0 && !outside[i - 1] || x < W - 1 && !outside[i + 1] || y === 0 || x === 0 || y === H - 1 || x === W - 1) {
          depth[i] = 0; qx[qt] = x; qy[qt] = y; qt++;
        }
      }
    }
    var nbx = [0, 0, -1, 1], nby = [-1, 1, 0, 0];
    while (qh < qt) {
      x = qx[qh]; y = qy[qh]; qh++;
      i = y * W + x; d = depth[i];
      if (d >= maxDepth) continue;
      nd = d + 1;
      for (k = 0; k < 4; k++) {
        nx = x + nbx[k]; ny = y + nby[k];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        j = ny * W + nx;
        if (outside[j] || eaten[j] || !eatable[j]) continue;
        if (nd < depth[j]) { depth[j] = nd; eaten[j] = 1; qx[qt] = nx; qy[qt] = ny; qt++; }
      }
    }
    return eaten;
  }
  function cutout(src, ac) {
    var W = src.width, H = src.height, c = document.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, W, H);
    var s = x.getImageData(0, 0, W, H).data;
    var am = document.createElement("canvas"); am.width = W; am.height = H;
    var ax = am.getContext("2d"); ax.imageSmoothingQuality = "high"; ax.drawImage(ac, 0, 0, W, H);
    var ad = ax.getImageData(0, 0, W, H).data;
    var n = W * H, i, j, r, g, b, a, fw, bw, pr, t, dF, dB, rg, exg, wrm;
    var minS = Math.min(W, H);
    var radE = Math.max(12, Math.round(minS / 43));
    var radC = Math.max(14, Math.round(minS / 39));
    var maxDepth = Math.max(18, Math.round(minS / 25));
    var bin = new Float32Array(n), aa0 = new Float32Array(n);
    for (j = 0; j < n; j++) {
      a = ad[j * 4 + 3];
      if (a <= 4) a = 0;
      aa0[j] = a / 255;
      bin[j] = a > 128 ? 1 : 0;
    }
    var prox = blurF2(bin, W, H, radE);
    var fR = new Float32Array(n), fG = new Float32Array(n), fB = new Float32Array(n), fW = new Float32Array(n);
    var bR = new Float32Array(n), bG = new Float32Array(n), bB = new Float32Array(n), bW = new Float32Array(n);
    for (j = 0; j < n; j++) {
      a = aa0[j]; r = s[j * 4]; g = s[j * 4 + 1]; b = s[j * 4 + 2];
      wrm = warmth(r, g, b);
      /* Foreground only from the warm interior, so the olive halo cannot taint it. */
      if (a >= .86 && prox[j] > .8 && wrm > 24) { fR[j] = r; fG[j] = g; fB[j] = b; fW[j] = 1; }
      else if (a <= .07 || prox[j] < .18) { bR[j] = r; bG[j] = g; bB[j] = b; bW[j] = 1; }
    }
    fR = blurF2(fR, W, H, radC); fG = blurF2(fG, W, H, radC); fB = blurF2(fB, W, H, radC); fW = blurF2(fW, W, H, radC);
    bR = blurF2(bR, W, H, radC); bG = blurF2(bG, W, H, radC); bB = blurF2(bB, W, H, radC); bW = blurF2(bW, W, H, radC);
    var eatable = new Uint8Array(n), outside = new Uint8Array(n);
    var T = new Float32Array(n), FR = new Float32Array(n), FG = new Float32Array(n), FB = new Float32Array(n);
    var BR = new Float32Array(n), BG = new Float32Array(n), BB = new Float32Array(n);
    for (j = 0; j < n; j++) {
      a = aa0[j]; r = s[j * 4]; g = s[j * 4 + 1]; b = s[j * 4 + 2];
      if (a < .12) outside[j] = 1;
      fw = fW[j]; bw = bW[j];
      var fr = fw > .04 ? fR[j] / fw : r, fg = fw > .04 ? fG[j] / fw : g, fb = fw > .04 ? fB[j] / fw : b;
      var br = bw > .04 ? bR[j] / bw : r, bg = bw > .04 ? bG[j] / bw : g, bb = bw > .04 ? bB[j] / bw : b;
      FR[j] = fr; FG[j] = fg; FB[j] = fb; BR[j] = br; BG[j] = bg; BB[j] = bb;
      var dr = fr - br, dg = fg - bg, db = fb - bb, denom = dr * dr + dg * dg + db * db;
      t = denom < 80 ? 1 : ((r - br) * dr + (g - bg) * dg + (b - bb) * db) / denom;
      T[j] = t;
      if (a <= .12) continue;
      wrm = warmth(r, g, b); rg = r - g; exg = 2 * g - r - b; pr = prox[j];
      dF = colDist(r, g, b, fr, fg, fb); dB = colDist(r, g, b, br, bg, bb);
      var olive = rg < 40 && exg > 8 && wrm < 72;
      var strong = wrm > 62 && rg > 26;
      var gold = r > 185 && g > 155 && rg > 18 && wrm > 38;
      var protectedPx = !olive && (pr > .88 || strong || gold || (t > .84 && rg > 26) || (dF + 10 < dB && dF < 42 && rg > 18));
      if (!protectedPx && pr < .86 && (t < .72 || olive || (dB + 6 < dF && wrm < 62))) eatable[j] = 1;
    }
    var eaten = floodEat(eatable, outside, W, H, maxDepth);
    var out = x.createImageData(W, H), o = out.data, aa = new Float32Array(n);
    for (j = 0; j < n; j++) {
      i = j * 4; a = aa0[j];
      if (eaten[j] || a <= 0) { aa[j] = 0; continue; }
      r = s[i]; g = s[i + 1]; b = s[i + 2];
      pr = prox[j]; t = T[j];
      var fr = FR[j], fg = FG[j], fb = FB[j], br = BR[j], bg = BG[j], bb = BB[j];
      if (pr < .9 && fW[j] > .04 && bW[j] > .04 && t < 1) {
        var tDiv = t < .28 ? .28 : t, ur, ug, ub, pull;
        ur = br + (r - br) / tDiv; ug = bg + (g - bg) / tDiv; ub = bb + (b - bb) / tDiv;
        if (ur < 0) ur = 0; else if (ur > 255) ur = 255;
        if (ug < 0) ug = 0; else if (ug > 255) ug = 255;
        if (ub < 0) ub = 0; else if (ub > 255) ub = 255;
        if (t < .05 || colDist(ur, ug, ub, fr, fg, fb) > 90) { ur = fr; ug = fg; ub = fb; }
        pull = (1 - (t < 0 ? 0 : t > 1 ? 1 : t)) * .9;
        if (pull > 0) { r += (ur - r) * pull; g += (ug - g) * pull; b += (ub - b) * pull; }
      }
      o[i] = r < 0 ? 0 : r > 255 ? 255 : r;
      o[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      o[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      aa[j] = a;
    }
    /* Soften the kept edge a little; do not let the blur bring eaten halo pixels back (that leaves a ghost). */
    var soft = blurF(aa, W, H, 1);
    for (j = 0; j < n; j++) {
      i = j * 4;
      a = eaten[j] ? 0 : (prox[j] < .86 ? 0.6 * aa[j] + 0.4 * soft[j] : aa[j]);
      if (a <= .02) { o[i] = o[i + 1] = o[i + 2] = o[i + 3] = 0; }
      else o[i + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
    }
    x.putImageData(out, 0, 0); return c;
  }
  function loaded(kind) { return kind === "person" ? !!(segP.person && segP.tap) : !!segP[kind]; }
  window.StudioSeg = { person: person, tap: tap, alphaCanvas: alphaCanvas, bounds: bounds, cutout: cutout, loaded: loaded, blur: blur };
})();

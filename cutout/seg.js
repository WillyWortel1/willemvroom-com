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
  /* Cut the source with the alpha canvas, tighten the edge a little, and defringe semi-transparent pixels
     by removing the estimated original background and pulling their colour toward nearby foreground. */
  function colDist(r1, g1, b1, r2, g2, b2) {
    var dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db);
  }
  function cutout(src, ac) {
    var W = src.width, H = src.height, c = document.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, W, H);
    var s = x.getImageData(0, 0, W, H).data;
    var am = document.createElement("canvas"); am.width = W; am.height = H;
    var ax = am.getContext("2d"); ax.imageSmoothingQuality = "high"; ax.drawImage(ac, 0, 0, W, H);
    var ad = ax.getImageData(0, 0, W, H).data;
    var n = W * H, i, j, r, g, b, a, fw, bw, prox, bin = new Float32Array(n);
    for (j = 0; j < n; j++) {
      a = ad[j * 4 + 3];
      a = a <= 6 ? 0 : a >= 250 ? 255 : Math.max(0, Math.min(255, (a - 8) * 255 / 239));
      ad[j * 4 + 3] = a;
      bin[j] = a > 128 ? 1 : 0;
    }
    /* Proximity: ~1 deep inside the mask, ~0 outside. The mid band is the edge we decontaminate. */
    var radE = Math.max(10, Math.round(Math.min(W, H) / 48));
    prox = blurF2(bin, W, H, radE);
    var fR = new Float32Array(n), fG = new Float32Array(n), fB = new Float32Array(n), fW = new Float32Array(n);
    var bR = new Float32Array(n), bG = new Float32Array(n), bB = new Float32Array(n), bW = new Float32Array(n);
    /* Sample foreground only from the interior, so the coloured halo cannot taint it. */
    for (j = 0; j < n; j++) {
      a = ad[j * 4 + 3]; r = s[j * 4]; g = s[j * 4 + 1]; b = s[j * 4 + 2];
      if (a >= 220 && prox[j] > .78) { fR[j] = r; fG[j] = g; fB[j] = b; fW[j] = 1; }
      else if (a <= 24 || prox[j] < .18) { bR[j] = r; bG[j] = g; bB[j] = b; bW[j] = 1; }
    }
    var radC = Math.max(6, Math.round(Math.min(W, H) / 90));
    fR = blurF2(fR, W, H, radC); fG = blurF2(fG, W, H, radC); fB = blurF2(fB, W, H, radC); fW = blurF2(fW, W, H, radC);
    bR = blurF2(bR, W, H, radC); bG = blurF2(bG, W, H, radC); bB = blurF2(bB, W, H, radC); bW = blurF2(bW, W, H, radC);
    var out = x.createImageData(W, H), o = out.data, aa = new Float32Array(n);
    for (j = 0; j < n; j++) {
      i = j * 4; a = ad[i + 3] / 255; r = s[i]; g = s[i + 1]; b = s[i + 2];
      if (a <= 0) { aa[j] = 0; continue; }
      fw = fW[j]; bw = bW[j];
      var fr = fw > .05 ? fR[j] / fw : r, fg = fw > .05 ? fG[j] / fw : g, fb = fw > .05 ? fB[j] / fw : b;
      var br = bw > .05 ? bR[j] / bw : r, bg = bw > .05 ? bG[j] / bw : g, bb = bw > .05 ? bB[j] / bw : b;
      var pr = prox[j];
      if (fw > .05 && bw > .05 && pr < .975) {
        var dF = colDist(r, g, b, fr, fg, fb), dB = colDist(r, g, b, br, bg, bb);
        var exg = (2 * g - r - b) - (2 * fg - fr - fb);
        if (dB < dF || exg > 28) {
          var colorStr = dB < dF ? Math.min(1, (dF - dB + (exg > 28 ? 20 : 0)) / 55) : Math.min(1, exg / 70);
          var edgeStr = Math.max(0, Math.min(1, (.975 - pr) / .42));
          var drop = colorStr * Math.max(edgeStr, colorStr > .65 ? .55 : 0);
          if (exg > 36) drop = Math.max(drop, Math.min(1, (exg - 18) / 50) * Math.min(1, (.99 - pr) / .35));
          a = a * (1 - drop);
        }
      }
      if (a <= .015) { aa[j] = 0; continue; }
      if (a < .995 && bw > .05) {
        var ia = 1 - a, inv = 1 / Math.max(a, .1);
        r = (r - br * ia) * inv; g = (g - bg * ia) * inv; b = (b - bb * ia) * inv;
      }
      if (fw > .05 && a < .98) {
        var pull = Math.pow(1 - a, .4);
        if (pr < .9) pull = Math.max(pull, (.9 - pr) / .7 * .35);
        r += (fr - r) * pull; g += (fg - g) * pull; b += (fb - b) * pull;
      }
      o[i] = r < 0 ? 0 : r > 255 ? 255 : r;
      o[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      o[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      aa[j] = a;
    }
    /* Soften the new edge by 1 px so dropped halo pixels do not leave a hard fringe. */
    aa = blurF(aa, W, H, 1);
    for (j = 0; j < n; j++) {
      i = j * 4;
      if (aa[j] <= .01) { o[i] = o[i + 1] = o[i + 2] = o[i + 3] = 0; }
      else o[i + 3] = Math.max(0, Math.min(255, Math.round(aa[j] * 255)));
    }
    x.putImageData(out, 0, 0); return c;
  }
  function loaded(kind) { return kind === "person" ? !!(segP.person && segP.tap) : !!segP[kind]; }
  window.StudioSeg = { person: person, tap: tap, alphaCanvas: alphaCanvas, bounds: bounds, cutout: cutout, loaded: loaded, blur: blur };
})();

/* GIF Maker encoder: turns RGBA frames into one GIF using the vendored gifenc (MIT, see vendor/LICENSE-gifenc.txt).
   Runs inside gif/worker.js; the page falls back to calling it on the main thread if workers are unavailable. */
import { GIFEncoder, quantize } from "./vendor/gifenc.esm.js?v=20261206-gif";

var TOL = 4; /* a pixel within this distance of what is already on screen is left out of the next frame */

function samplePalette(frames, n, maxColors) {
  var per = frames[0].data.length / 4, step = Math.max(1, Math.floor(n * per / 300000));
  var out = new Uint32Array(Math.ceil(per / step) * n + 1), k = 0;
  for (var f = 0; f < n; f++) {
    var src = new Uint32Array(frames[f].data.buffer);
    for (var i = f % step; i < per; i += step) out[k++] = src[i];
  }
  return quantize(new Uint8Array(out.buffer, 0, k * 4).slice(), maxColors, { format: "rgb565" });
}

export async function encodeGif(frames, o, onProgress, tick) {
  var w = o.width, h = o.height, n = frames.length, px = w * h;
  var pal = samplePalette(frames, n, Math.min(255, Math.max(2, o.colors)));
  var tIdx = pal.length, full = pal.concat([[0, 0, 0]]); /* the extra entry is the "unchanged" transparent index */
  var cache = new Int16Array(65536).fill(-1), out = new Uint8Array(px), shown = new Uint8Array(px * 3);
  var work = o.dither ? new Float32Array(px * 3) : null;
  var gif = GIFEncoder();

  function nearest(r, g, b) {
    var key = (r >> 3 << 11) | (g >> 2 << 5) | (b >> 3), v = cache[key];
    if (v >= 0) return v;
    var best = 0, bd = 1e9;
    for (var i = 0; i < pal.length; i++) {
      var p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b, d = dr * dr + dg * dg + db * db;
      if (d < bd) { bd = d; best = i; if (!d) break; }
    }
    cache[key] = best; return best;
  }
  function clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }

  for (var f = 0; f < n; f++) {
    var d = frames[f].data;
    if (work) { /* Floyd–Steinberg dithering */
      for (var i = 0, j = 0; i < px; i++, j += 4) { work[i * 3] = d[j]; work[i * 3 + 1] = d[j + 1]; work[i * 3 + 2] = d[j + 2]; }
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var q = y * w + x, q3 = q * 3, r = clamp(work[q3]), g = clamp(work[q3 + 1]), b = clamp(work[q3 + 2]);
        var pi = nearest(r | 0, g | 0, b | 0), pc = pal[pi], er = r - pc[0], eg = g - pc[1], eb = b - pc[2];
        out[q] = pi;
        if (x + 1 < w) { work[q3 + 3] += er * 7 / 16; work[q3 + 4] += eg * 7 / 16; work[q3 + 5] += eb * 7 / 16; }
        if (y + 1 < h) {
          var dn = q3 + w * 3;
          if (x > 0) { work[dn - 3] += er * 3 / 16; work[dn - 2] += eg * 3 / 16; work[dn - 1] += eb * 3 / 16; }
          work[dn] += er * 5 / 16; work[dn + 1] += eg * 5 / 16; work[dn + 2] += eb * 5 / 16;
          if (x + 1 < w) { work[dn + 3] += er / 16; work[dn + 4] += eg / 16; work[dn + 5] += eb / 16; }
        }
      }
    } else {
      for (var i2 = 0, j2 = 0; i2 < px; i2++, j2 += 4) out[i2] = nearest(d[j2], d[j2 + 1], d[j2 + 2]);
    }
    if (f === 0) {
      for (var a = 0, c = 0; a < px; a++, c += 4) { shown[a * 3] = d[c]; shown[a * 3 + 1] = d[c + 1]; shown[a * 3 + 2] = d[c + 2]; }
      gif.writeFrame(out, w, h, { palette: full, delay: frames[f].delay, repeat: o.repeat, dispose: 1 });
    } else {
      for (var s = 0, t = 0; s < px; s++, t += 4) {
        var s3 = s * 3;
        if (Math.abs(d[t] - shown[s3]) <= TOL && Math.abs(d[t + 1] - shown[s3 + 1]) <= TOL && Math.abs(d[t + 2] - shown[s3 + 2]) <= TOL) out[s] = tIdx;
        else { shown[s3] = d[t]; shown[s3 + 1] = d[t + 1]; shown[s3 + 2] = d[t + 2]; }
      }
      gif.writeFrame(out, w, h, { delay: frames[f].delay, transparent: true, transparentIndex: tIdx, dispose: 1 });
    }
    frames[f].data = null;
    if (onProgress) onProgress(f + 1, n);
    if (tick) await tick();
  }
  gif.finish();
  return gif.bytes();
}

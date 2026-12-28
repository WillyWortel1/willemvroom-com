/* Video Frame: 100% client-side trim, aspect ratio, browser/device framing and local MP4/WebM/GIF export.
   Everything runs in the browser; nothing is uploaded and nothing leaves the device.
   GIF export reuses the self-hosted gifenc worker at /gif/worker.js (MIT). */
(function () {
  "use strict";

  var S = window.Studio;
  var $ = S.$;
  var GIF_VER = "20261206-gif";
  var MIN_TRIM = 0.2;
  var MAX_GIF_SEC = 12;
  var MAX_GIF_FRAMES = 160;
  var LIMIT_GIF_MOBILE = 5 * 1048576;
  var LIMIT_GIF_WEB = 15 * 1048576;

  var RATIOS = {
    "16:9": { w720: 1280, h720: 720, w1080: 1920, h1080: 1080, rw: 16, rh: 9 },
    "1:1":  { w720: 900,  h720: 900, w1080: 1080, h1080: 1080, rw: 1,  rh: 1 },
    "4:5":  { w720: 720,  h720: 900, w1080: 1080, h1080: 1350, rw: 4,  rh: 5 },
    "9:16": { w720: 720,  h720: 1280, w1080: 1080, h1080: 1920, rw: 9, rh: 16 }
  };

  var GRADIENTS = {
    sunset:   ["#ff7a59", "#ff3d77", "#7b2ff7"],
    ocean:    ["#00c6ff", "#0072ff", "#1e2a78"],
    mint:     ["#d4fc79", "#96e6a1", "#2bb3a3"],
    midnight: ["#334155", "#1e293b", "#090d16"],
    ember:    ["#f97316", "#d62828", "#581c87"],
    paper:    ["#fdfbf7", "#f1ede4", "#e4dfd3"]
  };

  var el = {
    fileIn: $("vf-file"),
    exampleBtn: $("vf-example"),
    previewBox: $("st-preview"),
    canvas: $("vf-canvas"),
    video: $("vf-video"),
    playBtn: $("vf-play"),
    icoPlay: $("vf-ico-play"),
    icoPause: $("vf-ico-pause"),
    muteBtn: $("vf-mute"),
    icoMuted: $("vf-ico-muted"),
    icoSound: $("vf-ico-sound"),
    timecode: $("vf-timecode"),
    trimBadge: $("vf-trim-badge"),
    resetTrim: $("vf-reset-trim"),
    track: $("vf-track"),
    filmstrip: $("vf-filmstrip"),
    dimL: $("vf-dim-l"),
    dimR: $("vf-dim-r"),
    sel: $("vf-sel"),
    playhead: $("vf-playhead"),
    hStart: $("vf-h-start"),
    hEnd: $("vf-h-end"),
    startIn: $("vf-start-in"),
    endIn: $("vf-end-in"),
    exportBtn: $("vf-export"),
    cancelBtn: $("vf-cancel"),
    dlBtn: $("vf-download"),
    shBtn: $("vf-share"),
    progWrap: $("vf-prog-wrap"),
    progLabel: $("vf-prog-label"),
    progPct: $("vf-prog-pct"),
    progFill: $("vf-prog-fill"),
    progNative: $("vf-prog"),
    sSize: $("vf-s-size"),
    sSizeL: $("vf-s-size-l"),
    sDim: $("vf-s-dim"),
    sDur: $("vf-s-dur"),
    sFmt: $("vf-s-fmt"),
    warn: $("vf-warn"),
    chromeWrap: $("vf-chrome-wrap"),
    titleField: $("vf-title-f"),
    titleIn: $("vf-title"),
    colorsRow: $("vf-colors-row"),
    c1Field: $("vf-c1-f"),
    c2Field: $("vf-c2-f"),
    c1: $("vf-c1"),
    c2: $("vf-c2"),
    chipCustom: $("vf-chip-custom"),
    chipSolid: $("vf-chip-solid"),
    pad: $("vf-pad"),
    radius: $("vf-radius"),
    shadow: $("vf-shadow"),
    fmtHint: $("vf-fmt-h"),
    vidOpts: $("vf-vid-opts"),
    gifOpts: $("vf-gif-opts"),
    audioRow: $("vf-audio-row"),
    audioChk: $("vf-audio"),
    gfps: $("vf-gfps")
  };

  var ctx = el.canvas.getContext("2d");
  var demoCanvas = document.createElement("canvas");
  demoCanvas.width = 960;
  demoCanvas.height = 540;
  var demoCtx = demoCanvas.getContext("2d");

  var state = {
    source: "demo",
    file: null,
    videoUrl: "",
    srcW: 960,
    srcH: 540,
    duration: 6.0,
    trimStart: 0,
    trimEnd: 6.0,
    currentTime: 0,
    playing: true,
    muted: true,
    exporting: false,
    exportGen: 0,
    filmGen: 0,
    lastBlob: null,
    lastName: "",
    lastFrameMs: 0,
    rafId: 0,
    activeWorker: null,
    activeRecorder: null
  };

  /* Audio routing (created lazily on first unmute or audio export for a real video) */
  var audioCtx = null;
  var audioSource = null;
  var previewGain = null;
  var recordDest = null;

  /* Codec detection for native MediaRecorder export */
  function detectCodecs() {
    var hasRec = typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";
    function firstSupported(list) {
      if (!hasRec || typeof MediaRecorder.isTypeSupported !== "function") return "";
      for (var i = 0; i < list.length; i++) {
        try {
          if (MediaRecorder.isTypeSupported(list[i])) return list[i];
        } catch (e) { /* ignore */ }
      }
      return "";
    }
    /* Only explicit H.264 (avc1) types count as MP4. A bare "video/mp4" lets the
       browser pick the codec, and Chrome then records VP9 (+ Opus), which many
       players and X/iOS do not accept inside .mp4. Never fall back to it. */
    var mp4Video = firstSupported([
      "video/mp4;codecs=avc1.42E01E",
      "video/mp4;codecs=avc1.4D401E",
      "video/mp4;codecs=avc1.4d002a",
      "video/mp4;codecs=avc1.640028",
      "video/mp4;codecs=avc1"
    ]);
    /* Prefer H.264 + AAC; Chrome on some platforms cannot encode AAC and records
       H.264 + Opus in MP4 instead, which is still real H.264 video. */
    var mp4AudioAac = firstSupported([
      "video/mp4;codecs=avc1.640028,mp4a.40.2",
      "video/mp4;codecs=avc1.4d002a,mp4a.40.2",
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4;codecs=avc1,mp4a.40.2"
    ]);
    var mp4AudioOpus = firstSupported([
      "video/mp4;codecs=avc1.640028,opus",
      "video/mp4;codecs=avc1.4d002a,opus",
      "video/mp4;codecs=avc1.42E01E,opus",
      "video/mp4;codecs=avc1,opus"
    ]);
    return {
      mp4Video: mp4Video,
      mp4Audio: mp4AudioAac || mp4AudioOpus,
      mp4AudioIsOpus: !mp4AudioAac && !!mp4AudioOpus,
      webmVideo: firstSupported([
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
      ]),
      webmAudio: firstSupported([
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm"
      ])
    };
  }

  var codecs = detectCodecs();

  function val(name) {
    var r = document.querySelector('input[name="' + name + '"]:checked');
    return r ? r.value : "";
  }

  function setRadio(name, value) {
    var r = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
    if (r && !r.disabled) r.checked = true;
  }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var mins = Math.floor(sec / 60);
    var rem = sec - mins * 60;
    var whole = Math.floor(rem);
    var tenths = Math.floor((rem - whole) * 10 + 1e-4);
    if (tenths >= 10) { tenths = 0; whole += 1; }
    if (whole >= 60) { whole = 0; mins += 1; }
    return (mins < 10 ? "0" : "") + mins + ":" + (whole < 10 ? "0" : "") + whole + "." + tenths;
  }

  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    if (c.roundRect) {
      c.roundRect(x, y, w, h, r);
    } else {
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }
  }

  function getExportDims() {
    var r = RATIOS[val("ratio")] || RATIOS["16:9"];
    var fmt = val("fmt");
    if (fmt === "gif") {
      var gw = parseInt(val("gw"), 10) || 640;
      var gh = Math.max(16, Math.round((gw * r.rh) / r.rw / 2) * 2);
      return [gw, gh];
    }
    var hd = val("qual") === "1080";
    return hd ? [r.w1080, r.h1080] : [r.w720, r.h720];
  }

  function getPreviewDims() {
    var r = RATIOS[val("ratio")] || RATIOS["16:9"];
    return [r.w720, r.h720];
  }

  /* ---------- Built-in animated screen-recording demo (6.0s seamless loop) ---------- */
  function drawDemoScene(c, t) {
    var W = 960, H = 540;
    var loopT = ((t % 6.0) + 6.0) % 6.0;

    /* App canvas background */
    var bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#101218");
    bg.addColorStop(1, "#171a24");
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    /* Subtle top toolbar inside the recorded app */
    c.fillStyle = "#1b1f2b";
    c.fillRect(0, 0, W, 52);
    c.fillStyle = "rgba(255,255,255,0.08)";
    c.fillRect(0, 51, W, 1);

    /* Sidebar */
    c.fillStyle = "#141720";
    c.fillRect(0, 52, 200, H - 52);
    c.fillStyle = "rgba(255,255,255,0.07)";
    c.fillRect(199, 52, 1, H - 52);

    /* Brand mark in app topbar */
    c.fillStyle = "#d62828";
    rr(c, 20, 14, 24, 24, 7);
    c.fill();
    c.fillStyle = "#ffffff";
    c.font = '700 13px -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", sans-serif';
    c.textBaseline = "middle";
    c.textAlign = "left";
    c.fillText("Studio Clip", 54, 26);

    /* Active pill in toolbar */
    c.fillStyle = "rgba(255,255,255,0.07)";
    rr(c, 224, 12, 236, 28, 8);
    c.fill();
    c.fillStyle = "#94a3b8";
    c.font = '500 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    c.fillText("demo-recording.mp4 · 60 fps", 238, 26);

    /* Ship / Export button in app topbar (clicked at t = 3.2s) */
    var btnX = 816, btnY = 11, btnW = 122, btnH = 30;
    var clickPhase = loopT >= 3.15 && loopT <= 3.5 ? 1 - Math.abs(loopT - 3.32) / 0.18 : 0;
    var scaleBtn = 1 - 0.04 * Math.max(0, clickPhase);
    c.save();
    c.translate(btnX + btnW / 2, btnY + btnH / 2);
    c.scale(scaleBtn, scaleBtn);
    c.fillStyle = loopT >= 3.35 && loopT < 5.4 ? "#16a34a" : "#d62828";
    rr(c, -btnW / 2, -btnH / 2, btnW, btnH, 8);
    c.fill();
    c.fillStyle = "#ffffff";
    c.font = '600 12px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
    c.textAlign = "center";
    c.fillText(loopT >= 3.35 && loopT < 5.4 ? "Ready to post" : "Export clip", 0, 1);
    c.restore();

    /* Sidebar items */
    var navItems = ["Timeline", "Aspect 16:9", "Browser Frame", "Gradients", "Local Export"];
    var activeNav = Math.floor((loopT / 6.0) * navItems.length) % navItems.length;
    for (var i = 0; i < navItems.length; i++) {
      var ny = 74 + i * 44;
      if (i === activeNav) {
        c.fillStyle = "rgba(214,40,40,0.18)";
        rr(c, 14, ny, 172, 34, 8);
        c.fill();
        c.fillStyle = "#ff6b6b";
        c.fillRect(14, ny + 7, 3, 20);
      }
      c.fillStyle = i === activeNav ? "#ffffff" : "#94a3b8";
      c.font = (i === activeNav ? "600 " : "500 ") + '13px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
      c.textAlign = "left";
      c.fillText(navItems[i], 30, ny + 17);
    }

    /* Main workspace: Left code card + Right live metrics card */
    c.fillStyle = "#1a1e2a";
    rr(c, 224, 74, 384, 270, 14);
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.08)";
    c.lineWidth = 1;
    c.stroke();

    c.fillStyle = "#94a3b8";
    c.font = '600 11px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
    c.fillText("FRAME PIPELINE", 244, 98);

    var codeLines = [
      { txt: "const clip = loadLocal('screen.mp4');", col: "#e2e8f0" },
      { txt: "clip.trim({ start: 0.4, end: 5.6 });", col: "#7dd3fc" },
      { txt: "clip.ratio('16:9').frame('browser');", col: "#c4b5fd" },
      { txt: "clip.background('sunset', { pad: 10 });", col: "#fda4af" },
      { txt: "clip.corners(16).shadow(0.55);", col: "#fde68a" },
      { txt: "await clip.export('mp4'); // 100% local", col: "#86efac" }
    ];
    var totalChars = 0;
    for (var l = 0; l < codeLines.length; l++) totalChars += codeLines[l].txt.length;
    var revealProgress = Math.min(1, loopT / 2.9);
    var charsShown = Math.floor(totalChars * revealProgress);

    c.font = '500 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    var acc = 0;
    for (var li = 0; li < codeLines.length; li++) {
      var line = codeLines[li].txt;
      var ly = 132 + li * 31;
      c.fillStyle = "#475569";
      c.fillText(String(li + 1), 244, ly);
      var take = Math.max(0, Math.min(line.length, charsShown - acc));
      if (take > 0) {
        var sub = line.slice(0, take);
        c.fillStyle = codeLines[li].col;
        c.fillText(sub, 268, ly);
        if (take < line.length && Math.floor(loopT * 4) % 2 === 0) {
          var tw = c.measureText(sub).width;
          c.fillStyle = "#ff5f57";
          c.fillRect(270 + tw, ly - 8, 8, 16);
        }
      }
      acc += line.length;
    }

    /* Right card: Live animated throughput / waveform chart */
    c.fillStyle = "#1a1e2a";
    rr(c, 628, 74, 310, 270, 14);
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.08)";
    c.stroke();

    c.fillStyle = "#94a3b8";
    c.font = '600 11px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
    c.fillText("LOCAL ENCODE SPEED", 648, 98);

    c.fillStyle = "#ffffff";
    c.font = '700 28px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
    var fpsRead = (58.2 + Math.sin(loopT * 3.1) * 1.6).toFixed(1);
    c.fillText(fpsRead + " fps", 648, 134);

    c.fillStyle = "#4ade80";
    c.font = '600 12px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
    c.fillText("0 KB uploaded · Browser only", 648, 160);

    /* Animated bars */
    var barCount = 14;
    for (var b = 0; b < barCount; b++) {
      var phase = loopT * 2.6 + b * 0.48;
      var bh = 28 + Math.round((Math.sin(phase) * 0.5 + 0.5) * 96);
      var bx = 648 + b * 19.5;
      var by = 316 - bh;
      var gBar = c.createLinearGradient(0, by, 0, 316);
      gBar.addColorStop(0, "#ff5f6d");
      gBar.addColorStop(1, "#7b2ff7");
      c.fillStyle = gBar;
      rr(c, bx, by, 12, bh, 5);
      c.fill();
    }

    /* Bottom timeline strip inside recorded demo */
    c.fillStyle = "#1a1e2a";
    rr(c, 224, 364, 714, 150, 14);
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.08)";
    c.stroke();

    c.fillStyle = "#94a3b8";
    c.font = '600 11px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
    c.fillText("WAVEFORM & KEYFRAMES", 244, 388);

    /* Smooth animated sine waveform */
    c.beginPath();
    for (var wx = 0; wx <= 670; wx += 6) {
      var norm = wx / 670;
      var amp = Math.sin(norm * Math.PI) * 32;
      var wy = 452 + Math.sin(norm * 18 - loopT * 4.2) * amp * 0.65 + Math.cos(norm * 9 + loopT * 2.4) * amp * 0.35;
      if (wx === 0) c.moveTo(244 + wx, wy);
      else c.lineTo(244 + wx, wy);
    }
    c.strokeStyle = "#38bdf8";
    c.lineWidth = 3;
    c.stroke();

    /* Moving progress needle inside demo */
    var needleX = 244 + (loopT / 6.0) * 670;
    c.fillStyle = "#d62828";
    c.fillRect(needleX - 1.5, 408, 3, 86);
    c.beginPath();
    c.arc(needleX, 408, 6, 0, Math.PI * 2);
    c.fill();

    /* Toast notification after clicking Export at t = 3.35s */
    if (loopT >= 3.35 && loopT <= 5.6) {
      var toastIn = Math.min(1, (loopT - 3.35) / 0.25);
      var toastOut = loopT > 5.2 ? Math.max(0, 1 - (loopT - 5.2) / 0.4) : 1;
      var alpha = toastIn * toastOut;
      var ty = 466 - (1 - toastIn) * 18;
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = "#0f172a";
      rr(c, 558, ty, 360, 42, 10);
      c.fill();
      c.strokeStyle = "#22c55e";
      c.lineWidth = 1.5;
      c.stroke();
      c.fillStyle = "#4ade80";
      c.beginPath();
      c.arc(578, ty + 21, 5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#f8fafc";
      c.font = '600 12px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
      c.textAlign = "left";
      c.fillText("Exported X-ready MP4 · 1280 × 720 · Local", 594, ty + 21);
      c.restore();
    }

    /* Animated mouse cursor moving toward the Export button */
    var cx, cy;
    if (loopT < 2.2) {
      var p1 = loopT / 2.2;
      var e1 = p1 < 0.5 ? 2 * p1 * p1 : 1 - Math.pow(-2 * p1 + 2, 2) / 2;
      cx = 340 + e1 * 340;
      cy = 240 - Math.sin(e1 * Math.PI) * 55;
    } else if (loopT < 3.2) {
      var p2 = (loopT - 2.2) / 1.0;
      var e2 = 1 - Math.pow(1 - p2, 3);
      cx = 680 + e2 * (877 - 680);
      cy = 240 + e2 * (26 - 240);
    } else if (loopT < 4.5) {
      cx = 877;
      cy = 26;
    } else {
      var p3 = (loopT - 4.5) / 1.5;
      var e3 = p3 < 0.5 ? 2 * p3 * p3 : 1 - Math.pow(-2 * p3 + 2, 2) / 2;
      cx = 877 + e3 * (340 - 877);
      cy = 26 + e3 * (240 - 26);
    }

    /* Click ripple at t = 3.3s */
    if (loopT >= 3.2 && loopT <= 3.85) {
      var rp = (loopT - 3.2) / 0.65;
      c.save();
      c.strokeStyle = "rgba(255,255,255," + (0.75 * (1 - rp)).toFixed(3) + ")";
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(877, 26, 8 + rp * 30, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    /* Crisp pointer arrow */
    c.save();
    c.translate(cx, cy);
    c.shadowColor = "rgba(0,0,0,0.45)";
    c.shadowBlur = 8;
    c.shadowOffsetY = 3;
    c.fillStyle = "#ffffff";
    c.strokeStyle = "#0f172a";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 20);
    c.lineTo(5.5, 15.5);
    c.lineTo(9.5, 23);
    c.lineTo(13, 21);
    c.lineTo(9, 13.5);
    c.lineTo(15, 13.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  /* ---------- Frame & background compositor ---------- */
  function paintBackground(c, W, H) {
    var bg = val("bg");
    if (bg === "solid") {
      c.fillStyle = el.c1.value;
      c.fillRect(0, 0, W, H);
      return;
    }
    var g = c.createLinearGradient(0, 0, W, H);
    if (bg === "custom") {
      g.addColorStop(0, el.c1.value);
      g.addColorStop(1, el.c2.value);
    } else {
      var stops = GRADIENTS[bg] || GRADIENTS.sunset;
      g.addColorStop(0, stops[0]);
      g.addColorStop(0.55, stops[1]);
      g.addColorStop(1, stops[2]);
    }
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }

  function drawShadowedRect(c, x, y, w, h, r, shadowPct, u, fillColor) {
    if (shadowPct > 0) {
      var s = shadowPct / 100;
      c.save();
      c.shadowColor = "rgba(0,0,0," + (0.16 + 0.28 * s).toFixed(3) + ")";
      c.shadowBlur = 54 * s * u;
      c.shadowOffsetY = 20 * s * u;
      c.fillStyle = fillColor || "#000000";
      rr(c, x, y, w, h, r);
      c.fill();
      c.restore();

      c.save();
      c.shadowColor = "rgba(0,0,0," + (0.12 + 0.16 * s).toFixed(3) + ")";
      c.shadowBlur = 14 * s * u;
      c.shadowOffsetY = 4 * s * u;
      c.fillStyle = fillColor || "#000000";
      rr(c, x, y, w, h, r);
      c.fill();
      c.restore();
    }
  }

  function drawMediaInRect(c, media, mw, mh, rx, ry, rw, rh, fitMode, backingColor) {
    c.fillStyle = backingColor || "#0b0b0c";
    c.fillRect(rx, ry, rw, rh);
    if (!media || !mw || !mh) return;
    var k = fitMode === "cover" ? Math.max(rw / mw, rh / mh) : Math.min(rw / mw, rh / mh);
    var dw = mw * k;
    var dh = mh * k;
    var dx = rx + (rw - dw) / 2;
    var dy = ry + (rh - dh) / 2;
    c.imageSmoothingQuality = "high";
    c.drawImage(media, dx, dy, dw, dh);
  }

  function truncateText(c, text, maxW) {
    if (!text) return "";
    if (c.measureText(text).width <= maxW) return text;
    var out = text;
    while (out.length > 1 && c.measureText(out + "…").width > maxW) {
      out = out.slice(0, -1);
    }
    return out + "…";
  }

  function paintComposition(c, W, H, media, mw, mh) {
    paintBackground(c, W, H);

    var padPct = +el.pad.value;
    var radPx = +el.radius.value;
    var shadowPct = +el.shadow.value;
    var frameStyle = val("frame") || "browser";
    var isDark = val("chrome") !== "light";
    var fitMode = val("fit") || "contain";
    var u = Math.min(W, H) / 720;
    var m = Math.min(W, H) * (padPct / 100);
    var aw = Math.max(64, W - 2 * m);
    var ah = Math.max(64, H - 2 * m);
    var r = radPx * u;
    var aspect = mw > 0 && mh > 0 ? mw / mh : 16 / 9;

    if (frameStyle === "minimal") {
      var fw, fh;
      if (fitMode === "cover") {
        fw = aw;
        fh = ah;
      } else {
        var kMin = Math.min(aw / aspect, ah);
        fh = kMin;
        fw = fh * aspect;
      }
      var fx = (W - fw) / 2;
      var fy = (H - fh) / 2;
      drawShadowedRect(c, fx, fy, fw, fh, r, shadowPct, u, "#000000");

      c.save();
      rr(c, fx, fy, fw, fh, r);
      c.clip();
      drawMediaInRect(c, media, mw, mh, fx, fy, fw, fh, fitMode, "#0b0b0c");
      c.restore();

      c.save();
      rr(c, fx + 0.5, fy + 0.5, fw - 1, fh - 1, r);
      c.lineWidth = Math.max(1, 1.2 * u);
      c.strokeStyle = isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.12)";
      c.stroke();
      c.restore();
      return;
    }

    if (frameStyle === "browser") {
      var barH = Math.round(Math.max(24, 36 * u));
      var vw, vh;
      if (fitMode === "cover") {
        vw = aw;
        vh = Math.max(40, ah - barH);
      } else {
        var maxVh = Math.max(40, ah - barH);
        var kBr = Math.min(aw / aspect, maxVh);
        vh = kBr;
        vw = vh * aspect;
      }
      var bw = vw;
      var bh = vh + barH;
      var bx = (W - bw) / 2;
      var by = (H - bh) / 2;
      var br = Math.min(r, Math.min(bw, bh) / 6);

      drawShadowedRect(c, bx, by, bw, bh, br, shadowPct, u, isDark ? "#1c1c1e" : "#f2f2f5");

      c.save();
      rr(c, bx, by, bw, bh, br);
      c.clip();

      /* Top window chrome bar */
      c.fillStyle = isDark ? "#1c1c1e" : "#f2f2f5";
      c.fillRect(bx, by, bw, barH);

      /* Traffic-light window dots */
      var dotR = Math.max(3.5, 5.2 * u);
      var dotGap = dotR * 3.1;
      var dotX0 = bx + Math.max(14, 18 * u);
      var dotY = by + barH / 2;
      var dotColors = ["#ff5f57", "#febc2e", "#28c840"];
      for (var d = 0; d < 3; d++) {
        c.fillStyle = dotColors[d];
        c.beginPath();
        c.arc(dotX0 + d * dotGap, dotY, dotR, 0, Math.PI * 2);
        c.fill();
      }

      /* Optional URL / title bar pill */
      var label = (el.titleIn.value || "").trim();
      if (label && bw > 220 * u) {
        var pillW = Math.min(bw * 0.46, 300 * u);
        var pillH = Math.round(barH * 0.62);
        var pillX = bx + (bw - pillW) / 2;
        var pillY = by + (barH - pillH) / 2;
        if (pillX > dotX0 + dotGap * 2.8) {
          c.fillStyle = isDark ? "#2c2c2e" : "#ffffff";
          rr(c, pillX, pillY, pillW, pillH, pillH / 2);
          c.fill();
          if (!isDark) {
            c.strokeStyle = "rgba(0,0,0,0.08)";
            c.lineWidth = Math.max(1, u);
            c.stroke();
          }
          c.fillStyle = isDark ? "#d1d5db" : "#4b5563";
          c.font = '500 ' + Math.max(10, Math.round(12 * u)) + 'px -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", sans-serif';
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(truncateText(c, label, pillW - 18 * u), bx + bw / 2, dotY + 0.5);
        }
      }

      /* Divider under title bar */
      c.fillStyle = isDark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.09)";
      c.fillRect(bx, by + barH - Math.max(1, u), bw, Math.max(1, u));

      /* Video viewport */
      drawMediaInRect(c, media, mw, mh, bx, by + barH, bw, vh, fitMode, isDark ? "#0d0d0f" : "#ffffff");
      c.restore();

      /* Crisp outer window hairline */
      c.save();
      rr(c, bx + 0.5, by + 0.5, bw - 1, bh - 1, br);
      c.lineWidth = Math.max(1, 1.2 * u);
      c.strokeStyle = isDark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.10)";
      c.stroke();
      c.restore();
      return;
    }

    if (frameStyle === "laptop") {
      var bodyCol = isDark ? "#18181c" : "#e5e7eb";
      var hiCol = isDark ? "#32323a" : "#ffffff";
      var baseCol = isDark ? "#2a2a32" : "#cfd3da";
      var notchCol = isDark ? "#141418" : "#aeb4bf";

      var lidAspect = fitMode === "cover" ? 16 / 10 : S.clamp(aspect, 1.1, 2.2);
      var bzRatio = 0.032;
      var baseHRatio = 0.044;
      var overRatio = 0.065;

      /* Fit total laptop width = scrW*(1 + 2*bzRatio + 2*overRatio), height = scrH + topB + botB + baseH */
      var wFactor = 1 + 2 * bzRatio + 2 * overRatio;
      var hFactor = (1 / lidAspect) + 2.8 * bzRatio + baseHRatio * (1 + 2 * bzRatio);
      var scrW = Math.min(aw / wFactor, ah / hFactor);
      var scrH = scrW / lidAspect;
      var bz = Math.max(6, scrW * bzRatio);
      var topB = bz * 1.5;
      var botB = bz * 1.3;
      var lidW = scrW + 2 * bz;
      var lidH = scrH + topB + botB;
      var baseH = Math.max(8, lidW * baseHRatio);
      var over = lidW * overRatio;
      var totalW = lidW + 2 * over;
      var totalH = lidH + baseH;

      var x0 = (W - lidW) / 2;
      var y0 = (H - totalH) / 2;
      var lidR = Math.max(Math.min(r * 0.85, bz * 1.8), lidW * 0.022);

      /* Shadow behind lid and base */
      if (shadowPct > 0) {
        var sl = shadowPct / 100;
        c.save();
        c.shadowColor = "rgba(0,0,0," + (0.18 + 0.30 * sl).toFixed(3) + ")";
        c.shadowBlur = 52 * sl * u;
        c.shadowOffsetY = 22 * sl * u;
        c.fillStyle = bodyCol;
        rr(c, x0, y0, lidW, lidH, lidR);
        c.fill();
        rr(c, x0 - over, y0 + lidH - baseH * 0.12, totalW, baseH, baseH * 0.45);
        c.fill();
        c.restore();
      }

      /* Lid body */
      c.fillStyle = bodyCol;
      rr(c, x0, y0, lidW, lidH, lidR);
      c.fill();
      c.lineWidth = Math.max(1, 1.4 * u);
      c.strokeStyle = hiCol;
      c.stroke();

      /* Camera dot */
      c.fillStyle = isDark ? "#383842" : "#9ca3af";
      c.beginPath();
      c.arc(x0 + lidW / 2, y0 + topB / 2, Math.max(2, topB * 0.18), 0, Math.PI * 2);
      c.fill();

      /* Screen */
      var sx = x0 + bz;
      var sy = y0 + topB;
      var sr = Math.min(r * 0.5, bz * 0.55);
      c.save();
      rr(c, sx, sy, scrW, scrH, sr);
      c.clip();
      drawMediaInRect(c, media, mw, mh, sx, sy, scrW, scrH, fitMode, "#09090b");
      c.restore();

      /* Base lip */
      var baseX = x0 - over;
      var baseY = y0 + lidH - baseH * 0.12;
      var lgb = c.createLinearGradient(0, baseY, 0, baseY + baseH);
      lgb.addColorStop(0, hiCol);
      lgb.addColorStop(1, baseCol);
      c.fillStyle = lgb;
      rr(c, baseX, baseY, totalW, baseH, baseH * 0.48);
      c.fill();

      /* Subtle thumb notch */
      c.fillStyle = notchCol;
      rr(c, baseX + totalW / 2 - totalW * 0.07, baseY, totalW * 0.14, baseH * 0.34, baseH * 0.25);
      c.fill();
      return;
    }

    if (frameStyle === "phone") {
      var pBody = isDark ? "#16161a" : "#ebebef";
      var pHi = isDark ? "#36363f" : "#ffffff";
      var pBtn = isDark ? "#2a2a32" : "#c7c8d0";
      var land = aspect > 1.15;
      var phoneAspect = fitMode === "cover"
        ? (land ? 19.5 / 9 : 9 / 19.5)
        : (land ? S.clamp(aspect, 1.35, 2.2) : S.clamp(aspect, 9 / 19.5, 0.8));

      var pBzFrac = 0.045;
      var pwF = land ? (1 + 2 * pBzFrac / phoneAspect) : (1 + 2 * pBzFrac);
      var phF = land ? (1 / phoneAspect + 2 * pBzFrac / phoneAspect) : (1 / phoneAspect + 2 * pBzFrac);
      var pScrW = Math.min(aw / pwF, ah / phF);
      var pScrH = pScrW / phoneAspect;
      var shortSide = Math.min(pScrW, pScrH);
      var pBz = Math.max(6, shortSide * pBzFrac);
      var pW = pScrW + 2 * pBz;
      var pH = pScrH + 2 * pBz;
      var px0 = (W - pW) / 2;
      var py0 = (H - pH) / 2;
      var pR = Math.max(Math.min(r * 1.1, shortSide * 0.18), shortSide * 0.12);

      drawShadowedRect(c, px0, py0, pW, pH, pR, shadowPct, u, pBody);

      /* Side hardware buttons */
      c.fillStyle = pBtn;
      var bt = Math.max(2, shortSide * 0.015);
      if (!land) {
        rr(c, px0 + pW - bt * 0.25, py0 + pH * 0.22, bt, pH * 0.10, bt / 2);
        c.fill();
        rr(c, px0 - bt * 0.75, py0 + pH * 0.18, bt, pH * 0.07, bt / 2);
        c.fill();
      } else {
        rr(c, px0 + pW * 0.20, py0 - bt * 0.75, pW * 0.10, bt, bt / 2);
        c.fill();
      }

      /* Phone chassis */
      c.fillStyle = pBody;
      rr(c, px0, py0, pW, pH, pR);
      c.fill();
      c.lineWidth = Math.max(1, 1.5 * u);
      c.strokeStyle = pHi;
      c.stroke();

      /* Phone screen */
      var psx = px0 + pBz;
      var psy = py0 + pBz;
      var psr = Math.max(4, pR - pBz);
      c.save();
      rr(c, psx, psy, pScrW, pScrH, psr);
      c.clip();
      drawMediaInRect(c, media, mw, mh, psx, psy, pScrW, pScrH, fitMode, "#050507");
      c.restore();

      /* Subtle generic camera pill */
      c.fillStyle = "#060608";
      var pillLen = Math.max(16, shortSide * 0.16);
      var pillThick = Math.max(6, shortSide * 0.036);
      var inset = Math.max(6, shortSide * 0.025);
      if (!land) {
        rr(c, psx + (pScrW - pillLen) / 2, psy + inset, pillLen, pillThick, pillThick / 2);
      } else {
        rr(c, psx + inset, psy + (pScrH - pillLen) / 2, pillThick, pillLen, pillThick / 2);
      }
      c.fill();
    }
  }

  /* ---------- Live preview loop ---------- */
  function renderPreviewFrame() {
    var dims = getPreviewDims();
    if (el.canvas.width !== dims[0] || el.canvas.height !== dims[1]) {
      el.canvas.width = dims[0];
      el.canvas.height = dims[1];
    }
    if (state.source === "demo") {
      drawDemoScene(demoCtx, state.currentTime);
      paintComposition(ctx, dims[0], dims[1], demoCanvas, demoCanvas.width, demoCanvas.height);
    } else if (el.video.readyState >= 2) {
      paintComposition(ctx, dims[0], dims[1], el.video, state.srcW, state.srcH);
    } else {
      paintComposition(ctx, dims[0], dims[1], null, state.srcW, state.srcH);
    }
  }

  function tickLoop(now) {
    state.rafId = requestAnimationFrame(tickLoop);
    if (state.exporting) return;

    if (state.source === "demo") {
      if (state.playing) {
        var dt = state.lastFrameMs ? Math.min(0.1, (now - state.lastFrameMs) / 1000) : 0;
        state.currentTime += dt;
        if (state.currentTime >= state.trimEnd || state.currentTime < state.trimStart) {
          state.currentTime = state.trimStart;
        }
      }
      state.lastFrameMs = now;
    } else {
      if (state.playing) {
        if (el.video.paused && el.video.readyState >= 2) {
          el.video.play().catch(function () {});
        }
        var vt = el.video.currentTime;
        if (vt >= state.trimEnd - 0.02 || vt < state.trimStart - 0.05) {
          el.video.currentTime = state.trimStart;
          state.currentTime = state.trimStart;
        } else {
          state.currentTime = vt;
        }
      } else {
        if (!el.video.paused) el.video.pause();
      }
    }

    renderPreviewFrame();
    updatePlayheadUI();
  }

  /* ---------- Filmstrip generation ---------- */
  function drawDemoFilmstrip() {
    var fc = el.filmstrip;
    var fx = fc.getContext("2d");
    var cols = 8;
    var tw = fc.width / cols;
    var th = fc.height;
    var tmp = document.createElement("canvas");
    tmp.width = 240;
    tmp.height = 135;
    var tx = tmp.getContext("2d");
    var full = document.createElement("canvas");
    full.width = 960;
    full.height = 540;
    var fullX = full.getContext("2d");

    for (var i = 0; i < cols; i++) {
      var t = (i + 0.5) * (state.duration / cols);
      drawDemoScene(fullX, t);
      tx.drawImage(full, 0, 0, tmp.width, tmp.height);
      fx.drawImage(tmp, i * tw, 0, tw, th);
    }
  }

  function waitSeek(video, t) {
    return new Promise(function (resolve) {
      if (Math.abs(video.currentTime - t) < 0.005 && video.readyState >= 2) {
        resolve();
        return;
      }
      var done = false;
      function fin() {
        if (done) return;
        done = true;
        video.removeEventListener("seeked", fin);
        resolve();
      }
      video.addEventListener("seeked", fin);
      setTimeout(fin, 2500);
      video.currentTime = t;
    });
  }

  async function drawVideoFilmstrip(url, dur) {
    var my = ++state.filmGen;
    var fc = el.filmstrip;
    var fx = fc.getContext("2d");
    fx.fillStyle = "#18181b";
    fx.fillRect(0, 0, fc.width, fc.height);

    var probe = document.createElement("video");
    probe.muted = true;
    probe.playsInline = true;
    probe.preload = "auto";
    probe.src = url;

    await new Promise(function (resolve) {
      var done = false;
      function fin() { if (!done) { done = true; resolve(); } }
      probe.onloadeddata = fin;
      probe.onerror = fin;
      setTimeout(fin, 4000);
    });

    if (my !== state.filmGen || !probe.videoWidth) {
      probe.removeAttribute("src");
      probe.load();
      return;
    }

    var cols = 8;
    var tw = fc.width / cols;
    var th = fc.height;
    var vw = probe.videoWidth;
    var vh = probe.videoHeight;

    for (var i = 0; i < cols; i++) {
      if (my !== state.filmGen) break;
      var t = Math.min(Math.max(0, dur - 0.05), (i + 0.5) * (dur / cols));
      await waitSeek(probe, t);
      if (my !== state.filmGen) break;
      var k = Math.max(tw / vw, th / vh);
      var dw = vw * k;
      var dh = vh * k;
      fx.save();
      fx.beginPath();
      fx.rect(i * tw, 0, tw, th);
      fx.clip();
      fx.drawImage(probe, i * tw + (tw - dw) / 2, (th - dh) / 2, dw, dh);
      fx.restore();
    }

    probe.removeAttribute("src");
    probe.load();
  }

  /* ---------- Timeline & UI synchronization ---------- */
  function updatePlayheadUI() {
    var pct = state.duration > 0 ? S.clamp((state.currentTime / state.duration) * 100, 0, 100) : 0;
    el.playhead.style.left = pct.toFixed(3) + "%";
    el.timecode.textContent = fmtTime(state.currentTime) + " / " + fmtTime(state.duration);
  }

  function updateTrimUI() {
    var dur = state.duration || 1;
    var sp = S.clamp((state.trimStart / dur) * 100, 0, 100);
    var ep = S.clamp((state.trimEnd / dur) * 100, 0, 100);
    var clipLen = Math.max(0, state.trimEnd - state.trimStart);

    el.dimL.style.width = sp.toFixed(3) + "%";
    el.dimR.style.width = (100 - ep).toFixed(3) + "%";
    el.sel.style.left = sp.toFixed(3) + "%";
    el.sel.style.width = Math.max(0, ep - sp).toFixed(3) + "%";
    el.hStart.style.left = sp.toFixed(3) + "%";
    el.hEnd.style.left = ep.toFixed(3) + "%";

    el.hStart.setAttribute("aria-valuemax", dur.toFixed(1));
    el.hStart.setAttribute("aria-valuenow", state.trimStart.toFixed(1));
    el.hStart.setAttribute("aria-valuetext", state.trimStart.toFixed(1) + " seconds");
    el.hEnd.setAttribute("aria-valuemax", dur.toFixed(1));
    el.hEnd.setAttribute("aria-valuenow", state.trimEnd.toFixed(1));
    el.hEnd.setAttribute("aria-valuetext", state.trimEnd.toFixed(1) + " seconds");

    if (document.activeElement !== el.startIn) {
      el.startIn.max = dur.toFixed(1);
      el.startIn.value = state.trimStart.toFixed(1);
    }
    if (document.activeElement !== el.endIn) {
      el.endIn.max = dur.toFixed(1);
      el.endIn.value = state.trimEnd.toFixed(1);
    }

    el.trimBadge.textContent = "Clip: " + clipLen.toFixed(1) + " s";
    el.resetTrim.disabled = state.trimStart <= 0.01 && Math.abs(state.trimEnd - state.duration) <= 0.05;
    updatePlayheadUI();
    updateStats();
  }

  function seekTo(sec) {
    sec = S.clamp(sec, 0, state.duration);
    state.currentTime = sec;
    if (state.source === "video" && el.video.readyState >= 1) {
      try { el.video.currentTime = sec; } catch (e) { /* ignore */ }
    }
    renderPreviewFrame();
    updatePlayheadUI();
  }

  function setTrim(start, end, seekTarget) {
    var dur = state.duration;
    start = S.clamp(start, 0, Math.max(0, dur - MIN_TRIM));
    end = S.clamp(end, Math.min(dur, start + MIN_TRIM), dur);
    if (end - start < MIN_TRIM) {
      start = Math.max(0, end - MIN_TRIM);
    }
    state.trimStart = Math.round(start * 100) / 100;
    state.trimEnd = Math.round(end * 100) / 100;
    invalidateExport();
    if (typeof seekTarget === "number") {
      seekTo(S.clamp(seekTarget, state.trimStart, state.trimEnd));
    } else if (state.currentTime < state.trimStart || state.currentTime > state.trimEnd) {
      seekTo(state.trimStart);
    }
    updateTrimUI();
  }

  function setIconHidden(icon, hide) {
    icon.toggleAttribute("hidden", !!hide);
  }

  function updatePlayButton() {
    /* These icons are <svg> elements: unlike HTMLElement, SVGElement.hidden is
       not a reflected attribute, so assigning .hidden never adds/removes the
       hidden attribute and the CSS never changes. Toggle the attribute. */
    setIconHidden(el.icoPlay, state.playing);
    setIconHidden(el.icoPause, !state.playing);
    el.playBtn.setAttribute("aria-label", state.playing ? "Pause preview" : "Play preview");
  }

  function updateMuteButton() {
    if (state.source === "demo") {
      el.muteBtn.disabled = true;
      setIconHidden(el.icoMuted, false);
      setIconHidden(el.icoSound, true);
      el.muteBtn.setAttribute("aria-label", "Audio unavailable on demo clip");
      return;
    }
    el.muteBtn.disabled = false;
    setIconHidden(el.icoMuted, !state.muted);
    setIconHidden(el.icoSound, state.muted);
    el.muteBtn.setAttribute("aria-label", state.muted ? "Unmute preview audio" : "Mute preview audio");
  }

  function ensureAudioGraph() {
    if (audioCtx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      audioCtx = new AC();
      audioSource = audioCtx.createMediaElementSource(el.video);
      previewGain = audioCtx.createGain();
      previewGain.gain.value = state.muted ? 0 : 1;
      recordDest = audioCtx.createMediaStreamDestination();
      audioSource.connect(previewGain);
      previewGain.connect(audioCtx.destination);
      audioSource.connect(recordDest);
      return true;
    } catch (e) {
      audioCtx = null;
      return false;
    }
  }

  function setMuted(muted) {
    state.muted = !!muted;
    if (state.source === "video") {
      if (audioCtx && previewGain) {
        el.video.muted = false;
        previewGain.gain.value = state.muted ? 0 : 1;
        if (!state.muted && audioCtx.state === "suspended") {
          audioCtx.resume().catch(function () {});
        }
      } else {
        el.video.muted = state.muted;
      }
    }
    updateMuteButton();
  }

  function setPlaying(play) {
    state.playing = !!play;
    state.lastFrameMs = performance.now();
    if (state.source === "video") {
      if (state.playing) {
        if (state.currentTime >= state.trimEnd - 0.03 || state.currentTime < state.trimStart) {
          el.video.currentTime = state.trimStart;
          state.currentTime = state.trimStart;
        }
        el.video.play().catch(function () {});
      } else {
        el.video.pause();
      }
    }
    updatePlayButton();
  }

  function estimateBytes(fmt, dims, dur) {
    if (fmt === "gif") {
      var gifDur = Math.min(dur, MAX_GIF_SEC);
      var fps = +el.gfps.value || 12;
      var frames = Math.min(MAX_GIF_FRAMES, Math.max(2, Math.round(gifDur * fps)));
      return Math.round(dims[0] * dims[1] * frames * 0.055);
    }
    var bps = val("qual") === "1080" ? 8000000 : 5000000;
    return Math.round((bps / 8) * dur * 0.85);
  }

  function invalidateExport() {
    state.lastBlob = null;
    state.lastName = "";
    el.dlBtn.hidden = true;
    el.shBtn.hidden = true;
  }

  function updateControlsUI() {
    var frame = val("frame");
    el.chromeWrap.hidden = frame === "minimal";
    el.titleField.hidden = frame !== "browser";

    var bg = val("bg");
    el.colorsRow.hidden = bg !== "custom" && bg !== "solid";
    el.c2Field.hidden = bg !== "custom";
    el.chipCustom.style.background = "linear-gradient(135deg," + el.c1.value + "," + el.c2.value + ")";
    el.chipSolid.style.background = el.c1.value;

    $("vf-pad-o").textContent = el.pad.value + "%";
    $("vf-radius-o").textContent = el.radius.value + " px";
    $("vf-shadow-o").textContent = el.shadow.value + "%";
    $("vf-gfps-o").textContent = el.gfps.value + " fps";

    var fmt = val("fmt");
    el.vidOpts.hidden = fmt === "gif";
    el.gifOpts.hidden = fmt !== "gif";
    el.audioRow.hidden = state.source === "demo";

    var labelMap = { mp4: "Export MP4", webm: "Export WebM", gif: "Export GIF" };
    el.exportBtn.textContent = labelMap[fmt] || "Export";
    updateStats();
  }

  function updateStats() {
    var fmt = val("fmt");
    var dims = getExportDims();
    var clipLen = Math.max(0.1, state.trimEnd - state.trimStart);
    var effLen = fmt === "gif" ? Math.min(clipLen, MAX_GIF_SEC) : clipLen;

    el.sDim.textContent = dims[0] + " × " + dims[1];
    el.sDur.textContent = effLen.toFixed(1) + " s";
    el.sFmt.textContent = fmt === "gif" ? "GIF (loop)" : fmt.toUpperCase();

    if (state.lastBlob) {
      el.sSize.textContent = S.fmtBytes(state.lastBlob.size);
      el.sSizeL.textContent = "Exported size";
    } else {
      el.sSize.textContent = "~" + S.fmtBytes(estimateBytes(fmt, dims, effLen));
      el.sSizeL.textContent = "Estimated size";
    }

    /* Contextual hints / X GIF size warnings */
    var warnMsgs = [];
    var isBad = false;
    if (fmt === "gif" && clipLen > MAX_GIF_SEC) {
      warnMsgs.push("Trim is " + clipLen.toFixed(1) + " s. GIF export uses the first " + MAX_GIF_SEC + " s to keep the file compact.");
    }
    if (state.lastBlob && fmt === "gif") {
      if (state.lastBlob.size > LIMIT_GIF_WEB) {
        isBad = true;
        warnMsgs.push("This GIF is " + S.fmtBytes(state.lastBlob.size) + " (over X's 15 MB web limit). Try 480 px width, lower frame rate or a shorter trim.");
      } else if (state.lastBlob.size > LIMIT_GIF_MOBILE) {
        warnMsgs.push("This GIF is " + S.fmtBytes(state.lastBlob.size) + ". X accepts 15 MB on the web and 5 MB in the mobile app.");
      }
    }
    if (warnMsgs.length) {
      el.warn.hidden = false;
      el.warn.textContent = warnMsgs.join(" ");
      el.warn.className = "vf-warn" + (isBad ? " is-bad" : "");
    } else {
      el.warn.hidden = true;
      el.warn.textContent = "";
    }
  }

  function applyCodecSupport() {
    var mp4Radio = $("vf-fmt-mp4");
    var webmRadio = $("vf-fmt-webm");
    var gifRadio = $("vf-fmt-gif");

    if (!codecs.mp4Video) {
      mp4Radio.disabled = true;
    }
    if (!codecs.webmVideo) {
      webmRadio.disabled = true;
    }

    if (mp4Radio.checked && mp4Radio.disabled) {
      if (!webmRadio.disabled) webmRadio.checked = true;
      else gifRadio.checked = true;
    }

    if (!codecs.mp4Video && codecs.webmVideo) {
      el.fmtHint.textContent = "This browser records WebM and loopable GIF locally. For direct MP4 recording, open in Chrome, Edge or Safari.";
    } else if (!codecs.mp4Video && !codecs.webmVideo) {
      el.fmtHint.textContent = "This browser does not support canvas video recording; loopable GIF export is ready locally.";
    } else {
      el.fmtHint.textContent = "MP4 works directly on X, iOS and desktop. WebM is lightweight, and GIF exports a seamless loop.";
    }
  }

  /* ---------- Loading example & user video files ---------- */
  function loadDemo() {
    cancelExport(true);
    if (state.videoUrl) {
      URL.revokeObjectURL(state.videoUrl);
      state.videoUrl = "";
    }
    el.video.pause();
    el.video.removeAttribute("src");
    el.video.load();

    state.source = "demo";
    state.file = null;
    state.srcW = 960;
    state.srcH = 540;
    state.duration = 6.0;
    state.trimStart = 0;
    state.trimEnd = 6.0;
    state.currentTime = 0;
    state.playing = true;
    state.muted = true;
    state.filmGen++;
    invalidateExport();

    updatePlayButton();
    updateMuteButton();
    updateControlsUI();
    updateTrimUI();
    drawDemoFilmstrip();
    renderPreviewFrame();
    S.say("Demo clip loaded (6.0 seconds). Drop an MP4, WebM or MOV clip to use your own.");
  }

  function isVideoFile(f) {
    return f && (/^video\//.test(f.type) || /\.(mp4|webm|mov|m4v|ogv)$/i.test(f.name || ""));
  }

  function loadVideoFile(file) {
    if (!isVideoFile(file)) {
      S.say("That file is not a video clip. Try an MP4, WebM or MOV file.");
      return;
    }
    cancelExport(true);
    var url = URL.createObjectURL(file);
    var prevUrl = state.videoUrl;
    S.say("Loading " + (file.name || "video") + "…");

    el.video.onloadedmetadata = function () {
      var d = el.video.duration;
      if (!isFinite(d) || d <= 0 || !el.video.videoWidth || !el.video.videoHeight) {
        URL.revokeObjectURL(url);
        S.say("This browser cannot decode that video file. Try an MP4 (H.264) or WebM clip.");
        return;
      }
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      state.source = "video";
      state.file = file;
      state.videoUrl = url;
      state.srcW = el.video.videoWidth;
      state.srcH = el.video.videoHeight;
      state.duration = d;
      state.trimStart = 0;
      state.trimEnd = d;
      state.currentTime = 0;
      invalidateExport();

      setMuted(true);
      el.video.currentTime = 0;
      setPlaying(true);
      updateControlsUI();
      updateTrimUI();
      drawVideoFilmstrip(url, d);
      S.say("Loaded " + (file.name || "video") + " (" + state.srcW + " × " + state.srcH + ", " + d.toFixed(1) + " s).");
    };

    el.video.onerror = function () {
      URL.revokeObjectURL(url);
      S.say("Could not play that video clip. Try an MP4 (H.264) or WebM file.");
    };

    el.video.pause();
    /* Build the audio graph once, when the first clip is loaded and before its
       source is set. Connecting a MediaElementAudioSourceNode to a <video> that
       has already played reloads its pipeline, and the next playback then
       stalls ~1-2 s on one frame while audio keeps running. Loading a clip is a
       user gesture (file pick, drop or paste), so the new context normally
       starts running instead of suspended. The graph is not built at page load,
       which keeps startup light; the demo clip has no audio. */
    if (!audioCtx && ensureAudioGraph()) {
      previewGain.gain.value = 0;
      if (audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
    }
    /* With the audio graph connected, the element must stay unmuted or the graph
       gets silence; preview loudness is controlled by previewGain instead. */
    el.video.muted = !(audioCtx && previewGain);
    el.video.src = url;
    el.video.load();
  }

  /* ---------- Interactive timeline pointer & keyboard handlers ---------- */
  var dragMode = "";
  var wasPlayingBeforeDrag = false;

  function timeFromClientX(clientX) {
    var rect = el.track.getBoundingClientRect();
    var frac = rect.width > 0 ? S.clamp((clientX - rect.left) / rect.width, 0, 1) : 0;
    return frac * state.duration;
  }

  function startDrag(kind, e) {
    if (state.exporting) return;
    dragMode = kind;
    wasPlayingBeforeDrag = state.playing;
    if (state.playing) setPlaying(false);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    applyDrag(e.clientX);
    e.preventDefault();
  }

  function applyDrag(clientX) {
    if (!dragMode) return;
    var t = timeFromClientX(clientX);
    if (dragMode === "start") {
      setTrim(Math.min(t, state.trimEnd - MIN_TRIM), state.trimEnd, Math.min(t, state.trimEnd - MIN_TRIM));
    } else if (dragMode === "end") {
      setTrim(state.trimStart, Math.max(t, state.trimStart + MIN_TRIM), Math.max(t, state.trimStart + MIN_TRIM));
    } else if (dragMode === "scrub") {
      seekTo(S.clamp(t, state.trimStart, state.trimEnd));
    }
  }

  function stopDrag() {
    if (!dragMode) return;
    var ended = dragMode;
    dragMode = "";
    if (ended === "start" || ended === "end") {
      S.say("Trim set from " + state.trimStart.toFixed(1) + " s to " + state.trimEnd.toFixed(1) + " s.");
    }
    if (wasPlayingBeforeDrag) setPlaying(true);
  }

  el.hStart.addEventListener("pointerdown", function (e) { e.stopPropagation(); startDrag("start", e); });
  el.hEnd.addEventListener("pointerdown", function (e) { e.stopPropagation(); startDrag("end", e); });
  el.track.addEventListener("pointerdown", function (e) {
    if (e.target === el.hStart || e.target === el.hEnd || el.hStart.contains(e.target) || el.hEnd.contains(e.target)) return;
    startDrag("scrub", e);
  });

  [el.hStart, el.hEnd, el.track].forEach(function (node) {
    node.addEventListener("pointermove", function (e) { if (dragMode) applyDrag(e.clientX); });
    node.addEventListener("pointerup", stopDrag);
    node.addEventListener("pointercancel", stopDrag);
  });

  function onHandleKey(which, e) {
    if (state.exporting) return;
    var step = e.shiftKey ? 0.5 : 0.1;
    var delta = 0;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -step;
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = step;
    else if (e.key === "Home") delta = -state.duration;
    else if (e.key === "End") delta = state.duration;
    else return;
    e.preventDefault();
    if (which === "start") {
      var ns = S.clamp(state.trimStart + delta, 0, state.trimEnd - MIN_TRIM);
      setTrim(ns, state.trimEnd, ns);
    } else {
      var ne = S.clamp(state.trimEnd + delta, state.trimStart + MIN_TRIM, state.duration);
      setTrim(state.trimStart, ne, ne);
    }
  }

  el.hStart.addEventListener("keydown", function (e) { onHandleKey("start", e); });
  el.hEnd.addEventListener("keydown", function (e) { onHandleKey("end", e); });

  el.startIn.addEventListener("change", function () {
    var v = parseFloat(el.startIn.value);
    if (!isFinite(v)) v = 0;
    setTrim(v, state.trimEnd, v);
  });

  el.endIn.addEventListener("change", function () {
    var v = parseFloat(el.endIn.value);
    if (!isFinite(v)) v = state.duration;
    setTrim(state.trimStart, v, v);
  });

  el.resetTrim.addEventListener("click", function () {
    setTrim(0, state.duration, 0);
    S.say("Trim reset to full clip.");
  });

  /* ---------- Export progress UI ---------- */
  function setProgress(pct, label) {
    var p = S.clamp(Math.round(pct), 0, 100);
    el.progWrap.hidden = false;
    el.progLabel.textContent = label || "Exporting…";
    el.progPct.textContent = p + "%";
    el.progFill.style.width = p + "%";
    el.progNative.value = p;
  }

  function setExportingUI(active) {
    state.exporting = active;
    el.exportBtn.disabled = active;
    el.cancelBtn.hidden = !active;
    if (!active) {
      el.progWrap.hidden = true;
    }
  }

  function cancelExport(silent) {
    state.exportGen++;
    if (state.activeWorker) {
      try { state.activeWorker.terminate(); } catch (e) { /* ignore */ }
      state.activeWorker = null;
    }
    if (state.activeRecorder && state.activeRecorder.state !== "inactive") {
      try { state.activeRecorder.stop(); } catch (e) { /* ignore */ }
    }
    state.activeRecorder = null;
    if (state.exporting) {
      setExportingUI(false);
      if (state.source === "video" && audioCtx && previewGain) {
        previewGain.gain.value = state.muted ? 0 : 1;
      }
      setPlaying(true);
      if (!silent) S.say("Export cancelled.");
    }
  }

  /* ---------- Video export (MP4 / WebM via MediaRecorder) ---------- */
  async function exportVideo(fmt, myGen) {
    var dims = getExportDims();
    var W = dims[0], H = dims[1];
    var start = state.trimStart;
    var end = state.trimEnd;
    var clipDur = Math.max(MIN_TRIM, end - start);
    var wantAudio = state.source === "video" && el.audioChk.checked;
    var bitrate = val("qual") === "1080" ? 8000000 : 5000000;

    var outCanvas = document.createElement("canvas");
    outCanvas.width = W;
    outCanvas.height = H;
    var outCtx = outCanvas.getContext("2d");

    var streamTracks = [];
    var canvasStream = outCanvas.captureStream(30);
    canvasStream.getVideoTracks().forEach(function (t) { streamTracks.push(t); });

    var hasAudioTrack = false;
    if (wantAudio && ensureAudioGraph() && recordDest) {
      try {
        if (audioCtx.state === "suspended") await audioCtx.resume();
        previewGain.gain.value = 0;
        el.video.muted = false;
        recordDest.stream.getAudioTracks().forEach(function (t) {
          streamTracks.push(t);
          hasAudioTrack = true;
        });
      } catch (e) {
        hasAudioTrack = false;
      }
    }

    var mime;
    if (fmt === "mp4") {
      mime = hasAudioTrack ? codecs.mp4Audio : codecs.mp4Video;
      if (hasAudioTrack && !mime && codecs.mp4Video) {
        /* No H.264 + audio recording available: export H.264 without sound
           instead of silently switching to VP9 inside .mp4. */
        streamTracks = streamTracks.filter(function (t) { return t.kind !== "audio"; });
        hasAudioTrack = false;
        mime = codecs.mp4Video;
        S.say("This browser cannot record audio inside an H.264 MP4, so the MP4 is exported without sound. Choose WebM to keep the audio.");
      }
    } else {
      mime = hasAudioTrack ? (codecs.webmAudio || codecs.webmVideo) : codecs.webmVideo;
    }

    if (!mime) {
      throw new Error("Unsupported video format in this browser.");
    }

    var combined = new MediaStream(streamTracks);
    var recOpts = { mimeType: mime, videoBitsPerSecond: bitrate };
    var recorder;
    try {
      recorder = new MediaRecorder(combined, recOpts);
    } catch (e) {
      recorder = new MediaRecorder(combined, { mimeType: mime });
    }
    state.activeRecorder = recorder;

    var chunks = [];
    recorder.ondataavailable = function (ev) {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    var stopPromise = new Promise(function (resolve, reject) {
      recorder.onstop = function () {
        resolve(new Blob(chunks, { type: mime.split(";")[0] }));
      };
      recorder.onerror = function (ev) {
        reject((ev && ev.error) || new Error("Recording error"));
      };
    });

    setProgress(0, "Encoding " + fmt.toUpperCase() + "…");

    if (state.source === "demo") {
      drawDemoScene(demoCtx, start);
      paintComposition(outCtx, W, H, demoCanvas, demoCanvas.width, demoCanvas.height);
      recorder.start(200);

      var t0 = performance.now();
      await new Promise(function (resolve) {
        function step(now) {
          if (myGen !== state.exportGen) { resolve(); return; }
          var elapsed = (now - t0) / 1000;
          var cur = Math.min(end, start + elapsed);
          drawDemoScene(demoCtx, cur);
          paintComposition(outCtx, W, H, demoCanvas, demoCanvas.width, demoCanvas.height);
          setProgress((elapsed / clipDur) * 100, "Encoding " + fmt.toUpperCase() + "…");
          if (elapsed >= clipDur) {
            resolve();
            return;
          }
          requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    } else {
      el.video.pause();
      await waitSeek(el.video, start);
      if (myGen !== state.exportGen) return null;

      paintComposition(outCtx, W, H, el.video, state.srcW, state.srcH);
      recorder.start(200);
      await el.video.play();

      var wallStart = performance.now();
      var maxWallMs = clipDur * 1000 + 8000;

      await new Promise(function (resolve) {
        var finished = false;
        function done() {
          if (finished) return;
          finished = true;
          el.video.pause();
          resolve();
        }
        function step() {
          if (finished || myGen !== state.exportGen) { done(); return; }
          paintComposition(outCtx, W, H, el.video, state.srcW, state.srcH);
          var pos = Math.max(0, el.video.currentTime - start);
          setProgress(Math.min(99, (pos / clipDur) * 100), "Encoding " + fmt.toUpperCase() + "…");
          if (el.video.currentTime >= end - 0.015 || el.video.ended || (performance.now() - wallStart) > maxWallMs) {
            done();
            return;
          }
          requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
    }

    if (recorder.state !== "inactive") {
      recorder.stop();
    }
    canvasStream.getTracks().forEach(function (t) { t.stop(); });
    state.activeRecorder = null;

    if (state.source === "video" && audioCtx && previewGain) {
      previewGain.gain.value = state.muted ? 0 : 1;
    }

    if (myGen !== state.exportGen) return null;
    var blob = await stopPromise;
    setProgress(100, "Encoding " + fmt.toUpperCase() + "…");
    return blob;
  }

  /* ---------- Loopable GIF export via self-hosted /gif/worker.js ---------- */
  function tick() {
    return new Promise(function (r) { setTimeout(r, 0); });
  }

  function encodeGifViaWorker(frames, W, H, myGen) {
    return new Promise(function (resolve, reject) {
      var w;
      try {
        w = new Worker("/gif/worker.js?v=" + GIF_VER, { type: "module" });
      } catch (e) {
        reject(e);
        return;
      }
      state.activeWorker = w;
      w.onerror = function () { reject(new Error("worker")); };
      w.onmessage = function (ev) {
        var m = ev.data;
        if (myGen !== state.exportGen) return;
        if (m.type === "progress") {
          setProgress(45 + (m.done / m.total) * 55, "Encoding GIF…");
        } else if (m.type === "done") {
          resolve(m.bytes);
        } else if (m.type === "error") {
          reject(new Error(m.message || "GIF error"));
        }
      };
      w.postMessage({ type: "start", width: W, height: H, colors: 128, dither: true, repeat: 0 });
      for (var i = 0; i < frames.length; i++) {
        var buf = frames[i].data.buffer;
        w.postMessage({ type: "frame", buf: buf, delay: frames[i].delay }, [buf]);
      }
      w.postMessage({ type: "end" });
    });
  }

  async function exportGif(myGen) {
    var dims = getExportDims();
    var W = dims[0], H = dims[1];
    var start = state.trimStart;
    var clipDur = Math.min(MAX_GIF_SEC, Math.max(MIN_TRIM, state.trimEnd - start));
    var fps = +el.gfps.value || 12;
    var n = Math.min(MAX_GIF_FRAMES, Math.max(2, Math.round(clipDur * fps)));
    var delayMs = Math.max(20, Math.round((clipDur * 1000) / n));

    var outCanvas = document.createElement("canvas");
    outCanvas.width = W;
    outCanvas.height = H;
    var outCtx = outCanvas.getContext("2d", { willReadFrequently: true });

    var probe = null;
    if (state.source === "video") {
      probe = document.createElement("video");
      probe.muted = true;
      probe.playsInline = true;
      probe.preload = "auto";
      probe.src = state.videoUrl;
      await new Promise(function (resolve) {
        var done = false;
        function fin() { if (!done) { done = true; resolve(); } }
        probe.onloadeddata = fin;
        probe.onerror = fin;
        setTimeout(fin, 4000);
      });
    }

    var frames = [];
    setProgress(0, "Capturing GIF frames…");

    for (var i = 0; i < n; i++) {
      if (myGen !== state.exportGen) break;
      var t = Math.min(state.duration - 0.01, start + (i * clipDur) / n);
      if (state.source === "demo") {
        drawDemoScene(demoCtx, t);
        paintComposition(outCtx, W, H, demoCanvas, demoCanvas.width, demoCanvas.height);
      } else if (probe && probe.videoWidth) {
        await waitSeek(probe, t);
        if (myGen !== state.exportGen) break;
        paintComposition(outCtx, W, H, probe, state.srcW, state.srcH);
      }
      var imgData = outCtx.getImageData(0, 0, W, H);
      frames.push({ data: imgData.data, delay: delayMs });
      setProgress(((i + 1) / n) * 45, "Capturing frame " + (i + 1) + " of " + n + "…");
      if (i % 4 === 3) await tick();
    }

    if (probe) {
      probe.removeAttribute("src");
      probe.load();
    }

    if (myGen !== state.exportGen) return null;

    setProgress(45, "Encoding GIF…");
    var bytes = null;
    try {
      bytes = await encodeGifViaWorker(frames, W, H, myGen);
    } catch (e) {
      if (myGen !== state.exportGen) return null;
      if (state.activeWorker) {
        state.activeWorker.terminate();
        state.activeWorker = null;
      }
      /* Main-thread fallback if Web Workers are blocked */
      var mod = await import("/gif/encode.js?v=" + GIF_VER);
      /* Re-capture if buffers were transferred */
      if (frames[0] && frames[0].data.byteLength === 0) {
        throw new Error("GIF worker failed");
      }
      bytes = await mod.encodeGif(
        frames,
        { width: W, height: H, colors: 128, dither: true, repeat: 0 },
        function (d, total) {
          if (myGen === state.exportGen) setProgress(45 + (d / total) * 55, "Encoding GIF…");
        },
        tick
      );
    }

    if (state.activeWorker) {
      state.activeWorker.terminate();
      state.activeWorker = null;
    }

    if (myGen !== state.exportGen || !bytes) return null;
    setProgress(100, "GIF ready");
    return new Blob([bytes], { type: "image/gif" });
  }

  async function runExport() {
    if (state.exporting) return;
    var fmt = val("fmt") || "mp4";
    var myGen = ++state.exportGen;
    var wasPlaying = state.playing;
    setPlaying(false);
    setExportingUI(true);

    try {
      var blob = fmt === "gif" ? await exportGif(myGen) : await exportVideo(fmt, myGen);
      if (myGen !== state.exportGen || !blob || !blob.size) return;

      var ext = fmt === "gif" ? "gif" : fmt === "webm" ? "webm" : "mp4";
      var base = state.file ? S.baseName(state.file, "-framed") : "video-frame-demo";
      var name = base + "." + ext;

      state.lastBlob = blob;
      state.lastName = name;
      el.dlBtn.hidden = false;
      if (S.canShareFiles()) el.shBtn.hidden = false;

      updateStats();
      S.download(blob, name);
      S.say("Exported " + name + " (" + S.fmtBytes(blob.size) + ").");
    } catch (err) {
      if (myGen === state.exportGen) {
        S.say("Could not export " + fmt.toUpperCase() + ". Try a shorter trim or another format.");
      }
    } finally {
      if (myGen === state.exportGen) {
        setExportingUI(false);
        if (wasPlaying) setPlaying(true);
      }
    }
  }

  /* ---------- Event wiring ---------- */
  el.playBtn.addEventListener("click", function () {
    if (state.exporting) return;
    setPlaying(!state.playing);
  });

  el.muteBtn.addEventListener("click", function () {
    if (state.source === "demo") return;
    setMuted(!state.muted);
  });

  el.canvas.addEventListener("click", function () {
    if (state.exporting) return;
    setPlaying(!state.playing);
  });

  el.canvas.addEventListener("keydown", function (e) {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!state.exporting) setPlaying(!state.playing);
    }
  });

  el.exportBtn.addEventListener("click", runExport);
  el.cancelBtn.addEventListener("click", function () { cancelExport(false); });
  el.dlBtn.addEventListener("click", function () {
    if (!state.lastBlob) return;
    S.download(state.lastBlob, state.lastName);
    S.say("Downloaded " + state.lastName + " (" + S.fmtBytes(state.lastBlob.size) + ").");
  });
  el.shBtn.addEventListener("click", function () {
    if (!state.lastBlob) return;
    S.share(state.lastBlob, state.lastName).then(function () {
      S.say("Shared " + state.lastName + ".");
    }).catch(function () {
      S.say("Could not share that file from this browser.");
    });
  });

  el.exampleBtn.addEventListener("click", loadDemo);

  /* File input, drag-and-drop & paste */
  el.fileIn.addEventListener("change", function () {
    if (el.fileIn.files && el.fileIn.files[0]) loadVideoFile(el.fileIn.files[0]);
    el.fileIn.value = "";
  });

  ["dragenter", "dragover"].forEach(function (t) {
    el.previewBox.addEventListener(t, function (e) {
      e.preventDefault();
      el.previewBox.classList.add("is-drop");
    });
  });
  ["dragleave", "drop"].forEach(function (t) {
    el.previewBox.addEventListener(t, function () {
      el.previewBox.classList.remove("is-drop");
    });
  });
  el.previewBox.addEventListener("drop", function (e) {
    e.preventDefault();
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      loadVideoFile(e.dataTransfer.files[0]);
    }
  });
  document.addEventListener("dragover", function (e) { e.preventDefault(); });
  document.addEventListener("drop", function (e) {
    e.preventDefault();
    if (e.dataTransfer && !el.previewBox.contains(e.target) && e.dataTransfer.files && e.dataTransfer.files[0]) {
      loadVideoFile(e.dataTransfer.files[0]);
    }
  });
  document.addEventListener("paste", function (e) {
    var t = e.target;
    if (t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && /text|search|url|number/.test(t.type)))) return;
    var files = (e.clipboardData && e.clipboardData.files) || [];
    if (files.length && isVideoFile(files[0])) {
      e.preventDefault();
      loadVideoFile(files[0]);
    }
  });

  /* Form controls live update */
  document.querySelectorAll("#st-form input").forEach(function (inp) {
    function onChange() {
      invalidateExport();
      updateControlsUI();
      renderPreviewFrame();
    }
    inp.addEventListener("input", onChange);
    inp.addEventListener("change", onChange);
  });

  /* Respect prefers-reduced-motion: start paused if reduced motion is preferred, while still allowing Play */
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    state.playing = false;
  }

  /* Init */
  applyCodecSupport();
  /* Resume a suspended audio context on user gestures, so an export never has
     to resume it itself (resuming inside the export click stalled video
     decoding for up to ~2 s). */
  var resumeAudio = function () {
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
  };
  ["pointerdown", "keydown", "touchend"].forEach(function (t) {
    document.addEventListener(t, resumeAudio, { capture: true, passive: true });
  });

  loadDemo();
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setPlaying(false);
    seekTo(1.8);
  }
  state.rafId = requestAnimationFrame(tickLoop);

  /* Expose lightweight inspection hook for automated verification */
  window.__vf = {
    get state() { return state; },
    get codecs() { return codecs; }
  };
})();

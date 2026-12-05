(() => {
  "use strict";
  const W = 1500, H = 500;
  const FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
  const THEMES = {
    red:    { accent: "#dc1f2e", bright: "#ff3b4a", glow: "255,42,58" },
    blue:   { accent: "#2563eb", bright: "#60a5fa", glow: "59,130,246" },
    green:  { accent: "#15803d", bright: "#4ade80", glow: "34,197,94" },
    purple: { accent: "#9333ea", bright: "#c084fc", glow: "168,85,247" },
    orange: { accent: "#ea580c", bright: "#fb923c", glow: "249,115,22" }
  };
  const EXAMPLE = {
    followers: "400", change: "+50", period: "today",
    hook: "How did you do that?",
    who: "*Gen X* solo builder with AI, mostly from my iPhone",
    tagline: "Daily tools · AI bots · Building solo",
    theme: "red",
    showHook: true, showFollowers: true, showChange: true, showWho: true, showTagline: true,
    corner: "none", cornerText: "",
    mode: "followers", headline: "", kicker: "", attribution: "",
    listTitle: "", listItems: ["", "", "", ""],
    goalsTitle: "", goalsItems: ["", "", "", ""], goalsProgress: ["", "", "", ""]
  };
  const POST_W_MIN = 280, POST_W_MAX = 900, POST_W_DEFAULT = 560;
  const POST_H_MIN = 140, POST_H_MAX = 360, POST_H_DEFAULT = 360;
  const MODE_EXAMPLES = {
    followers: EXAMPLE,
    bio: {
      ...EXAMPLE, mode: "bio",
      kicker: "About me",
      headline: "I build small AI tools from my iPhone, and I share what I learn."
    },
    mission: {
      ...EXAMPLE, mode: "mission",
      kicker: "My mission",
      headline: "Help more people use AI to make useful things, honestly and in the open."
    },
    quote: {
      ...EXAMPLE, mode: "quote",
      kicker: "",
      headline: "Start with what you have, and share the work.",
      attribution: "You"
    },
    list: {
      ...EXAMPLE, mode: "list",
      listTitle: "What I build",
      listItems: ["Tax helper", "Car import app", "X banner maker", "Breathing app"]
    },
    goals: {
      ...EXAMPLE, mode: "goals",
      goalsTitle: "My 2027 goals",
      goalsItems: ["Grow to 1,000 followers", "Ship one AI tool a month", "Move to Croatia", "Daily breathing practice"],
      goalsProgress: ["40", "25", "10", "60"]
    },
    post: {
      ...EXAMPLE, mode: "post"
    }
  };
  const SAFE = { left: 60, top: 70, right: 1440, bottom: 430 };
  const PRESET_NAMES = {
    "bottom-right": "bottom right",
    "bottom-centre": "bottom centre",
    "top-right": "top right",
    "top-left": "top left",
    "under-tagline": "under the tagline"
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $("bn-canvas");
  const ctx = canvas.getContext("2d");
  const form = $("bn-form");
  const status = $("bn-status");
  const zone = $("bn-zone");
  const preview = canvas.parentElement;
  const handle = $("bn-label-handle");
  const photoHandle = $("bn-photo-handle");
  const hookHandle = $("bn-hook-handle");
  const postHandle = $("bn-post-handle");
  const textHandle = $("bn-text-handle");
  const hasLetterSpacing = "letterSpacing" in ctx;
  let photo = null;
  let postShot = null;
  let postBg = null;
  let postExample = null;
  let postExampleOff = false;
  let postExampleLoading = false;
  let cornerPreset = "bottom-right";
  let cornerPos = null;
  let photoPos = null;
  let hookPos = null;
  let postPos = null;
  let textPos = null;
  let lastLayout = { content: null, photo: null, taglineBottom: null, contentLeft: 472, post: null };
  let syncingSliders = false;
  let announceTimer = 0;

  function read() {
    const v = (id) => $(id).value.trim();
    const c = (id) => $(id).checked;
    const theme = (form.elements.theme && form.elements.theme.value) || "red";
    const background = (form.elements.background && form.elements.background.value) || "black";
    const modeRaw = (form.elements.mode && form.elements.mode.value) || "followers";
    const mode = MODE_EXAMPLES[modeRaw] ? modeRaw : "followers";
    return {
      followers: v("bn-followers"), change: v("bn-change"), period: v("bn-period"),
      hook: v("bn-hook"), who: v("bn-who"), tagline: v("bn-tagline"),
      theme: THEMES[theme] ? theme : "red",
      background: background === "white" ? "white" : "black",
      showHook: c("bn-show-hook"), showFollowers: c("bn-show-followers"), showChange: c("bn-show-change"),
      showWho: c("bn-show-who"), showTagline: c("bn-show-tagline"),
      corner: (form.elements.corner && form.elements.corner.value) || "none",
      cornerText: $("bn-corner").value.trim(),
      hookScale: Math.max(0.7, Math.min(1.5, (Number($("bn-hook-size").value) || 100) / 100)),
      mode,
      headline: v("bn-headline"),
      kicker: v("bn-kicker"),
      attribution: v("bn-attribution"),
      listTitle: v("bn-list-title"),
      listItems: [1, 2, 3, 4].map((n) => v("bn-list-" + n)),
      goalsTitle: v("bn-goals-title"),
      goalsItems: [1, 2, 3, 4].map((n) => v("bn-goal-" + n)),
      goalsProgress: [1, 2, 3, 4].map((n) => $("bn-goal-" + n + "-p").value.trim())
    };
  }

  function write(s) {
    $("bn-followers").value = s.followers; $("bn-change").value = s.change; $("bn-period").value = s.period;
    $("bn-hook").value = s.hook; $("bn-who").value = s.who; $("bn-tagline").value = s.tagline;
    form.elements.theme.value = s.theme;
    $("bn-show-hook").checked = s.showHook; $("bn-show-followers").checked = s.showFollowers;
    $("bn-show-change").checked = s.showChange; $("bn-show-who").checked = s.showWho;
    $("bn-show-tagline").checked = s.showTagline;
    form.elements.corner.value = s.corner || "none";
    $("bn-corner").value = s.cornerText || "";
    form.elements.mode.value = s.mode || "followers";
    $("bn-headline").value = s.headline || "";
    $("bn-kicker").value = s.kicker || "";
    $("bn-attribution").value = s.attribution || "";
    $("bn-list-title").value = s.listTitle || "";
    const items = s.listItems || [];
    for (let n = 1; n <= 4; n++) $("bn-list-" + n).value = items[n - 1] || "";
    $("bn-goals-title").value = s.goalsTitle || "";
    const goals = s.goalsItems || [];
    const progress = s.goalsProgress || [];
    for (let n = 1; n <= 4; n++) {
      $("bn-goal-" + n).value = goals[n - 1] || "";
      $("bn-goal-" + n + "-p").value = progress[n - 1] == null ? "" : String(progress[n - 1]);
    }
    syncCornerField();
    syncMode();
  }

  function fmtFollowers(t) {
    return /^\d{4,}$/.test(t) ? Number(t).toLocaleString("en-US") : t;
  }
  function fmtChange(t) {
    let x = t.replace(/[-–]/g, "\u2212");
    if (/^\d/.test(x) && !/^0+([.,]0+)?$/.test(x)) x = "+" + x;
    return x;
  }
  const isNegative = (t) => t.startsWith("\u2212");

  function font(weight, size) { ctx.font = weight + " " + size + "px " + FONT; }
  function width(text) { return ctx.measureText(text).width; }
  function spaced(text, spacing) {
    let w = 0;
    for (const ch of text) w += width(ch) + spacing;
    return w - spacing;
  }
  function drawSpaced(text, x, y, spacing) {
    for (const ch of text) { ctx.fillText(ch, x, y); x += width(ch) + spacing; }
  }
  function parseBold(text) {
    return text.split(/(\*[^*]+\*)/).filter(Boolean).map((p) =>
      p.length > 2 && p[0] === "*" && p.at(-1) === "*" ? { t: p.slice(1, -1), b: true } : { t: p.replace(/\*/g, ""), b: false });
  }

  function wrapWords(text, maxW, weight, size) {
    font(weight, size);
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const w of words) {
      const next = line ? line + " " + w : w;
      if (line && width(next) > maxW) { lines.push(line); line = w; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  function fitHeadline(text, maxW, maxLines, maxSize, minSize, weight) {
    text = String(text || "").trim();
    if (!text) return null;
    let size, lines, widest;
    for (size = maxSize; size >= minSize; size -= 2) {
      lines = wrapWords(text, maxW, weight, size);
      font(weight, size);
      widest = Math.max(...lines.map(width));
      if (lines.length <= maxLines && widest <= maxW) {
        const lh = size * 1.15;
        const m = ctx.measureText(lines[0]);
        const ascent = m.actualBoundingBoxAscent || size * 0.8;
        const descent = m.actualBoundingBoxDescent || size * 0.2;
        return { lines, size, weight, lh, width: widest, height: (lines.length - 1) * lh + ascent + descent, ascent, descent };
      }
    }
    lines = wrapWords(text, maxW, weight, minSize);
    font(weight, minSize);
    if (lines.length > maxLines) {
      const keep = lines.slice(0, maxLines);
      let last = keep[maxLines - 1];
      while (last.length > 1 && width(last + "\u2026") > maxW) last = last.slice(0, -1);
      keep[maxLines - 1] = last + "\u2026";
      lines = keep;
    }
    widest = Math.max(...lines.map((l) => { font(weight, minSize); return width(l); }));
    const lh = minSize * 1.15;
    font(weight, minSize);
    const m = ctx.measureText(lines[0] || " ");
    const ascent = m.actualBoundingBoxAscent || minSize * 0.8;
    const descent = m.actualBoundingBoxDescent || minSize * 0.2;
    return { lines, size: minSize, weight, lh, width: widest, height: (lines.length - 1) * lh + ascent + descent, ascent, descent };
  }

  function formatAttr(raw) {
    let t = String(raw || "").trim();
    if (!t) return "";
    t = t.replace(/^[-\u2013\u2014]\s*/, "");
    return t ? "\u2014 " + t : "";
  }

  function fitList(title, items, maxW, maxH, ts) {
    title = String(title || "").trim();
    items = (items || []).map((t) => String(t || "").trim()).filter(Boolean).slice(0, 4);
    if (!title && !items.length) return null;
    maxH = Math.max(80, maxH || 280);
    ts = ts == null ? 1 : ts;
    const titleMin = Math.max(14, Math.round(22 * ts));
    const itemMin = Math.max(12, Math.round(18 * ts));

    function layout(titleMax, itemMax) {
      const markerR = Math.max(4, Math.round(itemMax * 0.2));
      const markerGap = Math.max(10, Math.round(itemMax * 0.42));
      const textW = Math.max(80, maxW - markerR * 2 - markerGap);
      const titleFit = title ? fitHeadline(title, maxW, 2, titleMax, titleMin, 700) : null;
      const rows = [];
      for (const t of items) {
        const fit = fitHeadline(t, textW, 2, itemMax, itemMin, 600);
        if (fit) rows.push(fit);
      }
      const gapTitle = titleFit && rows.length ? 16 : 0;
      const gapItem = Math.max(8, Math.round(itemMax * 0.38));
      let height = titleFit ? titleFit.height : 0;
      height += gapTitle;
      rows.forEach((r, i) => { if (i) height += gapItem; height += r.height; });
      return { title: titleFit, rows, markerR, markerGap, gapTitle, gapItem, height };
    }

    for (let titleMax = Math.round(52 * ts); titleMax >= Math.max(titleMin, Math.round(24 * ts)); titleMax -= 2) {
      for (let itemMax = Math.round(38 * ts); itemMax >= Math.max(itemMin, Math.round(20 * ts)); itemMax -= 2) {
        const L = layout(titleMax, itemMax);
        if (L.height <= maxH) return L;
      }
    }
    return layout(Math.max(titleMin, Math.round(24 * ts)), Math.max(itemMin, Math.round(20 * ts)));
  }


  function parseProgress(raw) {
    const t = String(raw == null ? "" : raw).trim().replace("%", "").replace(",", ".");
    if (t === "") return null;
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    const v = Math.round(n);
    if (v <= 0) return null;
    return Math.min(100, v);
  }

  function collectGoals(s) {
    const items = s.goalsItems || [];
    const progress = s.goalsProgress || [];
    const rows = [];
    for (let i = 0; i < 4; i++) {
      const text = String(items[i] || "").trim();
      if (!text) continue;
      rows.push({ text, progress: parseProgress(progress[i]) });
    }
    return rows;
  }

  function fitGoals(title, entries, maxW, maxH, ts) {
    title = String(title || "").trim();
    entries = entries || [];
    if (!title && !entries.length) return null;
    maxH = Math.max(80, maxH || 280);
    ts = ts == null ? 1 : ts;
    const titleMin = Math.max(14, Math.round(22 * ts));
    const itemMin = Math.max(12, Math.round(18 * ts));

    function layout(titleMax, itemMax) {
      const titleFit = title ? fitHeadline(title, maxW, 2, titleMax, titleMin, 700) : null;
      const pctSize = Math.max(11, Math.round(itemMax * 0.72));
      font(600, pctSize);
      const pctW = width("100%");
      const checkS = Math.max(10, Math.round(itemMax * 0.7));
      const pctGap = Math.max(8, Math.round(itemMax * 0.35));
      const checkGap = Math.max(6, Math.round(itemMax * 0.22));
      const barH = Math.max(5, Math.round(itemMax * 0.22));
      const gapTextBar = Math.max(5, Math.round(itemMax * 0.2));
      const rows = [];
      for (const e of entries) {
        const hasBar = e.progress != null;
        const fit = fitHeadline(e.text, maxW, 2, itemMax, itemMin, 600);
        if (!fit) continue;
        const endW = hasBar ? pctW + pctGap + (e.progress === 100 ? checkS + checkGap : 0) : 0;
        const barW = hasBar ? Math.max(80, maxW - endW) : 0;
        const barRowH = hasBar ? Math.max(barH, pctSize) : 0;
        const height = fit.height + (hasBar ? gapTextBar + barRowH : 0);
        rows.push({
          text: fit, progress: e.progress, hasBar, pctSize, pctW, checkS, pctGap, checkGap,
          barH, barW, gapTextBar, barRowH, height, endW
        });
      }
      const gapTitle = titleFit && rows.length ? 16 : 0;
      const gapItem = Math.max(8, Math.round(itemMax * 0.38));
      let height = titleFit ? titleFit.height : 0;
      height += gapTitle;
      rows.forEach((r, i) => { if (i) height += gapItem; height += r.height; });
      return { title: titleFit, rows, gapTitle, gapItem, height, maxW };
    }

    for (let titleMax = Math.round(52 * ts); titleMax >= Math.max(titleMin, Math.round(24 * ts)); titleMax -= 2) {
      for (let itemMax = Math.round(36 * ts); itemMax >= Math.max(itemMin, Math.round(20 * ts)); itemMax -= 2) {
        const L = layout(titleMax, itemMax);
        if (L.height <= maxH) return L;
      }
    }
    return layout(Math.max(titleMin, Math.round(24 * ts)), Math.max(itemMin, Math.round(20 * ts)));
  }

  function drawCheckMark(x, y, size, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, size * 0.18);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + size * 0.36, y + size * 0.36);
    ctx.lineTo(x + size * 0.88, y - size * 0.4);
    ctx.stroke();
    ctx.restore();
  }

  function drawGoalBar(x, y, w, h, pct, fill, track) {
    const r = h / 2;
    ctx.save();
    ctx.fillStyle = track;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    const fw = Math.max(0, Math.min(w, w * (pct / 100)));
    if (fw > 0) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(fw, Math.min(w, h)), h, r);
      ctx.fill();
    }
    ctx.restore();
  }

  function gapBefore(prev, ts) {
    let g = 24;
    if (prev === "kicker") g = 12;
    else if (prev === "headline") g = 20;
    else if (prev === "attr") g = 24;
    else if (prev === "list" || prev === "goals") g = 24;
    else if (prev === "row") g = 38;
    const scale = ts == null ? 1 : ts;
    return Math.max(4, Math.round(g * scale));
  }

  function textScale() {
    const el = $("bn-text-size");
    return Math.max(0.7, Math.min(1.5, (Number(el && el.value) || 100) / 100));
  }

  function clampTextPos(x, y, w, h) {
    const minX = SAFE.left, maxX = Math.max(SAFE.left, SAFE.right - w);
    const minY = SAFE.top, maxY = Math.max(SAFE.top, SAFE.bottom - h);
    return { x: Math.max(minX, Math.min(x, maxX)), y: Math.max(minY, Math.min(y, maxY)) };
  }

  const MODE_COPY = {
    bio: { legend: "Your bio", headline: "Bio", kicker: "Label", kickerPh: "About me", headPh: "I build small AI tools from my iPhone, and I share what I learn." },
    mission: { legend: "Your mission", headline: "Mission", kicker: "Label", kickerPh: "My mission", headPh: "Help more people use AI to make useful things, honestly and in the open." },
    quote: { legend: "Your quote", headline: "Quote", kicker: "Label", kickerPh: "", headPh: "Start with what you have, and share the work." }
  };

  function updateHeadlineCount() {
    const el = $("bn-headline-count");
    if (!el) return;
    el.textContent = ($("bn-headline").value.length) + " / 100";
  }

  function syncMode() {
    const modeRaw = (form.elements.mode && form.elements.mode.value) || "followers";
    const mode = MODE_EXAMPLES[modeRaw] ? modeRaw : "followers";
    const isFollowers = mode === "followers";
    const isList = mode === "list";
    const isGoals = mode === "goals";
    const isPost = mode === "post";
    $("bn-numbers").hidden = !isFollowers;
    $("bn-statement").hidden = isFollowers || isList || isGoals || isPost;
    $("bn-list").hidden = !isList;
    $("bn-goals").hidden = !isGoals;
    $("bn-post-fields").hidden = !isPost;
    document.querySelectorAll(".bn-followers-only").forEach((el) => { el.hidden = !isFollowers; });
    if (isPost) ensureExamplePost();
    if (!isFollowers && !isList && !isGoals && !isPost) {
      const copy = MODE_COPY[mode];
      $("bn-statement-legend").textContent = copy.legend;
      $("bn-headline-lab").textContent = copy.headline;
      $("bn-headline").placeholder = copy.headPh;
      $("bn-kicker-field").hidden = mode === "quote";
      $("bn-attr-field").hidden = mode !== "quote";
      if (mode !== "quote") {
        $("bn-kicker-lab").textContent = copy.kicker;
        $("bn-kicker").placeholder = copy.kickerPh;
      }
    }
    updateHeadlineCount();
  }

  function inkFor(bg, th) {
    if (bg === "white") {
      return {
        canvas: "#ffffff",
        number: "#0a0a0a",
        followers: "#3f3f46",
        who: "#3f3f46",
        whoBold: "#0a0a0a",
        tagline: "#52525b",
        corner: th.accent,
        pillFill: "rgba(" + th.glow + ",.12)",
        pillStroke: th.accent,
        pillText: th.accent,
        pillNegFill: "rgba(0,0,0,.06)",
        pillNegStroke: "rgba(0,0,0,.28)",
        pillNegText: "#3f3f46",
        glowCenter: 0.18,
        glowMid: 0.07,
        glowSide: 0.08,
        vignette: 0,
        track: "rgba(0,0,0,.12)"
      };
    }
    return {
      canvas: "#0b0b0c",
      number: "#fff",
      followers: "#ececee",
      who: "#e2e2e5",
      whoBold: "#fff",
      tagline: "#9b9ba3",
      corner: th.bright,
      pillFill: "rgba(" + th.glow + ",.20)",
      pillStroke: "rgba(" + th.glow + ",.65)",
      pillText: th.bright,
      pillNegFill: "rgba(255,255,255,.08)",
      pillNegStroke: "rgba(255,255,255,.35)",
      pillNegText: "#d4d4d8",
      glowCenter: 0.26,
      glowMid: 0.08,
      glowSide: 0.10,
      track: "rgba(255,255,255,.16)",
      vignette: 0.55
    };
  }

  function wrapHook(text, scale) {
    scale = Math.max(0.5, Math.min(1.6, scale || 1));
    const wrapAt = 190 * scale;
    const maxAllow = 200 * scale;
    const start = Math.round(40 * scale);
    const min = Math.max(12, Math.round(20 * scale));
    const step = scale === 1 ? 2 : Math.max(1, Math.round(2 * scale));
    for (let size = start; size >= min; size -= step) {
      font(800, size);
      const words = text.split(/\s+/).filter(Boolean);
      const lines = [];
      let line = "";
      for (const w of words) {
        const next = line ? line + " " + w : w;
        if (line && width(next) > wrapAt) { lines.push(line); line = w; } else line = next;
      }
      if (line) lines.push(line);
      const maxW = Math.max(...lines.map(width));
      if (lines.length <= 3 && maxW <= maxAllow) return { lines, size, maxW, scale };
    }
    font(800, min);
    const cut = Math.max(8, Math.round(22 * scale));
    const lines = [text.slice(0, cut) + "\u2026"];
    return { lines, size: min, maxW: width(lines[0]), scale };
  }

  function hookRadius(hook) {
    const sc = hook.scale || 1;
    return {
      rx: hook.maxW / 2 + 26 * sc,
      ry: hook.lines.length * hook.size * 1.12 / 2 + 24 * sc
    };
  }

  function hookTail(ry) { return ry * 0.22; }

  function hookBox(cx, cy, hook) {
    const { rx, ry } = hookRadius(hook);
    return {
      left: cx - rx, right: cx + rx, top: cy - ry, bottom: cy + ry + hookTail(ry),
      cx, cy, rx, ry
    };
  }

  function shrinkHookToFit(text, wantScale, maxW, maxH) {
    let scale = wantScale;
    let hook = wrapHook(text, scale);
    let rx, ry;
    for (let i = 0; i < 8; i++) {
      hook = wrapHook(text, scale);
      ({ rx, ry } = hookRadius(hook));
      const needW = 2 * rx;
      const needH = 2 * ry + ry * 0.25;
      let fit = true;
      if (needW > maxW) {
        scale = Math.max(0.5, scale * maxW / needW);
        fit = false;
      }
      if (needH > maxH) {
        scale = Math.max(0.5, scale * maxH / needH);
        fit = false;
      }
      if (fit) break;
    }
    hook = wrapHook(text, scale);
    ({ rx, ry } = hookRadius(hook));
    return { hook, rx, ry };
  }

  function clampHookPos(x, y, hook) {
    const { rx, ry } = hookRadius(hook);
    const tail = hookTail(ry);
    const minX = SAFE.left, maxX = Math.max(SAFE.left, SAFE.right - 2 * rx);
    const minY = SAFE.top, maxY = Math.max(SAFE.top, SAFE.bottom - (2 * ry + tail));
    return { x: Math.max(minX, Math.min(x, maxX)), y: Math.max(minY, Math.min(y, maxY)) };
  }

  function placeHook(text, wantScale, X0, center) {
    const minLeft = SAFE.left + 6;
    const minTop = SAFE.top + 6;
    const maxBottom = SAFE.bottom - 6;
    if (hookPos) {
      const fitted = shrinkHookToFit(text, wantScale, SAFE.right - SAFE.left, SAFE.bottom - SAFE.top);
      const p = clampHookPos(hookPos.x, hookPos.y, fitted.hook);
      hookPos = p;
      const cx = p.x + fitted.rx, cy = p.y + fitted.ry;
      return { hook: fitted.hook, cx, cy, box: hookBox(cx, cy, fitted.hook) };
    }
    let scale = wantScale;
    let hook = wrapHook(text, scale);
    let rx, ry, cx, cy;
    for (let i = 0; i < 8; i++) {
      hook = wrapHook(text, scale);
      ({ rx, ry } = hookRadius(hook));
      const maxRight = X0 - 44;
      const needW = 2 * rx;
      const needH = 2 * ry + ry * 0.25;
      let fit = true;
      if (needW > maxRight - minLeft) {
        scale = Math.max(0.5, scale * (maxRight - minLeft) / needW);
        fit = false;
      }
      if (needH > maxBottom - minTop) {
        scale = Math.max(0.5, scale * (maxBottom - minTop) / needH);
        fit = false;
      }
      cx = Math.min(Math.max(268, 96 + rx), maxRight - rx);
      if (cx - rx < minLeft) cx = minLeft + rx;
      cy = Math.min(Math.max(center, minTop + ry), maxBottom - ry - ry * 0.2);
      if (fit && cx - rx >= minLeft - 0.5 && cx + rx <= maxRight + 0.5) break;
    }
    ({ rx, ry } = hookRadius(hook));
    return { hook, cx, cy, box: hookBox(cx, cy, hook) };
  }

  function drawBackground(th, ink) {
    ctx.fillStyle = ink.canvas;
    ctx.fillRect(0, 0, W, H);
    let g = ctx.createRadialGradient(1010, 250, 0, 1010, 250, 640);
    g.addColorStop(0, "rgba(" + th.glow + "," + ink.glowCenter + ")");
    g.addColorStop(0.55, "rgba(" + th.glow + "," + ink.glowMid + ")");
    g.addColorStop(1, "rgba(" + th.glow + ",0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(270, 250, 0, 270, 250, 330);
    g.addColorStop(0, "rgba(" + th.glow + "," + ink.glowSide + ")");
    g.addColorStop(1, "rgba(" + th.glow + ",0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "rgba(" + th.glow + ",0)");
    g.addColorStop(0.5, th.bright);
    g.addColorStop(1, "rgba(" + th.glow + ",0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 5);
    if (ink.vignette) {
      g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, "rgba(0,0,0," + ink.vignette + ")"); g.addColorStop(0.12, "rgba(0,0,0,0)");
      g.addColorStop(0.88, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0," + ink.vignette + ")");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }

  function drawBubble(th, hook, cx, cy) {
    const { rx, ry } = hookRadius(hook);
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(-0.09);
    ctx.shadowColor = "rgba(" + th.glow + ",.65)"; ctx.shadowBlur = 44 * (hook.scale || 1);
    const g = ctx.createLinearGradient(0, -ry, 0, ry);
    g.addColorStop(0, th.bright); g.addColorStop(1, th.accent);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(rx * 0.30, ry * 0.86);
    ctx.quadraticCurveTo(rx * 0.62, ry * 1.12, rx * 0.98, ry * 1.20);
    ctx.quadraticCurveTo(rx * 0.80, ry * 0.92, rx * 0.74, ry * 0.58);
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    font(800, hook.size);
    const lh = hook.size * 1.12;
    const top = -((hook.lines.length - 1) * lh) / 2;
    hook.lines.forEach((l, i) => ctx.fillText(l, 0, top + i * lh + hook.size * 0.34));
    ctx.restore();
    return rx;
  }

  function drawPill(th, text, neg, x, y, sc, ink) {
    const h = 56 * sc, fs = 30 * sc, pad = 26 * sc;
    font(700, fs);
    const w = width(text) + pad * 2;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
    ctx.fillStyle = neg ? ink.pillNegFill : ink.pillFill; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = neg ? ink.pillNegStroke : ink.pillStroke; ctx.stroke();
    ctx.fillStyle = neg ? ink.pillNegText : ink.pillText; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillText(text, x + pad, y + h / 2 + fs * 0.35);
    ctx.restore();
    return w;
  }

  function sanitizeHandle(raw) {
    let t = String(raw || "").trim();
    t = t.replace(/^https?:\/\//i, "");
    t = t.replace(/^(www\.)?(x|twitter)\.com\//i, "");
    t = t.split("/")[0];
    t = t.replace(/^@+/, "");
    t = t.replace(/[^A-Za-z0-9_]/g, "").slice(0, 15);
    return t ? "@" + t : "";
  }

  function sanitizeWebsite(raw) {
    let t = String(raw || "").trim();
    t = t.replace(/^https?:\/\//i, "");
    t = t.replace(/^\/\//, "");
    t = t.replace(/^www\./i, "");
    t = t.replace(/[?#].*$/, "");
    t = t.replace(/\/+$/, "");
    t = t.replace(/\s+/g, "");
    return t;
  }

  function formatCorner(s) {
    if (s.corner === "handle") return sanitizeHandle(s.cornerText);
    if (s.corner === "website") return sanitizeWebsite(s.cornerText);
    return "";
  }

  function measureCornerMetrics(text) {
    if (!text) return null;
    let size = 22;
    font(600, size);
    const maxW = 480;
    while (width(text) > maxW && size > 14) { size -= 1; font(600, size); }
    let draw = text;
    if (width(draw) > maxW) {
      while (draw.length > 1 && width(draw + "\u2026") > maxW) draw = draw.slice(0, -1);
      draw += "\u2026";
    }
    font(600, size);
    const w = width(draw);
    const m = ctx.measureText(draw);
    const ascent = m.actualBoundingBoxAscent || size * 0.8;
    const descent = m.actualBoundingBoxDescent || size * 0.2;
    return { text: draw, size, w, ascent, descent, h: ascent + descent };
  }

  function clampCornerPos(x, y, w, h) {
    const minX = SAFE.left, maxX = Math.max(SAFE.left, SAFE.right - w);
    const minY = SAFE.top, maxY = Math.max(SAFE.top, SAFE.bottom - h);
    return { x: Math.max(minX, Math.min(x, maxX)), y: Math.max(minY, Math.min(y, maxY)) };
  }

  function boxFromPos(metrics, pos) {
    const p = clampCornerPos(pos.x, pos.y, metrics.w, metrics.h);
    const baseline = p.y + metrics.ascent;
    return {
      text: metrics.text, size: metrics.size, w: metrics.w,
      left: p.x, top: p.y, right: p.x + metrics.w, bottom: p.y + metrics.h,
      baseline, x: p.x, pos: p
    };
  }

  function presetPosition(name, metrics, layout) {
    const w = metrics.w, h = metrics.h;
    const pad = 4;
    let x, y;
    if (name === "bottom-centre") {
      x = (SAFE.left + SAFE.right - w) / 2;
      y = SAFE.bottom - pad - h;
    } else if (name === "top-right") {
      x = SAFE.right - w;
      y = SAFE.top + pad;
    } else if (name === "top-left") {
      x = SAFE.left;
      y = SAFE.top + pad;
    } else if (name === "under-tagline") {
      const left = (layout && layout.contentLeft) || 472;
      const below = (layout && layout.taglineBottom) || (layout && layout.content && layout.content.bottom) || 360;
      x = left;
      y = below + 16;
    } else {
      x = SAFE.right - w;
      y = SAFE.bottom - pad - h;
    }
    return clampCornerPos(x, y, w, h);
  }

  function placeCorner(metrics, layout) {
    if (!metrics) return null;
    const pos = (cornerPreset !== "custom" || !cornerPos)
      ? presetPosition(cornerPreset === "custom" ? "bottom-right" : cornerPreset, metrics, layout)
      : clampCornerPos(cornerPos.x, cornerPos.y, metrics.w, metrics.h);
    if (cornerPreset !== "custom") cornerPos = pos;
    else cornerPos = pos;
    return boxFromPos(metrics, pos);
  }

  function drawCorner(ink, box) {
    ctx.save();
    font(600, box.size);
    ctx.fillStyle = ink.corner;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(0,0,0,.7)";
    ctx.shadowBlur = 8;
    ctx.fillText(box.text, box.left, box.baseline);
    ctx.restore();
  }

  function clampPhotoPos(x, y, size) {
    const minX = SAFE.left, maxX = Math.max(SAFE.left, SAFE.right - size);
    const minY = SAFE.top, maxY = Math.max(SAFE.top, SAFE.bottom - size);
    return { x: Math.max(minX, Math.min(x, maxX)), y: Math.max(minY, Math.min(y, maxY)) };
  }

  function defaultPhotoBox(want) {
    const reserve = 36;
    const availTop = SAFE.top;
    const availBottom = SAFE.bottom - reserve;
    const availH = Math.max(80, availBottom - availTop);
    const size = Math.min(want, availH);
    const left = SAFE.right - size;
    const top = availTop + (availH - size) / 2;
    return { left, top, size, right: SAFE.right, bottom: top + size };
  }

  function layoutPhoto(want) {
    const maxSize = Math.max(80, SAFE.bottom - SAFE.top);
    const size = Math.min(want, maxSize);
    if (!photoPos) return defaultPhotoBox(want);
    const p = clampPhotoPos(photoPos.x, photoPos.y, size);
    photoPos = p;
    return { left: p.x, top: p.y, size, right: p.x + size, bottom: p.y + size };
  }

  function textRight(pBox, X0) {
    if (!pBox) return 1440;
    if (pBox.left >= X0) return Math.max(X0 + 200, pBox.left - 36);
    return 1440;
  }

  function postWantWidth() {
    const el = $("bn-post-w");
    return Math.max(POST_W_MIN, Math.min(POST_W_MAX, Number(el && el.value) || POST_W_DEFAULT));
  }

  function postWantHeight() {
    const el = $("bn-post-height");
    return Math.max(POST_H_MIN, Math.min(POST_H_MAX, Number(el && el.value) || POST_H_DEFAULT));
  }

  function postKeepRatio() {
    const el = $("bn-post-lock");
    return el ? el.checked : true;
  }

  function postAspect(img) {
    const iw = (img && (img.width || img.naturalWidth)) || 1;
    const ih = (img && (img.height || img.naturalHeight)) || 1;
    return ih / iw;
  }

  function applyLockedSize(driver) {
    const wEl = $("bn-post-w"), hEl = $("bn-post-height");
    if (!wEl || !hEl) return;
    const img = activePostShot();
    const aspect = postAspect(img);
    let w, h;
    if (driver === "h") {
      h = Number(hEl.value) || POST_H_DEFAULT;
      w = h / aspect;
    } else {
      w = Number(wEl.value) || POST_W_DEFAULT;
      h = w * aspect;
    }
    if (h > POST_H_MAX) { h = POST_H_MAX; w = h / aspect; }
    if (w > POST_W_MAX) { w = POST_W_MAX; h = w * aspect; }
    if (w < POST_W_MIN) { w = POST_W_MIN; h = w * aspect; }
    if (h < POST_H_MIN) { h = POST_H_MIN; w = h / aspect; }
    if (h > POST_H_MAX) { h = POST_H_MAX; w = h / aspect; }
    if (w > POST_W_MAX) { w = POST_W_MAX; h = w * aspect; }
    syncingSliders = true;
    wEl.value = String(Math.round(w));
    hEl.value = String(Math.round(h));
    syncingSliders = false;
  }

  function postShotSize(img, maxW, maxH) {
    let w = postWantWidth();
    let h = postWantHeight();
    if (postKeepRatio()) {
      const aspect = postAspect(img);
      h = w * aspect;
      if (h > maxH) { h = maxH; w = h / aspect; }
      if (w > maxW) { w = maxW; h = w * aspect; }
    } else {
      if (w > maxW) w = maxW;
      if (h > maxH) h = maxH;
    }
    return { w: Math.max(80, w), h: Math.max(80, h) };
  }

  function clampPostPos(x, y, w, h) {
    const minX = SAFE.left, maxX = Math.max(SAFE.left, SAFE.right - w);
    const minY = SAFE.top, maxY = Math.max(SAFE.top, SAFE.bottom - h);
    return { x: Math.max(minX, Math.min(x, maxX)), y: Math.max(minY, Math.min(y, maxY)) };
  }

  function defaultPostBox(img, pBox, reservedBottom) {
    const right = textRight(pBox, 472);
    const maxW = Math.max(80, Math.min(SAFE.right - SAFE.left, right - 472));
    const maxH = Math.max(80, (reservedBottom || SAFE.bottom) - SAFE.top);
    const { w, h } = postShotSize(img, maxW, maxH);
    const left = 472;
    const availBottom = reservedBottom || SAFE.bottom;
    const top = SAFE.top + Math.max(0, (availBottom - SAFE.top - h) / 2);
    return { left, top, w, h, right: left + w, bottom: top + h };
  }

  function layoutPostShot(img, pBox, reservedBottom) {
    const maxW = SAFE.right - SAFE.left;
    const maxH = SAFE.bottom - SAFE.top;
    const { w, h } = postShotSize(img, maxW, maxH);
    if (!postPos) return defaultPostBox(img, pBox, reservedBottom);
    const p = clampPostPos(postPos.x, postPos.y, w, h);
    postPos = p;
    return { left: p.x, top: p.y, w, h, right: p.x + w, bottom: p.y + h };
  }

  function activePostShot() {
    if (postShot && postShot.bitmap) return postShot.bitmap;
    if (!postExampleOff && postExample) return postExample;
    return null;
  }

  function postBgPos() {
    const x = $("bn-post-bg-x"), y = $("bn-post-bg-y");
    return {
      x: Math.max(0, Math.min(100, x ? Number(x.value) : 50)),
      y: Math.max(0, Math.min(100, y ? Number(y.value) : 50))
    };
  }

  function drawCoverImage(img, posX, posY) {
    const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
    if (!iw || !ih) return;
    const ir = iw / ih, cr = W / H;
    let dw, dh, dx, dy;
    if (ir > cr) {
      dh = H; dw = H * ir;
      dx = (W - dw) * ((posX == null ? 50 : posX) / 100);
      dy = 0;
    } else {
      dw = W; dh = W / ir;
      dx = 0;
      dy = (H - dh) * ((posY == null ? 50 : posY) / 100);
    }
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function drawPostBackdrop(img, posX, posY) {
    ctx.save();
    drawCoverImage(img, posX, posY);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.72);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.38)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function drawPostShot(img, box) {
    const r = Math.max(14, Math.min(28, Math.round(Math.min(box.w, box.h) * 0.06)));
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.roundRect(box.left, box.top, box.w, box.h, r);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.left, box.top, box.w, box.h, r);
    ctx.clip();
    ctx.drawImage(img, box.left, box.top, box.w, box.h);
    ctx.restore();
  }

  function unionRect(a, b) {
    if (!a) return b;
    if (!b) return a;
    return {
      left: Math.min(a.left, b.left),
      top: Math.min(a.top, b.top),
      right: Math.max(a.right, b.right),
      bottom: Math.max(a.bottom, b.bottom)
    };
  }

  function drawPhoto(th, img, box, shape) {
    const { left, top, size } = box;
    const radius = shape === "circle" ? size / 2 : Math.max(18, size * 0.18);
    const cx = left + size / 2, cy = top + size / 2;
    ctx.save();
    ctx.shadowColor = "rgba(" + th.glow + ",.6)";
    ctx.shadowBlur = 32;
    ctx.beginPath();
    if (shape === "circle") ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
    else ctx.roundRect(left, top, size, size, radius);
    ctx.fillStyle = "#111";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    if (shape === "circle") ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
    else ctx.roundRect(left, top, size, size, radius);
    ctx.clip();
    const iw = img.width, ih = img.height;
    const scale = Math.max(size / iw, size / ih);
    const dw = iw * scale, dh = ih * scale;
    ctx.drawImage(img, left + (size - dw) / 2, top + (size - dh) / 2, dw, dh);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    if (shape === "circle") ctx.arc(cx, cy, size / 2 - 1.5, 0, Math.PI * 2);
    else ctx.roundRect(left + 1.5, top + 1.5, size - 3, size - 3, Math.max(0, radius - 1.5));
    ctx.strokeStyle = th.bright;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  function rowMaxW(top, bottom, corner, base, originX) {
    if (!corner) return base;
    if (bottom < corner.top - 12 || top > corner.bottom + 12) return base;
    const left = originX == null ? 472 : originX;
    return Math.max(80, corner.left - 28 - left);
  }

  function overlaps(a, b, gap) {
    if (!a || !b) return false;
    const g = gap == null ? 8 : gap;
    return a.left < b.right + g && a.right > b.left - g && a.top < b.bottom + g && a.bottom > b.top - g;
  }

  function syncCornerField(opts) {
    const kind = (form.elements.corner && form.elements.corner.value) || "none";
    const field = $("bn-corner-field");
    const input = $("bn-corner");
    const hint = $("bn-corner-h");
    const lab = $("bn-corner-lab");
    const show = kind !== "none";
    const wasHidden = field.hidden;
    field.hidden = !show;
    input.disabled = !show;
    if (kind === "handle") {
      lab.textContent = "X handle";
      input.placeholder = "@willemvroom";
      input.setAttribute("inputmode", "text");
      hint.textContent = "An @ is added for you.";
    } else if (kind === "website") {
      lab.textContent = "Website";
      input.placeholder = "willemvroom.com";
      input.setAttribute("inputmode", "url");
      hint.textContent = "https:// and www. are removed for you.";
    }
    if (opts && opts.focus && show && wasHidden) input.focus();
  }

  function updatePresetPressed() {
    document.querySelectorAll(".bn-preset").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-preset") === cornerPreset));
    });
  }

  function syncCornerSliders(box) {
    const x = $("bn-corner-x"), y = $("bn-corner-y");
    if (!x || !y) return;
    syncingSliders = true;
    if (!box) {
      x.disabled = true; y.disabled = true;
      syncingSliders = false;
      return;
    }
    x.disabled = false; y.disabled = false;
    const maxX = Math.max(SAFE.left, SAFE.right - box.w);
    const maxY = Math.max(SAFE.top, SAFE.bottom - (box.bottom - box.top));
    x.min = String(SAFE.left); x.max = String(maxX);
    y.min = String(SAFE.top); y.max = String(maxY);
    x.value = String(Math.round(box.left));
    y.value = String(Math.round(box.top));
    syncingSliders = false;
  }

  function syncPhotoSliders(box) {
    const x = $("bn-photo-x"), y = $("bn-photo-y");
    if (!x || !y) return;
    syncingSliders = true;
    if (!box) {
      x.disabled = true; y.disabled = true;
      syncingSliders = false;
      return;
    }
    x.disabled = false; y.disabled = false;
    const maxX = Math.max(SAFE.left, SAFE.right - box.size);
    const maxY = Math.max(SAFE.top, SAFE.bottom - box.size);
    x.min = String(SAFE.left); x.max = String(maxX);
    y.min = String(SAFE.top); y.max = String(maxY);
    x.value = String(Math.round(box.left));
    y.value = String(Math.round(box.top));
    syncingSliders = false;
  }

  function syncPhotoHandle(box) {
    if (!photoHandle) return;
    if (!box) { photoHandle.hidden = true; return; }
    photoHandle.hidden = false;
    const cw = preview.clientWidth, ch = preview.clientHeight;
    const scaleX = cw / W, scaleY = ch / H;
    const cssW = Math.max(44, box.size * scaleX);
    const cssH = Math.max(44, box.size * scaleY);
    const cx = (box.left + box.size / 2) * scaleX;
    const cy = (box.top + box.size / 2) * scaleY;
    let left = cx - cssW / 2, top = cy - cssH / 2;
    left = Math.max(0, Math.min(left, cw - cssW));
    top = Math.max(0, Math.min(top, ch - cssH));
    photoHandle.style.left = left + "px";
    photoHandle.style.top = top + "px";
    photoHandle.style.width = cssW + "px";
    photoHandle.style.height = cssH + "px";
    photoHandle.setAttribute("aria-label", "Move the photo. Drag, or use arrow keys.");
  }

  function setPhotoWarn(textHit, hookHit) {
    const el = $("bn-photo-warn");
    if (!el) return;
    let msg = "";
    if (textHit && hookHit) msg = "This overlaps the main text and the hook.";
    else if (textHit) msg = "This overlaps the main text.";
    else if (hookHit) msg = "This overlaps the hook.";
    el.textContent = msg;
    el.hidden = !msg;
  }

  function syncLabelHandle(box) {
    if (!handle) return;
    if (!box) { handle.hidden = true; return; }
    handle.hidden = false;
    const cw = preview.clientWidth, ch = preview.clientHeight;
    const scaleX = cw / W, scaleY = ch / H;
    const cssW = Math.max(44, box.w * scaleX + 10);
    const cssH = Math.max(44, (box.bottom - box.top) * scaleY + 10);
    const cx = (box.left + box.w / 2) * scaleX;
    const cy = ((box.top + box.bottom) / 2) * scaleY;
    let left = cx - cssW / 2, top = cy - cssH / 2;
    left = Math.max(0, Math.min(left, cw - cssW));
    top = Math.max(0, Math.min(top, ch - cssH));
    handle.style.left = left + "px";
    handle.style.top = top + "px";
    handle.style.width = cssW + "px";
    handle.style.height = cssH + "px";
    handle.setAttribute("aria-label", "Move the label \u201c" + box.text + "\u201d. Drag, or use arrow keys.");
  }

  function syncHookSliders(box) {
    const x = $("bn-hook-x"), y = $("bn-hook-y");
    if (!x || !y) return;
    syncingSliders = true;
    if (!box) {
      x.disabled = true; y.disabled = true;
      syncingSliders = false;
      return;
    }
    x.disabled = false; y.disabled = false;
    const maxX = Math.max(SAFE.left, SAFE.right - 2 * box.rx);
    const maxY = Math.max(SAFE.top, SAFE.bottom - (2 * box.ry + hookTail(box.ry)));
    x.min = String(SAFE.left); x.max = String(maxX);
    y.min = String(SAFE.top); y.max = String(maxY);
    x.value = String(Math.round(box.left));
    y.value = String(Math.round(box.top));
    syncingSliders = false;
  }

  function syncHookHandle(box) {
    if (!hookHandle) return;
    if (!box) { hookHandle.hidden = true; return; }
    hookHandle.hidden = false;
    const cw = preview.clientWidth, ch = preview.clientHeight;
    const scaleX = cw / W, scaleY = ch / H;
    const cssW = Math.max(44, (box.right - box.left) * scaleX);
    const cssH = Math.max(44, (box.bottom - box.top) * scaleY);
    const cx = ((box.left + box.right) / 2) * scaleX;
    const cy = ((box.top + box.bottom) / 2) * scaleY;
    let left = cx - cssW / 2, top = cy - cssH / 2;
    left = Math.max(0, Math.min(left, cw - cssW));
    top = Math.max(0, Math.min(top, ch - cssH));
    hookHandle.style.left = left + "px";
    hookHandle.style.top = top + "px";
    hookHandle.style.width = cssW + "px";
    hookHandle.style.height = cssH + "px";
    hookHandle.setAttribute("aria-label", "Move the speech bubble. Drag, or use arrow keys.");
  }

  function setHookWarn(textHit, photoHit) {
    const el = $("bn-hook-warn");
    if (!el) return;
    let msg = "";
    if (textHit && photoHit) msg = "This overlaps the main text and the photo.";
    else if (textHit) msg = "This overlaps the main text.";
    else if (photoHit) msg = "This overlaps the photo.";
    el.textContent = msg;
    el.hidden = !msg;
  }

  function syncPostSliders(box) {
    const x = $("bn-post-x"), y = $("bn-post-y");
    if (!x || !y) return;
    syncingSliders = true;
    if (!box) {
      x.disabled = true; y.disabled = true;
      syncingSliders = false;
      return;
    }
    x.disabled = false; y.disabled = false;
    const maxX = Math.max(SAFE.left, SAFE.right - box.w);
    const maxY = Math.max(SAFE.top, SAFE.bottom - box.h);
    x.min = String(SAFE.left); x.max = String(maxX);
    y.min = String(SAFE.top); y.max = String(maxY);
    x.value = String(Math.round(box.left));
    y.value = String(Math.round(box.top));
    syncingSliders = false;
  }

  function syncPostHandle(box) {
    if (!postHandle) return;
    if (!box) { postHandle.hidden = true; return; }
    postHandle.hidden = false;
    const cw = preview.clientWidth, ch = preview.clientHeight;
    const scaleX = cw / W, scaleY = ch / H;
    const cssW = Math.max(44, box.w * scaleX);
    const cssH = Math.max(44, box.h * scaleY);
    const cx = (box.left + box.w / 2) * scaleX;
    const cy = (box.top + box.h / 2) * scaleY;
    let left = cx - cssW / 2, top = cy - cssH / 2;
    left = Math.max(0, Math.min(left, cw - cssW));
    top = Math.max(0, Math.min(top, ch - cssH));
    postHandle.style.left = left + "px";
    postHandle.style.top = top + "px";
    postHandle.style.width = cssW + "px";
    postHandle.style.height = cssH + "px";
    postHandle.setAttribute("aria-label", "Move the post. Drag, or use arrow keys.");
  }

  function syncTextSliders(box) {
    const x = $("bn-text-x"), y = $("bn-text-y");
    if (!x || !y) return;
    syncingSliders = true;
    if (!box) {
      x.disabled = true; y.disabled = true;
      syncingSliders = false;
      return;
    }
    x.disabled = false; y.disabled = false;
    const w = Math.max(40, box.right - box.left);
    const h = Math.max(20, box.bottom - box.top);
    const maxX = Math.max(SAFE.left, SAFE.right - w);
    const maxY = Math.max(SAFE.top, SAFE.bottom - h);
    x.min = String(SAFE.left); x.max = String(maxX);
    y.min = String(SAFE.top); y.max = String(maxY);
    x.value = String(Math.round(box.left));
    y.value = String(Math.round(box.top));
    syncingSliders = false;
  }

  function syncTextHandle(box) {
    if (!textHandle) return;
    if (!box) { textHandle.hidden = true; return; }
    textHandle.hidden = false;
    const cw = preview.clientWidth, ch = preview.clientHeight;
    const scaleX = cw / W, scaleY = ch / H;
    const cssW = Math.max(44, (box.right - box.left) * scaleX);
    const cssH = Math.max(44, (box.bottom - box.top) * scaleY);
    const cx = ((box.left + box.right) / 2) * scaleX;
    const cy = ((box.top + box.bottom) / 2) * scaleY;
    let left = cx - cssW / 2, top = cy - cssH / 2;
    left = Math.max(0, Math.min(left, cw - cssW));
    top = Math.max(0, Math.min(top, ch - cssH));
    textHandle.style.left = left + "px";
    textHandle.style.top = top + "px";
    textHandle.style.width = cssW + "px";
    textHandle.style.height = cssH + "px";
    textHandle.setAttribute("aria-label", "Move the main text. Drag, or use arrow keys.");
  }

  function setTextWarn(hookHit, photoHit, postHit) {
    const el = $("bn-text-warn");
    if (!el) return;
    const hits = [];
    if (hookHit) hits.push("the hook");
    if (photoHit) hits.push("the photo");
    if (postHit) hits.push("the post");
    const msg = hits.length ? "This overlaps " + (hits.length === 1 ? hits[0] : hits.slice(0, -1).join(", ") + " and " + hits[hits.length - 1]) + "." : "";
    el.textContent = msg;
    el.hidden = !msg;
  }

  function setPostWarn(textHit, hookHit, photoHit) {
    const el = $("bn-post-warn");
    if (!el) return;
    const hits = [];
    if (textHit) hits.push("the main text");
    if (hookHit) hits.push("the hook");
    if (photoHit) hits.push("the photo");
    const msg = hits.length ? "This overlaps " + (hits.length === 1 ? hits[0] : hits.slice(0, -1).join(", ") + " and " + hits[hits.length - 1]) + "." : "";
    el.textContent = msg;
    el.hidden = !msg;
  }

  function setCornerWarn(photoHit, textHit) {
    const el = $("bn-corner-warn");
    if (!el) return;
    let msg = "";
    if (photoHit && textHit) msg = "This overlaps the photo and the main text.";
    else if (photoHit) msg = "This overlaps the photo.";
    else if (textHit) msg = "This overlaps the main text.";
    el.textContent = msg;
    el.hidden = !msg;
  }

  function announceMove(msg) {
    const live = $("bn-label-live");
    if (!live) return;
    live.textContent = "";
    clearTimeout(announceTimer);
    requestAnimationFrame(() => {
      live.textContent = msg;
      announceTimer = setTimeout(() => { live.textContent = ""; }, 1000);
    });
  }

  function resetDefaults() {
    cornerPreset = "bottom-right";
    cornerPos = null;
    photoPos = null;
    hookPos = null;
    postPos = null;
    textPos = null;
    $("bn-photo-size").value = "200";
    $("bn-hook-size").value = "100";
    $("bn-text-size").value = "100";
    resetPostSize();
    $("bn-post-bg-x").value = "50";
    $("bn-post-bg-y").value = "50";
    form.elements.background.value = "black";
    form.elements.mode.value = "followers";
    syncMode();
    updatePresetPressed();
  }

  function canvasPointFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (W / rect.width),
      y: (e.clientY - rect.top) * (H / rect.height)
    };
  }

  function render() {
    const s = read();
    const th = THEMES[s.theme];
    let ink = inkFor(s.background, th);
    preview.classList.toggle("is-light", s.background === "white");
    const followers = fmtFollowers(s.followers);
    const change = fmtChange(s.change);
    const pillText = (change + " " + s.period).trim();
    const isFollowers = s.mode === "followers";
    const isPost = s.mode === "post";
    const hasNum = isFollowers && s.showFollowers && followers !== "";
    const hasPill = isFollowers && s.showChange && change !== "";
    const hasWho = s.showWho && s.who !== "";
    const hasTag = s.showTagline && s.tagline !== "";
    const hasHook = s.showHook && s.hook !== "";
    const isList = s.mode === "list";
    const isGoals = s.mode === "goals";
    const hasKicker = !isFollowers && !isList && !isGoals && !isPost && s.mode !== "quote" && s.kicker !== "";
    const hasHeadline = !isFollowers && !isList && !isGoals && !isPost && s.headline !== "";
    const attrText = s.mode === "quote" ? formatAttr(s.attribution) : "";
    const hasAttr = attrText !== "";
    const listEntries = isList ? (s.listItems || []).map((t) => String(t || "").trim()).filter(Boolean).slice(0, 4) : [];
    const listTitle = isList ? s.listTitle : "";
    const hasList = isList && (listTitle !== "" || listEntries.length > 0);
    const goalEntries = isGoals ? collectGoals(s) : [];
    const goalsTitle = isGoals ? s.goalsTitle : "";
    const hasGoals = isGoals && (String(goalsTitle || "").trim() !== "" || goalEntries.length > 0);
    const cornerText = formatCorner(s);
    font(600, 22);
    const metrics = measureCornerMetrics(cornerText);
    const shape = (form.elements["photo-shape"] && form.elements["photo-shape"].value) || "rounded";
    const want = Math.max(140, Math.min(280, Number($("bn-photo-size").value) || 200));
    const pBox = photo ? layoutPhoto(want) : null;

    const X0 = 472, RIGHT = textRight(pBox, X0), MAXW = Math.max(200, RIGHT - X0);
    const ts = textScale();
    let numSize = Math.round(180 * ts), numW = 0, numAsc = 0, sc = ts, sideW = 0;
    const measureSide = (k) => {
      let w = 0;
      if (hasNum) { font(600, 48 * k); w = Math.max(w, width("followers")); }
      if (hasPill) { font(700, 30 * k); w = Math.max(w, width(pillText) + 52 * k); }
      return w;
    };
    if (hasNum) {
      for (numSize = Math.round(180 * ts); numSize >= Math.max(24, Math.round(56 * ts)); numSize -= 4) {
        font(900, numSize);
        if (hasLetterSpacing) ctx.letterSpacing = (-numSize * 0.03) + "px";
        numW = width(followers);
        numAsc = Math.max(ctx.measureText(followers).actualBoundingBoxAscent || 0, numSize * 0.66);
        if (hasLetterSpacing) ctx.letterSpacing = "0px";
        sc = Math.min(1, Math.max(0.45, numSize / 180));
        sideW = measureSide(sc);
        if (numW + (sideW ? 46 * sc + sideW : 0) <= MAXW) break;
      }
    } else if (hasPill) {
      sc = ts; sideW = measureSide(sc);
    }

    const weight = s.mode === "mission" ? 800 : 700;
    const maxHead = (s.mode === "mission" ? 80 : (s.mode === "quote" ? 76 : 72)) * ts;
    const minHead = Math.max(16, Math.round(28 * ts));
    let quoteSize = 0, quoteW = 0, quotePadTop = 0;
    let statement = null;
    let listBlock = null;
    let goalsBlock = null;
    if (hasList || hasGoals) {
      let reserved = 0;
      if (hasWho) reserved += Math.round(26 * ts);
      if (hasTag) reserved += Math.round(16 * ts);
      if (hasWho && hasTag) reserved += gapBefore("who", ts);
      if (hasWho || hasTag) reserved += gapBefore(hasList ? "list" : "goals", ts);
      const avail = Math.max(80, (SAFE.bottom - 86) - reserved);
      if (hasList) listBlock = fitList(listTitle, listEntries, MAXW, avail, ts);
      if (hasGoals) goalsBlock = fitGoals(goalsTitle, goalEntries, MAXW, avail, ts);
    }
    if (hasHeadline) {
      let textW = MAXW;
      if (s.mode === "quote") {
        quoteSize = Math.round(maxHead * 1.75);
        font(600, quoteSize);
        quoteW = width("\u201C") * 0.7;
        font(600, Math.round(maxHead * 1.15));
        textW = Math.max(160, MAXW - quoteW - width("\u201D") - 12);
      }
      statement = fitHeadline(s.headline, textW, 3, maxHead, minHead, weight);
      if (s.mode === "quote" && statement) {
        quoteSize = Math.round(statement.size * 1.75);
        const closeSize = Math.round(statement.size * 1.15);
        font(600, quoteSize);
        quoteW = width("\u201C") * 0.7;
        font(600, closeSize);
        const closeReserve = width("\u201D") + 12;
        const refit = fitHeadline(s.headline, Math.max(160, MAXW - quoteW - closeReserve), 3, maxHead, minHead, weight);
        if (refit) statement = refit;
        quotePadTop = Math.max(0, quoteSize * 0.22);
        statement.height += quotePadTop;
        statement.quotePadTop = quotePadTop;
        statement.quoteW = quoteW;
        statement.quoteSize = quoteSize;
        statement.closeSize = closeSize;
      }
    }

    const row1H = hasNum ? numAsc : (hasPill ? Math.round(56 * ts) : 0);
    const whoH = Math.round(26 * ts), tagH = Math.round(16 * ts), kickerH = Math.round(22 * ts), attrH = Math.round(24 * ts);
    const items = [];
    if (isFollowers) {
      if (row1H) items.push(["row", row1H]);
    } else if (isList) {
      if (hasList && listBlock) items.push(["list", listBlock.height]);
    } else if (isGoals) {
      if (hasGoals && goalsBlock) items.push(["goals", goalsBlock.height]);
    } else if (!isPost) {
      if (hasKicker) items.push(["kicker", kickerH]);
      if (hasHeadline && statement) items.push(["headline", statement.height]);
      if (hasAttr) items.push(["attr", attrH]);
    }
    if (hasWho) items.push(["who", whoH]);
    if (hasTag) items.push(["tag", tagH]);
    let total = 0;
    items.forEach(([k, h], i) => { total += h; if (i) total += gapBefore(items[i - 1][0], ts); });
    let top = Math.min(Math.max(295 - total / 2, 86), 430 - total);
    if (isPost && items.length) top = SAFE.bottom - total;
    const blockTop = top;
    let textWEst = 80;
    if (hasNum) textWEst = Math.max(textWEst, numW + (sideW ? 46 * sc + sideW : 0));
    else if (hasPill) textWEst = Math.max(textWEst, sideW);
    if (hasKicker) { font(600, Math.round(20 * ts)); textWEst = Math.max(textWEst, width(s.kicker)); }
    if (statement) {
      let extra = statement.quoteW || 0;
      if (s.mode === "quote") {
        font(600, statement.closeSize || statement.size);
        extra += width("\u201D") + 12;
      }
      textWEst = Math.max(textWEst, extra + statement.width);
    }
    if (hasAttr) { font(500, Math.round(22 * ts)); textWEst = Math.max(textWEst, width(attrText)); }
    if (listBlock) {
      if (listBlock.title) textWEst = Math.max(textWEst, listBlock.title.width);
      (listBlock.rows || []).forEach((row) => {
        textWEst = Math.max(textWEst, listBlock.markerR * 2 + listBlock.markerGap + row.width);
      });
    }
    if (goalsBlock) {
      textWEst = Math.max(textWEst, goalsBlock.maxW || 0);
      if (goalsBlock.title) textWEst = Math.max(textWEst, goalsBlock.title.width);
      (goalsBlock.rows || []).forEach((row) => {
        textWEst = Math.max(textWEst, row.text.width);
        if (row.hasBar) textWEst = Math.max(textWEst, row.barW + row.endW);
      });
    }
    if (hasWho) {
      let size = Math.round(29 * ts), parts = parseBold(s.who), tw = 0;
      const measure = () => { tw = 0; parts.forEach((p) => { font(p.b ? 700 : 400, size); tw += width(p.t); }); return tw; };
      while (measure() > MAXW && size > Math.max(12, Math.round(16 * ts))) size -= 1;
      textWEst = Math.max(textWEst, tw);
    }
    if (hasTag) {
      const tagText = s.tagline.toUpperCase();
      let size = Math.round(22 * ts), sp = 2.6;
      font(600, size);
      while (spaced(tagText, sp) > MAXW && size > Math.max(10, Math.round(12 * ts))) { size -= 1; font(600, size); sp = Math.max(1, sp - 0.1); }
      textWEst = Math.max(textWEst, spaced(tagText, sp));
    }
    textWEst = Math.max(80, Math.min(MAXW, Math.ceil(textWEst)));
    let ox = X0, oy = blockTop;
    if (items.length && textPos) {
      const p = clampTextPos(textPos.x, textPos.y, textWEst, total);
      textPos = p;
      ox = p.x;
      oy = p.y;
    }
    const postImg = isPost ? activePostShot() : null;
    const postReserved = isPost && items.length ? blockTop - 16 : SAFE.bottom;
    const postBox = postImg ? layoutPostShot(postImg, pBox, postReserved) : null;
    const hasPostBg = isPost && postBg && postBg.bitmap;
    if (hasPostBg) ink = inkFor("black", th);

    const preLayout = {
      contentLeft: ox,
      taglineBottom: items.length ? oy + total : 360,
      content: items.length ? { left: ox, top: oy, right: ox + textWEst, bottom: oy + total } : null,
      photo: pBox
    };
    const corner = placeCorner(metrics, preLayout);

    drawBackground(th, ink);
    if (hasPostBg) {
      const bgp = postBgPos();
      drawPostBackdrop(postBg.bitmap, bgp.x, bgp.y);
    }
    ctx.textBaseline = "alphabetic";

    let rowCenter = null;
    let y = oy;
    const contentRect = items.length ? { left: ox, top: oy, right: ox, bottom: oy } : null;
    items.forEach(([k, h], i) => {
      if (i) y += gapBefore(items[i - 1][0], ts);
      const top_ = y, bottom = y + h;
      if (k === "kicker") {
        font(600, Math.round(20 * ts));
        ctx.save();
        ctx.fillStyle = ink.corner;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        const km = ctx.measureText(s.kicker);
        const base = top_ + (km.actualBoundingBoxAscent || 16);
        ctx.fillText(s.kicker, ox, base);
        ctx.restore();
        contentRect.right = Math.max(contentRect.right, ox + width(s.kicker));
        contentRect.bottom = Math.max(contentRect.bottom, bottom);
        if (rowCenter === null) rowCenter = top_ + h / 2;
      } else if (k === "headline") {
        const headTop = top_ + (statement.quotePadTop || 0);
        const textX = ox + (s.mode === "quote" ? (statement.quoteW || 0) : 0);
        if (s.mode === "quote") {
          ctx.save();
          font(600, statement.quoteSize);
          ctx.fillStyle = ink.corner;
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.shadowColor = "rgba(" + th.glow + ",.45)";
          ctx.shadowBlur = 18;
          const openBase = headTop + statement.ascent + statement.size * 0.1;
          ctx.fillText("\u201C", ox, openBase);
          ctx.restore();
        }
        ctx.save();
        font(statement.weight, statement.size);
        ctx.fillStyle = ink.number;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.shadowColor = "rgba(" + th.glow + ",.4)";
        ctx.shadowBlur = 20;
        statement.lines.forEach((line, li) => {
          ctx.fillText(line, textX, headTop + statement.ascent + li * statement.lh);
        });
        let lastW = 0;
        font(statement.weight, statement.size);
        lastW = width(statement.lines[statement.lines.length - 1]);
        if (s.mode === "quote") {
          const closeSize = statement.closeSize || Math.round(statement.size * 1.15);
          font(600, closeSize);
          ctx.fillStyle = ink.corner;
          ctx.shadowColor = "rgba(" + th.glow + ",.45)";
          ctx.shadowBlur = 14;
          const lastBase = headTop + statement.ascent + (statement.lines.length - 1) * statement.lh;
          const closeX = Math.min(textX + lastW + 8, SAFE.right - width("\u201D") - 2);
          ctx.fillText("\u201D", closeX, lastBase);
          contentRect.right = Math.max(contentRect.right, closeX + width("\u201D"));
        } else {
          contentRect.right = Math.max(contentRect.right, textX + statement.width);
        }
        ctx.restore();
        contentRect.bottom = Math.max(contentRect.bottom, bottom);
        rowCenter = headTop + statement.height / 2;
      } else if (k === "list") {
        let ly = top_;
        if (listBlock.title) {
          ctx.save();
          font(listBlock.title.weight, listBlock.title.size);
          ctx.fillStyle = ink.number;
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.shadowColor = "rgba(" + th.glow + ",.35)";
          ctx.shadowBlur = 16;
          listBlock.title.lines.forEach((line, li) => {
            ctx.fillText(line, ox, ly + listBlock.title.ascent + li * listBlock.title.lh);
          });
          ctx.restore();
          contentRect.right = Math.max(contentRect.right, ox + listBlock.title.width);
          ly += listBlock.title.height + listBlock.gapTitle;
        }
        listBlock.rows.forEach((row, ri) => {
          if (ri) ly += listBlock.gapItem;
          const cx = ox + listBlock.markerR;
          const cy = ly + Math.max(listBlock.markerR, row.ascent - row.size * 0.32);
          ctx.save();
          ctx.fillStyle = ink.corner;
          ctx.shadowColor = "rgba(" + th.glow + ",.45)";
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(cx, cy, listBlock.markerR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          const textX = ox + listBlock.markerR * 2 + listBlock.markerGap;
          ctx.save();
          font(row.weight, row.size);
          ctx.fillStyle = ink.number;
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          row.lines.forEach((line, li) => {
            ctx.fillText(line, textX, ly + row.ascent + li * row.lh);
          });
          ctx.restore();
          contentRect.right = Math.max(contentRect.right, textX + row.width);
          ly += row.height;
        });

        contentRect.bottom = Math.max(contentRect.bottom, bottom);
        if (rowCenter === null) rowCenter = top_ + h / 2;
      } else if (k === "goals") {
        let gy = top_;
        if (goalsBlock.title) {
          ctx.save();
          font(goalsBlock.title.weight, goalsBlock.title.size);
          ctx.fillStyle = ink.number;
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.shadowColor = "rgba(" + th.glow + ",.35)";
          ctx.shadowBlur = 16;
          goalsBlock.title.lines.forEach((line, li) => {
            ctx.fillText(line, ox, gy + goalsBlock.title.ascent + li * goalsBlock.title.lh);
          });
          ctx.restore();
          contentRect.right = Math.max(contentRect.right, ox + goalsBlock.title.width);
          gy += goalsBlock.title.height + goalsBlock.gapTitle;
        }
        goalsBlock.rows.forEach((row, ri) => {
          if (ri) gy += goalsBlock.gapItem;
          const fit = row.text;
          ctx.save();
          font(fit.weight, fit.size);
          ctx.fillStyle = ink.number;
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.shadowColor = "rgba(" + th.glow + ",.28)";
          ctx.shadowBlur = 12;
          fit.lines.forEach((line, li) => {
            ctx.fillText(line, ox, gy + fit.ascent + li * fit.lh);
          });
          ctx.restore();
          contentRect.right = Math.max(contentRect.right, ox + fit.width);
          let after = gy + fit.height;
          if (row.hasBar) {
            const barTop = after + row.gapTextBar;
            const mid = barTop + row.barRowH / 2;
            drawGoalBar(ox, mid - row.barH / 2, row.barW, row.barH, row.progress, ink.corner, ink.track);
            const pct = String(row.progress) + "%";
            font(600, row.pctSize);
            ctx.save();
            ctx.fillStyle = ink.tagline;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            const pctX = ox + row.barW + row.pctGap;
            ctx.fillText(pct, pctX, mid);
            ctx.restore();
            let end = pctX + width(pct);
            if (row.progress === 100) {
              const cx = end + row.checkGap;
              drawCheckMark(cx, mid, row.checkS, ink.corner);
              end = cx + row.checkS;
            }
            contentRect.right = Math.max(contentRect.right, end);
            after = barTop + row.barRowH;
          }
          contentRect.right = Math.max(contentRect.right, ox + (row.hasBar ? row.barW + row.endW : fit.width));
          gy = after;
        });
        contentRect.bottom = Math.max(contentRect.bottom, bottom);
        if (rowCenter === null) rowCenter = top_ + h / 2;
      } else if (k === "attr") {
        font(500, Math.round(22 * ts));
        ctx.save();
        ctx.fillStyle = ink.tagline;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        const am = ctx.measureText(attrText);
        ctx.fillText(attrText, ox, top_ + (am.actualBoundingBoxAscent || 18));
        ctx.restore();
        contentRect.right = Math.max(contentRect.right, ox + width(attrText));
        contentRect.bottom = Math.max(contentRect.bottom, bottom);
      } else if (k === "row") {
        rowCenter = top_ + h / 2;
        if (hasNum) {
          ctx.save();
          font(900, numSize);
          if (hasLetterSpacing) ctx.letterSpacing = (-numSize * 0.03) + "px";
          ctx.fillStyle = ink.number; ctx.textAlign = "left";
          ctx.shadowColor = "rgba(" + th.glow + ",.55)"; ctx.shadowBlur = 36;
          ctx.fillText(followers, ox, bottom);
          ctx.restore();
          const sx = ox + numW + 46 * sc;
          ctx.save();
          font(600, 48 * sc); ctx.fillStyle = ink.followers; ctx.textAlign = "left";
          let labelBase = bottom;
          let rowRight = sx;
          if (hasPill) {
            const ph = 56 * sc, pTop = bottom - 6 * sc - ph;
            const pw = drawPill(th, pillText, isNegative(change), sx, pTop, sc, ink);
            labelBase = pTop - 18 * sc;
            rowRight = sx + pw;
          }
          font(600, 48 * sc); ctx.fillStyle = ink.followers;
          ctx.fillText("followers", sx, labelBase);
          rowRight = Math.max(rowRight, sx + width("followers"));
          ctx.restore();
          contentRect.right = Math.max(contentRect.right, rowRight);
        } else {
          const pw = drawPill(th, pillText, isNegative(change), ox, top_, sc, ink);
          contentRect.right = Math.max(contentRect.right, ox + pw);
        }
        contentRect.bottom = Math.max(contentRect.bottom, bottom);
      } else if (k === "who") {
        let size = Math.round(29 * ts), parts = parseBold(s.who), total_ = 0;
        const measure = () => { total_ = 0; parts.forEach((p) => { font(p.b ? 700 : 400, size); total_ += width(p.t); }); return total_; };
        const whoMax = rowMaxW(top_, bottom, corner, MAXW, ox);
        while (measure() > whoMax && size > Math.max(12, Math.round(16 * ts))) size -= 1;
        let x = ox;
        ctx.save(); ctx.textAlign = "left";
        parts.forEach((p) => {
          font(p.b ? 700 : 400, size);
          ctx.fillStyle = p.b ? ink.whoBold : ink.who;
          ctx.fillText(p.t, x, bottom); x += width(p.t);
        });
        ctx.restore();
        contentRect.right = Math.max(contentRect.right, x);
        contentRect.bottom = Math.max(contentRect.bottom, bottom);
      } else if (k === "tag") {
        const text = s.tagline.toUpperCase();
        let size = Math.round(22 * ts), sp = 2.6;
        font(600, size);
        const tagMax = rowMaxW(top_, bottom, corner, MAXW, ox);
        while (spaced(text, sp) > tagMax && size > Math.max(10, Math.round(12 * ts))) { size -= 1; font(600, size); sp = Math.max(1, sp - 0.1); }
        ctx.save(); ctx.fillStyle = ink.tagline; ctx.textAlign = "left";
        drawSpaced(text, ox, bottom, sp);
        ctx.restore();
        contentRect.right = Math.max(contentRect.right, ox + spaced(text, sp));
        contentRect.bottom = Math.max(contentRect.bottom, bottom);
      }
      y += h;
    });

    if (hasHook) {
      const center = rowCenter !== null ? rowCenter : (items.length ? oy + total / 2 : (postBox ? (postBox.top + postBox.bottom) / 2 : 250));
      const placed = placeHook(s.hook, s.hookScale, X0, center);
      drawBubble(th, placed.hook, placed.cx, placed.cy);
      lastLayout.hook = placed.box;
    } else {
      lastLayout.hook = null;
    }

    if (postBox) drawPostShot(postImg, postBox);
    if (pBox) drawPhoto(th, photo.bitmap, pBox, shape);
    if (corner) drawCorner(ink, corner);

    lastLayout.content = contentRect;
    lastLayout.photo = pBox;
    lastLayout.post = postBox;
    lastLayout.taglineBottom = contentRect ? contentRect.bottom : 360;
    lastLayout.contentLeft = ox;
    lastLayout.corner = corner;

    const warnContent = unionRect(contentRect, postBox);
    setCornerWarn(overlaps(corner, pBox), overlaps(corner, warnContent));
    syncCornerSliders(corner);
    syncLabelHandle(corner);
    setPhotoWarn(overlaps(pBox, warnContent), overlaps(pBox, lastLayout.hook));
    syncPhotoSliders(pBox);
    syncPhotoHandle(pBox);
    setHookWarn(overlaps(lastLayout.hook, warnContent), overlaps(lastLayout.hook, pBox));
    syncHookSliders(lastLayout.hook);
    syncHookHandle(lastLayout.hook);
    setPostWarn(overlaps(postBox, contentRect), overlaps(postBox, lastLayout.hook), overlaps(postBox, pBox));
    syncPostSliders(postBox);
    syncPostHandle(postBox);
    setTextWarn(overlaps(contentRect, lastLayout.hook), overlaps(contentRect, pBox), overlaps(contentRect, postBox));
    syncTextSliders(contentRect);
    syncTextHandle(contentRect);

    const bits = [];
    if (hasKicker) bits.push(s.kicker);
    if (hasHeadline) bits.push(s.headline);
    if (hasAttr) bits.push(attrText);
    if (hasList) {
      if (listTitle) bits.push(listTitle);
      listEntries.forEach((t) => bits.push(t));
    }
    if (hasGoals) {
      if (String(goalsTitle || "").trim()) bits.push(String(goalsTitle).trim());
      goalEntries.forEach((g) => {
        bits.push(g.progress != null ? g.text + " " + g.progress + " percent" : g.text);
      });
    }
    if (hasNum) bits.push(followers + " followers");
    if (hasPill) bits.push(pillText);
    if (hasWho) bits.push(s.who.replace(/\*/g, ""));
    if (hasTag) bits.push(s.tagline);
    if (hasHook) bits.push("hook: " + s.hook);
    if (corner) bits.push(corner.text);
    if (pBox) bits.push(photoPos ? "photo" : "photo on the right");
    if (ts !== 1) bits.push("text size " + Math.round(ts * 100) + " percent");
    if (textPos) bits.push("moved text");
    if (postBox) bits.push(postShot ? "post screenshot" : "example post");
    if (hasPostBg) bits.push("background photo");
    if (s.background === "white" && !hasPostBg) bits.push("white background");
    const spoken = bits.join(". ").replace(/\.(?=\.)/g, "");
    canvas.setAttribute("aria-label", "Banner preview, 1500 by 500 pixels. " + (spoken || "Empty banner."));
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  }

  form.addEventListener("input", (e) => {
    const t = e.target;
    if (t && (t.id === "bn-corner-x" || t.id === "bn-corner-y") && !syncingSliders) {
      cornerPreset = "custom";
      cornerPos = { x: Number($("bn-corner-x").value), y: Number($("bn-corner-y").value) };
      updatePresetPressed();
    }
    if (t && (t.id === "bn-photo-x" || t.id === "bn-photo-y") && !syncingSliders) {
      photoPos = { x: Number($("bn-photo-x").value), y: Number($("bn-photo-y").value) };
    }
    if (t && (t.id === "bn-hook-x" || t.id === "bn-hook-y") && !syncingSliders) {
      hookPos = { x: Number($("bn-hook-x").value), y: Number($("bn-hook-y").value) };
    }
    if (t && (t.id === "bn-post-x" || t.id === "bn-post-y") && !syncingSliders) {
      postPos = { x: Number($("bn-post-x").value), y: Number($("bn-post-y").value) };
    }
    if (t && (t.id === "bn-text-x" || t.id === "bn-text-y") && !syncingSliders) {
      textPos = { x: Number($("bn-text-x").value), y: Number($("bn-text-y").value) };
    }
    if (t && (t.id === "bn-post-w" || t.id === "bn-post-height") && !syncingSliders && postKeepRatio()) {
      applyLockedSize(t.id === "bn-post-height" ? "h" : "w");
    }
    if (t && t.id === "bn-post-lock" && t.checked) applyLockedSize("w");
    if (t && t.id === "bn-headline") updateHeadlineCount();
    schedule();
  });
  form.addEventListener("change", (e) => {
    if (e.target && e.target.name === "mode") syncMode();
    if (e.target && e.target.name === "corner") syncCornerField({ focus: true });
    if (e.target && (e.target.id === "bn-corner-x" || e.target.id === "bn-corner-y")) {
      announceMove("Label moved.");
    }
    if (e.target && (e.target.id === "bn-photo-x" || e.target.id === "bn-photo-y")) {
      announceMove("Photo moved.");
    }
    if (e.target && (e.target.id === "bn-hook-x" || e.target.id === "bn-hook-y")) {
      announceMove("Speech bubble moved.");
    }
    if (e.target && (e.target.id === "bn-post-x" || e.target.id === "bn-post-y")) {
      announceMove("Post moved.");
    }
    if (e.target && (e.target.id === "bn-text-x" || e.target.id === "bn-text-y")) {
      announceMove("Main text moved.");
    }
  });
  form.addEventListener("submit", (e) => e.preventDefault());

  document.querySelectorAll(".bn-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      cornerPreset = btn.getAttribute("data-preset") || "bottom-right";
      cornerPos = null;
      updatePresetPressed();
      render();
      announceMove("Label moved to " + (PRESET_NAMES[cornerPreset] || cornerPreset) + ".");
    });
  });

  $("bn-corner-reset").addEventListener("click", () => {
    resetDefaults();
    render();
    announceMove("Label moved to bottom right.");
    say("Reset to the default label, photo, speech bubble and main text positions, bubble size, text size and black background.");
  });

  let drag = null;
  handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || handle.hidden) return;
    const pt = canvasPointFromEvent(e);
    const box = lastLayout.corner;
    if (!box) return;
    drag = { kind: "label", dx: pt.x - box.left, dy: pt.y - box.top };
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener("pointermove", (e) => {
    if (!handle.hasPointerCapture(e.pointerId) || !drag || drag.kind !== "label") return;
    handle.classList.add("is-dragging");
    const pt = canvasPointFromEvent(e);
    const box = lastLayout.corner;
    if (!box) return;
    cornerPreset = "custom";
    cornerPos = { x: pt.x - drag.dx, y: pt.y - drag.dy };
    updatePresetPressed();
    render();
  });
  handle.addEventListener("lostpointercapture", () => {
    handle.classList.remove("is-dragging");
    drag = null;
    if (lastLayout.corner) announceMove("Label moved.");
  });
  handle.addEventListener("keydown", (e) => {
    const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const dir = keys[e.key];
    if (!dir || handle.hidden) return;
    e.preventDefault();
    const box = lastLayout.corner;
    if (!box) return;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / W, rect.height / H);
    const step = (e.shiftKey ? 40 : 12) / Math.max(0.15, scale);
    cornerPreset = "custom";
    cornerPos = { x: box.left + dir[0] * step, y: box.top + dir[1] * step };
    updatePresetPressed();
    render();
    announceMove("Label moved.");
  });

  if (photoHandle) {
    photoHandle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || photoHandle.hidden) return;
      const pt = canvasPointFromEvent(e);
      const box = lastLayout.photo;
      if (!box) return;
      drag = { kind: "photo", dx: pt.x - box.left, dy: pt.y - box.top };
      photoHandle.setPointerCapture(e.pointerId);
    });
    photoHandle.addEventListener("pointermove", (e) => {
      if (!photoHandle.hasPointerCapture(e.pointerId) || !drag || drag.kind !== "photo") return;
      photoHandle.classList.add("is-dragging");
      const pt = canvasPointFromEvent(e);
      const box = lastLayout.photo;
      if (!box) return;
      photoPos = { x: pt.x - drag.dx, y: pt.y - drag.dy };
      render();
    });
    photoHandle.addEventListener("lostpointercapture", () => {
      photoHandle.classList.remove("is-dragging");
      drag = null;
      if (lastLayout.photo) announceMove("Photo moved.");
    });
    photoHandle.addEventListener("keydown", (e) => {
      const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const dir = keys[e.key];
      if (!dir || photoHandle.hidden) return;
      e.preventDefault();
      const box = lastLayout.photo;
      if (!box) return;
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / W, rect.height / H);
      const step = (e.shiftKey ? 40 : 12) / Math.max(0.15, scale);
      photoPos = { x: box.left + dir[0] * step, y: box.top + dir[1] * step };
      render();
      announceMove("Photo moved.");
    });
  }

  if (hookHandle) {
    hookHandle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || hookHandle.hidden) return;
      const pt = canvasPointFromEvent(e);
      const box = lastLayout.hook;
      if (!box) return;
      drag = { kind: "hook", dx: pt.x - box.left, dy: pt.y - box.top };
      hookHandle.setPointerCapture(e.pointerId);
    });
    hookHandle.addEventListener("pointermove", (e) => {
      if (!hookHandle.hasPointerCapture(e.pointerId) || !drag || drag.kind !== "hook") return;
      hookHandle.classList.add("is-dragging");
      const pt = canvasPointFromEvent(e);
      const box = lastLayout.hook;
      if (!box) return;
      hookPos = { x: pt.x - drag.dx, y: pt.y - drag.dy };
      render();
    });
    hookHandle.addEventListener("lostpointercapture", () => {
      hookHandle.classList.remove("is-dragging");
      drag = null;
      if (lastLayout.hook) announceMove("Speech bubble moved.");
    });
    hookHandle.addEventListener("keydown", (e) => {
      const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const dir = keys[e.key];
      if (!dir || hookHandle.hidden) return;
      e.preventDefault();
      const box = lastLayout.hook;
      if (!box) return;
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / W, rect.height / H);
      const step = (e.shiftKey ? 40 : 12) / Math.max(0.15, scale);
      hookPos = { x: box.left + dir[0] * step, y: box.top + dir[1] * step };
      render();
      announceMove("Speech bubble moved.");
    });
  }

  if (postHandle) {
    postHandle.addEventListener("pointerdown", (e) => {
      if (e.button != null && e.button !== 0) return;
      const box = lastLayout.post;
      if (!box) return;
      e.preventDefault();
      postHandle.focus();
      postHandle.classList.add("is-dragging");
      const pt = canvasPointFromEvent(e);
      drag = { kind: "post", pointerId: e.pointerId, dx: pt.x - box.left, dy: pt.y - box.top };
      postHandle.setPointerCapture(e.pointerId);
    });
    postHandle.addEventListener("pointermove", (e) => {
      if (!postHandle.hasPointerCapture(e.pointerId) || !drag || drag.kind !== "post") return;
      e.preventDefault();
      const box = lastLayout.post;
      if (!box) return;
      const pt = canvasPointFromEvent(e);
      postPos = { x: pt.x - drag.dx, y: pt.y - drag.dy };
      render();
    });
    const endPostDrag = (e) => {
      if (drag && drag.kind === "post") {
        postHandle.classList.remove("is-dragging");
        drag = null;
        if (lastLayout.post) announceMove("Post moved.");
      }
    };
    postHandle.addEventListener("pointerup", endPostDrag);
    postHandle.addEventListener("pointercancel", endPostDrag);
    postHandle.addEventListener("lostpointercapture", endPostDrag);
    postHandle.addEventListener("keydown", (e) => {
      const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const dir = keys[e.key];
      if (!dir || postHandle.hidden) return;
      e.preventDefault();
      const box = lastLayout.post;
      if (!box) return;
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / W, rect.height / H);
      const step = (e.shiftKey ? 40 : 12) / Math.max(0.15, scale);
      postPos = { x: box.left + dir[0] * step, y: box.top + dir[1] * step };
      render();
      announceMove("Post moved.");
    });
  }

  if (textHandle) {
    textHandle.addEventListener("pointerdown", (e) => {
      if (e.button != null && e.button !== 0) return;
      const box = lastLayout.content;
      if (!box) return;
      e.preventDefault();
      textHandle.focus();
      textHandle.classList.add("is-dragging");
      const pt = canvasPointFromEvent(e);
      drag = { kind: "text", pointerId: e.pointerId, dx: pt.x - box.left, dy: pt.y - box.top };
      textHandle.setPointerCapture(e.pointerId);
    });
    textHandle.addEventListener("pointermove", (e) => {
      if (!textHandle.hasPointerCapture(e.pointerId) || !drag || drag.kind !== "text") return;
      e.preventDefault();
      const box = lastLayout.content;
      if (!box) return;
      const pt = canvasPointFromEvent(e);
      textPos = { x: pt.x - drag.dx, y: pt.y - drag.dy };
      render();
    });
    const endTextDrag = () => {
      if (drag && drag.kind === "text") {
        textHandle.classList.remove("is-dragging");
        drag = null;
        if (lastLayout.content) announceMove("Main text moved.");
      }
    };
    textHandle.addEventListener("pointerup", endTextDrag);
    textHandle.addEventListener("pointercancel", endTextDrag);
    textHandle.addEventListener("lostpointercapture", endTextDrag);
    textHandle.addEventListener("keydown", (e) => {
      const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const dir = keys[e.key];
      if (!dir || textHandle.hidden) return;
      e.preventDefault();
      const box = lastLayout.content;
      if (!box) return;
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / W, rect.height / H);
      const step = (e.shiftKey ? 40 : 12) / Math.max(0.15, scale);
      textPos = { x: box.left + dir[0] * step, y: box.top + dir[1] * step };
      render();
      announceMove("Main text moved.");
    });
  }

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      if (lastLayout.corner) syncLabelHandle(lastLayout.corner);
      if (lastLayout.photo) syncPhotoHandle(lastLayout.photo);
      if (lastLayout.hook) syncHookHandle(lastLayout.hook);
      if (lastLayout.post) syncPostHandle(lastLayout.post);
      if (lastLayout.content) syncTextHandle(lastLayout.content);
    }).observe(preview);
  }

  $("bn-example").addEventListener("click", () => {
    const current = (form.elements.mode && form.elements.mode.value) || "followers";
    clearPhoto(); resetPhotoControls(); clearPostMedia(); resetPostControls();
    postExampleOff = false;
    resetDefaults();
    write(MODE_EXAMPLES[current] || EXAMPLE);
    if (current === "post") ensureExamplePost();
    render();
    say(current === "followers" ? "Loaded Willem’s example." : "Loaded the example for this banner type.");
  });
  $("bn-clear").addEventListener("click", () => {
    clearPhoto(); resetPhotoControls(); clearPostMedia(); resetPostControls();
    postExampleOff = true;
    resetDefaults();
    write({ ...EXAMPLE, followers: "", change: "", hook: "", who: "", tagline: "", corner: "none", cornerText: "", headline: "", kicker: "", attribution: "", listTitle: "", listItems: ["", "", "", ""], goalsTitle: "", goalsItems: ["", "", "", ""], goalsProgress: ["", "", "", ""] });
    render(); $("bn-followers").focus(); say("Cleared. Type your own values.");
  });

  $("bn-zone-toggle").addEventListener("change", (e) => { zone.toggleAttribute("hidden", !e.target.checked); });

  function say(msg) { status.textContent = ""; requestAnimationFrame(() => { status.textContent = msg; }); }

  function resetPhotoControls() {
    form.elements["photo-shape"].value = "rounded";
    $("bn-photo-size").value = "200";
    photoPos = null;
  }

  function clearPhoto(msg) {
    if (photo && photo.bitmap && typeof photo.bitmap.close === "function") {
      try { photo.bitmap.close(); } catch (e) {}
    }
    photo = null;
    photoPos = null;
    $("bn-photo").value = "";
    $("bn-photo-opts").hidden = true;
    $("bn-photo-remove").hidden = true;
    $("bn-photo-name").hidden = true;
    $("bn-photo-name").textContent = "";
    if (msg) say(msg);
  }

  function decodeWithReader(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("read"));
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("decode"));
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function loadPhoto(file) {
    if (!file) return;
    const name = file.name || "photo";
    const type = (file.type || "").toLowerCase();
    const heic = type.includes("heic") || type.includes("heif") || /\.hei[cf]$/i.test(name);
    if (file.size > 20 * 1024 * 1024) { say("That file is too large. Try a smaller photo."); return; }
    try {
      let bmp = null;
      if (typeof createImageBitmap === "function") {
        try { bmp = await createImageBitmap(file); } catch (e) { bmp = null; }
      }
      if (!bmp) bmp = await decodeWithReader(file);
      if (photo && photo.bitmap && typeof photo.bitmap.close === "function") {
        try { photo.bitmap.close(); } catch (e) {}
      }
      photo = { bitmap: bmp, name };
      $("bn-photo-opts").hidden = false;
      $("bn-photo-remove").hidden = false;
      $("bn-photo-name").hidden = false;
      $("bn-photo-name").textContent = "Using “" + name + "”.";
      render();
      say("Photo added. It stays in your browser.");
    } catch (err) {
      say(heic
        ? "This browser could not read the HEIC photo. Try a PNG, JPG or WebP."
        : "That file could not be read. Try a PNG, JPG or WebP.");
    }
  }

  $("bn-photo").addEventListener("change", (e) => { loadPhoto(e.target.files && e.target.files[0]); });
  $("bn-photo-remove").addEventListener("click", () => { clearPhoto("Photo removed."); render(); });

  function closeBitmap(obj) {
    if (obj && obj.bitmap && typeof obj.bitmap.close === "function") {
      try { obj.bitmap.close(); } catch (e) {}
    }
  }

  function syncPostShotUi() {
    const user = !!(postShot && postShot.bitmap);
    const example = !user && !postExampleOff && !!postExample;
    const has = user || example;
    $("bn-post-opts").hidden = !has;
    $("bn-post-remove").hidden = !user;
    $("bn-post-name").hidden = !has;
    $("bn-post-name").textContent = user
      ? "Using “" + postShot.name + "”."
      : (example ? "Using an example post. Upload your own screenshot to replace it." : "");
  }

  function syncPostBgUi() {
    const has = !!(postBg && postBg.bitmap);
    $("bn-post-bg-opts").hidden = !has;
    $("bn-post-bg-remove").hidden = !has;
    $("bn-post-bg-name").hidden = !has;
    $("bn-post-bg-name").textContent = has ? "Using “" + postBg.name + "” behind the post." : "";
  }

  function resetPostSize() {
    const lock = $("bn-post-lock");
    if (lock) lock.checked = true;
    $("bn-post-w").value = String(POST_W_DEFAULT);
    applyLockedSize("w");
  }

  function resetPostControls() {
    postPos = null;
    resetPostSize();
    $("bn-post-bg-x").value = "50";
    $("bn-post-bg-y").value = "50";
  }

  function clearPostShot(msg) {
    closeBitmap(postShot);
    postShot = null;
    postPos = null;
    postExampleOff = true;
    $("bn-post-file").value = "";
    syncPostShotUi();
    if (msg) say(msg);
  }

  function clearPostBg(msg) {
    closeBitmap(postBg);
    postBg = null;
    $("bn-post-bg").value = "";
    syncPostBgUi();
    if (msg) say(msg);
  }

  function clearPostMedia() {
    closeBitmap(postShot);
    closeBitmap(postBg);
    postShot = null;
    postBg = null;
    postPos = null;
    $("bn-post-file").value = "";
    $("bn-post-bg").value = "";
    syncPostShotUi();
    syncPostBgUi();
  }

  function ensureExamplePost() {
    if (postShot && postShot.bitmap) { syncPostShotUi(); if (postKeepRatio()) applyLockedSize("w"); return; }
    if (postExampleOff) { syncPostShotUi(); return; }
    if (postExample) { syncPostShotUi(); if (postKeepRatio()) applyLockedSize("w"); render(); return; }
    if (postExampleLoading) return;
    postExampleLoading = true;
    const img = new Image();
    img.onload = () => {
      postExample = img;
      postExampleLoading = false;
      syncPostShotUi();
      if (postKeepRatio()) applyLockedSize("w");
      render();
    };
    img.onerror = () => { postExampleLoading = false; };
    img.src = "/banner/example-post.png";
  }

  async function loadLocalImage(file, kind) {
    if (!file) return null;
    const name = file.name || kind;
    const type = (file.type || "").toLowerCase();
    const heic = type.includes("heic") || type.includes("heif") || /\.hei[cf]$/i.test(name);
    if (file.size > 20 * 1024 * 1024) { say("That file is too large. Try a smaller image."); return null; }
    try {
      let bmp = null;
      if (typeof createImageBitmap === "function") {
        try { bmp = await createImageBitmap(file); } catch (e) { bmp = null; }
      }
      if (!bmp) bmp = await decodeWithReader(file);
      return { bitmap: bmp, name };
    } catch (err) {
      say(heic
        ? "This browser could not read the HEIC image. Try a PNG, JPG or WebP."
        : "That file could not be read. Try a PNG, JPG or WebP.");
      return null;
    }
  }

  $("bn-post-file").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    const loaded = await loadLocalImage(file, "screenshot");
    if (!loaded) return;
    closeBitmap(postShot);
    postShot = loaded;
    postExampleOff = false;
    postPos = null;
    syncPostShotUi();
    if (postKeepRatio()) applyLockedSize("w");
    render();
    say("Screenshot added. It stays in your browser.");
  });
  $("bn-post-remove").addEventListener("click", () => { clearPostShot("Screenshot removed."); render(); });
  $("bn-post-bg").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    const loaded = await loadLocalImage(file, "background");
    if (!loaded) return;
    closeBitmap(postBg);
    postBg = loaded;
    syncPostBgUi();
    render();
    say("Background photo added. It stays in your browser.");
  });
  $("bn-post-bg-remove").addEventListener("click", () => { clearPostBg("Background photo removed."); render(); });

  $("bn-download").addEventListener("click", () => {
    render();
    canvas.toBlob((blob) => {
      if (!blob) { say("Sorry, your browser could not create the PNG."); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "x-banner.png";
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      say("Downloaded x-banner.png, " + W + " by " + H + " pixels.");
    }, "image/png");
  });

  write(EXAMPLE);
  render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
  window.__bannerRender = render;
})();

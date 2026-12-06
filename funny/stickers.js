/* Funny: original SVG stickers drawn for this site (no third-party artwork). Each has a viewBox size, a group and a name. */
window.FunnySVG = (function () {
  "use strict";
  var M = "#3b2416", M2 = "#6a4529"; /* moustache browns */
  function mirror(id) { return '<use href="#' + id + '" transform="translate(%W% 0) scale(-1 1)"/>'; }
  function mo(w, h, half, extra) { /* a left half drawn once, mirrored for the right half */
    return { w: w, h: h, svg: '<defs><g id="h">' + half + '</g></defs><use href="#h"/>' + mirror("h").replace("%W%", w) + (extra || "") };
  }
  var list = [
    /* ---- moustaches ---- */
    { id: "handlebar", group: "Moustaches", name: "Handlebar moustache", ...mo(200, 80,
      '<path d="M100 36 C90 22 70 20 52 28 C38 34 30 46 20 46 C10 46 6 36 12 30 C16 26 22 28 21 33 C20 36 17 36 17 38 C26 40 36 30 50 22 C68 12 92 12 100 24 Z" fill="' + M + '"/><path d="M98 30 C84 22 66 24 52 32" stroke="' + M2 + '" stroke-width="3" fill="none" stroke-linecap="round"/>') },
    { id: "walrus", group: "Moustaches", name: "Walrus moustache", ...mo(200, 90,
      '<path d="M100 14 C84 8 56 12 36 28 C22 40 14 60 16 80 C26 74 34 62 48 58 C66 54 88 58 100 50 Z" fill="' + M + '"/><path d="M90 24 C70 22 50 32 38 48 M92 34 C74 34 58 42 46 54" stroke="' + M2 + '" stroke-width="3" fill="none" stroke-linecap="round"/>') },
    { id: "pencil", group: "Moustaches", name: "Pencil moustache", ...mo(200, 40,
      '<path d="M100 14 C84 8 56 8 20 22 C18 24 18 26 20 27 C52 20 82 22 100 28 Z" fill="' + M + '"/>') },
    { id: "chevron", group: "Moustaches", name: "Curly moustache", ...mo(200, 80,
      '<path d="M100 22 C88 8 62 8 42 22 C30 30 18 28 10 18 C14 44 38 54 58 46 C74 40 90 40 100 40 Z" fill="' + M + '"/><path d="M96 24 C80 16 62 18 48 28" stroke="' + M2 + '" stroke-width="3" fill="none" stroke-linecap="round"/>') },
    /* ---- glasses ---- */
    { id: "round", group: "Glasses", name: "Round glasses", w: 240, h: 100, svg:
      '<g fill="rgba(190,225,255,.28)" stroke="#222" stroke-width="7"><circle cx="62" cy="50" r="38"/><circle cx="178" cy="50" r="38"/></g><path d="M100 46 C112 36 128 36 140 46" fill="none" stroke="#222" stroke-width="7" stroke-linecap="round"/><path d="M24 44 L4 36 M216 44 L236 36" stroke="#222" stroke-width="7" stroke-linecap="round"/><path d="M40 34 C46 28 54 26 60 28" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/><path d="M156 34 C162 28 170 26 176 28" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>' },
    { id: "sun", group: "Glasses", name: "Sunglasses", w: 240, h: 100, svg:
      '<path d="M4 30 L236 30" stroke="#111" stroke-width="10" stroke-linecap="round"/><path d="M12 30 C12 58 30 82 60 82 C86 82 100 62 100 36 L100 30 L12 30 Z M228 30 C228 58 210 82 180 82 C154 82 140 62 140 36 L140 30 L228 30 Z" fill="#111"/><path d="M100 38 C112 28 128 28 140 38" fill="none" stroke="#111" stroke-width="9" stroke-linecap="round"/><path d="M28 40 L52 40 L30 62 Z" fill="#fff" opacity=".35"/><path d="M156 40 L180 40 L158 62 Z" fill="#fff" opacity=".35"/>' },
    { id: "nerd", group: "Glasses", name: "Square glasses", w: 240, h: 100, svg:
      '<g fill="rgba(255,255,255,.25)" stroke="#1d3557" stroke-width="9" stroke-linejoin="round"><rect x="14" y="20" width="94" height="64" rx="14"/><rect x="132" y="20" width="94" height="64" rx="14"/></g><path d="M108 44 L132 44" stroke="#1d3557" stroke-width="9" stroke-linecap="round"/><path d="M14 36 L2 32 M226 36 L238 32" stroke="#1d3557" stroke-width="8" stroke-linecap="round"/><path d="M96 70 L70 70" stroke="#fff" stroke-width="3" opacity="0"/>' },
    { id: "heart", group: "Glasses", name: "Heart glasses", w: 240, h: 100, svg:
      '<g fill="#ff4d79" stroke="#a3153f" stroke-width="6" stroke-linejoin="round"><path id="hg" d="M62 82 C20 56 10 40 10 30 C10 14 24 8 36 10 C48 12 58 22 62 30 C66 22 76 12 88 10 C100 8 114 14 114 30 C114 40 104 56 62 82 Z"/><path d="M178 82 C136 56 126 40 126 30 C126 14 140 8 152 10 C164 12 174 22 178 30 C182 22 192 12 204 10 C216 8 230 14 230 30 C230 40 220 56 178 82 Z"/></g><path d="M114 30 C120 24 120 24 126 30" stroke="#a3153f" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M26 28 C28 22 34 20 40 22" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>' },
    /* ---- hats ---- */
    { id: "tophat", group: "Hats", name: "Top hat", w: 200, h: 170, svg:
      '<ellipse cx="100" cy="146" rx="94" ry="20" fill="#16161a"/><path d="M42 146 L50 24 C50 12 150 12 150 24 L158 146 C130 160 70 160 42 146 Z" fill="#1f1f25"/><ellipse cx="100" cy="24" rx="50" ry="12" fill="#2c2c34"/><path d="M45 122 C70 136 130 136 155 122 L156 140 C130 154 70 154 44 140 Z" fill="#c0262d"/><path d="M60 40 L64 110" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".14"/>' },
    { id: "cowboy", group: "Hats", name: "Cowboy hat", w: 240, h: 140, svg:
      '<path d="M4 84 C20 98 60 104 120 104 C180 104 220 98 236 84 C226 94 214 80 206 66 C200 80 160 88 120 88 C80 88 40 80 34 66 C26 80 14 94 4 84 Z" fill="#8a5a2b"/><path d="M62 78 C58 30 76 10 100 18 C110 22 116 28 120 24 C124 28 130 22 140 18 C164 10 182 30 178 78 C160 86 80 86 62 78 Z" fill="#a06a35"/><path d="M62 70 C90 80 150 80 178 70 L178 80 C150 90 90 90 62 80 Z" fill="#5a3418"/><path d="M110 26 C116 36 124 36 130 26" stroke="#7a4a22" stroke-width="4" fill="none" stroke-linecap="round"/>' },
    { id: "party", group: "Hats", name: "Party hat", w: 140, h: 200, svg:
      '<path d="M70 14 L128 182 C100 196 40 196 12 182 Z" fill="#8e44ff"/><path d="M52 66 L96 66 L104 90 L44 90 Z M36 114 L112 114 L120 140 L28 140 Z" fill="#ffd23f"/><g fill="#ff4d79"><circle cx="70" cy="44" r="6"/><circle cx="52" cy="104" r="6"/><circle cx="92" cy="102" r="6"/><circle cx="40" cy="156" r="7"/><circle cx="84" cy="158" r="7"/><circle cx="112" cy="160" r="6"/></g><circle cx="70" cy="14" r="14" fill="#ff4d79"/><path d="M12 182 C40 196 100 196 128 182" fill="none" stroke="#ffd23f" stroke-width="8"/>' },
    { id: "crown", group: "Hats", name: "Crown", w: 200, h: 130, svg:
      '<path d="M16 112 L10 28 L56 66 L100 12 L144 66 L190 28 L184 112 Z" fill="#ffc933" stroke="#c88a00" stroke-width="6" stroke-linejoin="round"/><rect x="16" y="98" width="168" height="22" rx="4" fill="#f2a900" stroke="#c88a00" stroke-width="5"/><circle cx="100" cy="64" r="11" fill="#e0245e"/><circle cx="52" cy="82" r="8" fill="#2f80ed"/><circle cx="148" cy="82" r="8" fill="#2f80ed"/><circle cx="10" cy="26" r="7" fill="#fff4c2" stroke="#c88a00" stroke-width="3"/><circle cx="190" cy="26" r="7" fill="#fff4c2" stroke="#c88a00" stroke-width="3"/><circle cx="100" cy="12" r="7" fill="#fff4c2" stroke="#c88a00" stroke-width="3"/>' },
    { id: "santa", group: "Hats", name: "Santa hat", w: 220, h: 170, svg:
      '<path d="M22 130 C20 60 70 14 130 22 C170 28 196 60 206 100 C190 84 168 78 150 82 C124 86 100 110 100 130 Z" fill="#d62828"/><path d="M12 128 C12 112 30 104 56 104 L186 112 C206 114 210 138 188 144 L38 150 C18 150 12 140 12 128 Z" fill="#fff"/><circle cx="206" cy="102" r="20" fill="#fff"/><path d="M60 40 C80 28 104 26 124 30" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".25"/>' },
    /* ---- more ---- */
    { id: "nose", group: "Face and fun", name: "Clown nose", w: 100, h: 100, svg:
      '<circle cx="50" cy="52" r="42" fill="#e5242e"/><circle cx="50" cy="52" r="42" fill="none" stroke="#a31219" stroke-width="4"/><ellipse cx="36" cy="34" rx="12" ry="8" fill="#fff" opacity=".6" transform="rotate(-30 36 34)"/>' },
    { id: "brows", group: "Face and fun", name: "Big eyebrows", w: 240, h: 60, svg:
      '<path d="M8 40 C22 12 70 8 106 30 C80 22 40 24 12 48 Z" fill="#3b2416"/><path d="M232 40 C218 12 170 8 134 30 C160 22 200 24 228 48 Z" fill="#3b2416"/><path d="M24 30 C46 20 74 20 96 30 M144 30 C166 20 194 20 216 30" stroke="#6a4529" stroke-width="3" fill="none" stroke-linecap="round"/>' },
    { id: "bowtie", group: "Face and fun", name: "Bow tie", w: 180, h: 100, svg:
      '<path d="M90 50 L14 12 C4 10 4 90 14 88 Z" fill="#c0262d"/><path d="M90 50 L166 12 C176 10 176 90 166 88 Z" fill="#c0262d"/><path d="M40 28 L40 72 M60 36 L60 64 M140 28 L140 72 M120 36 L120 64" stroke="#8d1218" stroke-width="3" stroke-linecap="round"/><rect x="74" y="30" width="32" height="40" rx="9" fill="#e03a41" stroke="#8d1218" stroke-width="3"/>' },
    { id: "halo", group: "Face and fun", name: "Halo", w: 200, h: 60, svg:
      '<ellipse cx="100" cy="30" rx="84" ry="18" fill="none" stroke="#c88a00" stroke-width="14"/><ellipse cx="100" cy="30" rx="84" ry="18" fill="none" stroke="#ffd84d" stroke-width="9"/>' },
    { id: "horns", group: "Face and fun", name: "Devil horns", w: 240, h: 110, svg:
      '<path d="M26 100 C6 70 12 30 30 6 C34 36 50 52 64 62 Z" fill="#d62828" stroke="#8d1218" stroke-width="4" stroke-linejoin="round"/><path d="M214 100 C234 70 228 30 210 6 C206 36 190 52 176 62 Z" fill="#d62828" stroke="#8d1218" stroke-width="4" stroke-linejoin="round"/><path d="M20 100 C80 66 160 66 220 100" fill="none" stroke="#8d1218" stroke-width="8" stroke-linecap="round"/>' },
    { id: "star", group: "Face and fun", name: "Star", w: 100, h: 100, svg:
      '<path d="M50 6 L62 36 L94 38 L69 58 L77 90 L50 72 L23 90 L31 58 L6 38 L38 36 Z" fill="#ffd23f" stroke="#e29d00" stroke-width="5" stroke-linejoin="round"/>' },
    { id: "hearts", group: "Face and fun", name: "Heart", w: 100, h: 100, svg:
      '<path d="M50 90 C14 64 6 46 6 32 C6 16 20 8 32 10 C42 12 48 20 50 26 C52 20 58 12 68 10 C80 8 94 16 94 32 C94 46 86 64 50 90 Z" fill="#ff3d6e" stroke="#b3123e" stroke-width="5" stroke-linejoin="round"/><path d="M24 30 C26 24 32 22 38 24" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>' }
  ];
  list.forEach(function (s) {
    s.svg = s.svg.replace(/%W%/g, s.w);
    s.uri = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s.w + " " + s.h + '" width="' + s.w * 3 + '" height="' + s.h * 3 + '">' + s.svg + "</svg>");
  });
  return list;
})();

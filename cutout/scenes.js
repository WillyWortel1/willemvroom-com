/* Background Remover scenes: drawn in the browser, on demand. No image files, no CDN, no people, brands or logos. */
(function () {
  "use strict";
  var LIST = [
    { id: "studio", name: "Soft studio" },
    { id: "office", name: "Blurred office" },
    { id: "sky", name: "Sky" },
    { id: "beach", name: "Beach" },
    { id: "city", name: "City night" },
    { id: "nature", name: "Nature" },
    { id: "abstract", name: "Abstract" },
    { id: "brick", name: "Brick wall" }
  ];
  var cache = Object.create(null);

  function seed(n) { var s = n % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function ell(c, x, y, w, h, fill) { c.beginPath(); c.ellipse(x, y, w, h, 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); }
  function rr(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function vg(c, W, H, a) {
    var g = c.createRadialGradient(W / 2, H / 2, H * .2, W / 2, H / 2, H * .85);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0," + a + ")");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  function blur(src, r) {
    if (!r) return src;
    var c = document.createElement("canvas"); c.width = src.width; c.height = src.height;
    var x = c.getContext("2d");
    x.drawImage(src, 0, 0); /* opaque base, so the blur cannot leave transparent edges */
    if (typeof x.filter === "string") { x.filter = "blur(" + r + "px)"; x.drawImage(src, 0, 0); }
    return c;
  }
  function scratch(W, H, draw, r) {
    var c = document.createElement("canvas"); c.width = W; c.height = H; draw(c.getContext("2d")); return blur(c, r);
  }

  var makers = {
    studio: function (c, W, H) {
      var g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#f4f1ea"); g.addColorStop(.55, "#e7e1d6"); g.addColorStop(1, "#cfc6b8");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      var s = c.createRadialGradient(W / 2, H * .42, H * .05, W / 2, H * .55, H * .7);
      s.addColorStop(0, "rgba(255,255,255,.55)"); s.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = s; c.fillRect(0, 0, W, H);
      ell(c, W / 2, H * 1.05, W * .7, H * .28, "rgba(160,148,130,.28)");
      vg(c, W, H, .08);
    },
    office: function (c, W, H) {
      var t = scratch(W, H, function (x) {
        x.fillStyle = "#d8d2c8"; x.fillRect(0, 0, W, H);
        /* wall and a large window */
        x.fillStyle = "#cfc8bc"; x.fillRect(0, 0, W, H * .72);
        var wg = x.createLinearGradient(0, H * .08, 0, H * .62);
        wg.addColorStop(0, "#d7e7f5"); wg.addColorStop(1, "#f0f4f0");
        x.fillStyle = wg; x.fillRect(W * .08, H * .08, W * .84, H * .52);
        x.fillStyle = "rgba(255,255,255,.55)";
        for (var i = 0; i < 7; i++) x.fillRect(W * .08 + i * W * .12, H * .08, W * .012, H * .52);
        /* desk and a lamp glow */
        x.fillStyle = "#8a6a4b"; x.fillRect(0, H * .74, W, H * .26);
        x.fillStyle = "#b08960"; x.fillRect(0, H * .74, W, H * .03);
        ell(x, W * .82, H * .7, W * .12, H * .04, "rgba(255,220,140,.85)");
        ell(x, W * .18, H * .22, W * .06, H * .08, "rgba(255,255,255,.5)");
        x.fillStyle = "#9a9388"; rr(x, W * .7, H * .5, W * .18, H * .24, 8); x.fill();
      }, Math.max(16, W / 50));
      c.drawImage(t, 0, 0); vg(c, W, H, .1);
    },
    sky: function (c, W, H) {
      var g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#4f8fd0"); g.addColorStop(.45, "#8ec4ea"); g.addColorStop(1, "#d9eefb");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      var r = seed(11), i;
      for (i = 0; i < 9; i++) {
        var cx = r() * W, cy = r() * H * .62, rw = W * (.08 + r() * .22), rh = rw * (.32 + r() * .25);
        ell(c, cx, cy, rw, rh, "rgba(255,255,255," + (.35 + r() * .4) + ")");
        ell(c, cx + rw * .45, cy + rh * .1, rw * .7, rh * .85, "rgba(255,255,255," + (.2 + r() * .3) + ")");
      }
    },
    beach: function (c, W, H) {
      var sky = c.createLinearGradient(0, 0, 0, H * .48);
      sky.addColorStop(0, "#6eb1e0"); sky.addColorStop(1, "#ffe2b8");
      c.fillStyle = sky; c.fillRect(0, 0, W, H * .5);
      ell(c, W * .78, H * .22, W * .09, W * .09, "rgba(255,230,140,.95)");
      ell(c, W * .78, H * .22, W * .18, W * .18, "rgba(255,210,120,.28)");
      var sea = c.createLinearGradient(0, H * .48, 0, H * .7);
      sea.addColorStop(0, "#3a9bb8"); sea.addColorStop(.5, "#5eb3c9"); sea.addColorStop(1, "#d9c9a0");
      c.fillStyle = sea; c.fillRect(0, H * .48, W, H * .24);
      c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(0, H * .66, W, H * .012);
      var sand = c.createLinearGradient(0, H * .7, 0, H);
      sand.addColorStop(0, "#edd7a8"); sand.addColorStop(1, "#d4b77a");
      c.fillStyle = sand; c.fillRect(0, H * .7, W, H * .3);
    },
    city: function (c, W, H) {
      var t = scratch(W, H, function (x) {
        var g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#070716"); g.addColorStop(.45, "#1a1040"); g.addColorStop(1, "#0b1020");
        x.fillStyle = g; x.fillRect(0, 0, W, H);
        var r = seed(21);
        x.fillStyle = "#080814";
        var bx = 0;
        while (bx < W) {
          var bw = W * (.04 + r() * .1), bh = H * (.12 + r() * .32);
          x.fillRect(bx, H * .62 - bh, bw, bh + H * .4); bx += bw + W * .008;
        }
      }, Math.max(8, W / 90));
      c.drawImage(t, 0, 0);
      var r = seed(33), cols = ["rgba(255,180,80,.55)", "rgba(80,200,255,.45)", "rgba(255,90,140,.45)", "rgba(255,230,120,.5)", "rgba(140,120,255,.4)"];
      for (var i = 0; i < 70; i++) {
        var rr0 = (4 + r() * 18) * W / 800;
        ell(c, r() * W, H * (.2 + r() * .7), rr0, rr0, cols[i % cols.length]);
      }
      vg(c, W, H, .22);
    },
    nature: function (c, W, H) {
      var t = scratch(W, H, function (x) {
        var g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#c5d9a4"); g.addColorStop(.35, "#6fa16a"); g.addColorStop(1, "#1e3a24");
        x.fillStyle = g; x.fillRect(0, 0, W, H);
        var r = seed(47);
        for (var i = 0; i < 18; i++) {
          ell(x, r() * W, r() * H, W * (.08 + r() * .2), H * (.08 + r() * .18), i % 2 ? "rgba(30,80,40,.45)" : "rgba(180,210,90,.35)");
        }
        for (i = 0; i < 12; i++) ell(x, r() * W, r() * H * .7, W * .04, H * .05, "rgba(255,240,180,.28)");
      }, Math.max(18, W / 45));
      c.drawImage(t, 0, 0); vg(c, W, H, .12);
    },
    abstract: function (c, W, H) {
      var g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#f3ebe3"); g.addColorStop(1, "#e4d3c4");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      var shapes = [
        [W * .15, H * .2, W * .45, H * .55, "#d97b5b"],
        [W * .55, H * -.05, W * .55, H * .6, "#6b8cae"],
        [W * -.05, H * .55, W * .5, H * .55, "#c9a227"],
        [W * .5, H * .5, W * .55, H * .6, "#6f9a7a"],
        [W * .3, H * .35, W * .28, H * .28, "#e8cbb6"]
      ];
      shapes.forEach(function (s, i) {
        c.save(); c.globalAlpha = .55 + (i % 3) * .1; rr(c, s[0], s[1], s[2], s[3], Math.min(s[2], s[3]) * .5); c.fillStyle = s[4]; c.fill(); c.restore();
      });
    },
    brick: function (c, W, H) {
      var t = scratch(W, H, function (x) {
        x.fillStyle = "#cbb9a6"; x.fillRect(0, 0, W, H);
        var r = seed(61), rows = 14, rowH = H / rows, gap = Math.max(2, W / 400);
        for (var row = 0; row < rows + 1; row++) {
          var off = row % 2 ? .5 : 0, cols = 10, colW = W / cols;
          for (var col = -1; col < cols + 1; col++) {
            var shade = r();
            var R = 140 + shade * 50, G = 58 + shade * 30, B = 42 + shade * 20;
            x.fillStyle = "rgb(" + (R | 0) + "," + (G | 0) + "," + (B | 0) + ")";
            x.fillRect((col + off) * colW + gap, row * rowH + gap, colW - gap * 2, rowH - gap * 2);
          }
        }
      }, Math.max(2, W / 400));
      c.drawImage(t, 0, 0);
      var wash = c.createLinearGradient(0, 0, 0, H);
      wash.addColorStop(0, "rgba(255,255,255,.12)"); wash.addColorStop(1, "rgba(40,20,10,.18)");
      c.fillStyle = wash; c.fillRect(0, 0, W, H);
      vg(c, W, H, .14);
    }
  };

  function get(id, W, H) {
    W = Math.max(1, Math.round(W)); H = Math.max(1, Math.round(H));
    var k = id + "|" + W + "x" + H;
    if (cache[k]) return cache[k];
    if (!makers[id]) id = "studio";
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d"); x.imageSmoothingQuality = "high"; makers[id](x, W, H);
    cache[k] = c; return c;
  }

  window.CutoutScenes = { list: LIST, get: get };
})();

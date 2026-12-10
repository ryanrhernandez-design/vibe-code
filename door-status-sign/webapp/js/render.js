/* Draws each status as the 1-bit image the device will show, and paints the
 * product previews. Layout is in fractions of the display size, so the same
 * code serves the 800 x 480 e-paper, the prototype's 240 x 240 round screen
 * and the 280 x 280 screen planned for the final selector.
 */
(function (DS) {
  'use strict';

  const FAMILY = '"Barlow Condensed"';
  const FOOTER_POS = { cx: 0.5, cy: 0.775, w: 0.5, h: 0.092 };   // selector footer sprite, fractions of the screen
  const BADGE_POS = { w: 0.2, h: 0.075, bottom: 0.02 };          // sign low-battery badge

  let fontPromise = null;
  function ready() {
    if (!fontPromise) {
      fontPromise = (document.fonts && document.fonts.load)
        ? document.fonts.load('700 100px ' + FAMILY, 'AVAILABLE 0123').then(function (f) { return !!(f && f.length); }, function () { return false; })
        : Promise.resolve(false);
    }
    return fontPromise;
  }

  function font(px) { return '700 ' + px + 'px ' + FAMILY + ', "Arial Narrow", Arial, sans-serif'; }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function measure(ctx, text, px) {
    ctx.font = font(px);
    const m = ctx.measureText(text);
    const ink = (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight === undefined ? m.width : m.actualBoundingBoxRight);
    return { w: Math.max(m.width, ink), desc: Math.max(0, m.actualBoundingBoxDescent || 0) };
  }

  let capRatioCache = 0;
  function capRatio(ctx) {
    if (!capRatioCache) {
      ctx.font = font(200);
      const a = ctx.measureText('H').actualBoundingBoxAscent;
      capRatioCache = a > 0 ? a / 200 : 0.7;
    }
    return capRatioCache;
  }

  /* Stacks the main lines and an optional caption inside `box`, as large as
   * fits. Sizes are expressed as cap height (the height of a capital letter),
   * which is what the mechanical spec quotes. */
  function layout(ctx, mains, caption, box, rule) {
    const cr = capRatio(ctx);
    if (!mains.length && caption) { mains = [caption]; caption = ''; }
    function build(u) {
      const items = [];
      let y = 0, widest = 0;
      mains.forEach(function (text, i) {
        const px = u / cr;
        if (i > 0) y += rule.lineGap * u;
        y += u;
        items.push({ text: text, px: px, base: y });
        widest = Math.max(widest, measure(ctx, text, px).w);
      });
      if (caption) {
        let cu = Math.min(rule.captionMax, Math.max(rule.captionMin, rule.captionRatio * u));
        let px = cu / cr;
        const w = measure(ctx, caption, px).w;
        if (w > box.w) { px *= box.w / w; cu = px * cr; }
        y += Math.max(rule.captionGap * u, cu * 0.9) + cu;
        items.push({ text: caption, px: px, base: y });
      }
      return { items: items, h: y, w: widest };
    }
    if (!mains.length) return { items: [], h: 0, w: 0, cap: 0 };
    let lo = 2, hi = rule.capMax[Math.min(mains.length, rule.capMax.length) - 1];
    let best = build(lo);
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      const b = build(mid);
      if (b.w <= box.w && b.h <= box.h) { best = b; lo = mid; } else { hi = mid; }
    }
    let cap = lo;
    if (rule.scale < 1) { cap = lo * rule.scale; best = build(cap); }
    best.cap = cap;
    return best;
  }

  function drawBlock(ctx, block, box) {
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const top = box.y + (box.h - block.h) / 2;
    for (const it of block.items) {
      ctx.font = font(it.px);
      ctx.fillText(it.text, box.x + box.w / 2, top + it.base);
    }
  }

  // Thresholds a canvas to a 1-bit image: 1 = ink.
  function toBits(ctx, w, h) {
    const d = ctx.getImageData(0, 0, w, h).data;
    const img = DS.codec.newImage(w, h);
    const st = DS.codec.stride(w);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 < 128) img.data[y * st + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
    return img;
  }

  function blank(w, h) {
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    return ctx;
  }

  const cache = new Map();
  function cached(key, make) {
    if (cache.has(key)) return cache.get(key);
    if (cache.size > 300) cache.clear();
    const v = make();
    cache.set(key, v);
    return v;
  }

  // The sign's screen for one status. Also reports the cap height used.
  function signImage(status, w, h) {
    const lines = DS.model.signLines(status);
    const caption = DS.model.signCaption(status);
    const key = 'S' + w + 'x' + h + JSON.stringify([lines, caption, status.scale]);
    return cached(key, function () {
      const ctx = blank(w, h);
      const box = { x: 0.07 * w, y: 0.09 * h, w: 0.86 * w, h: 0.82 * h };
      const block = layout(ctx, lines, caption, box, {
        capMax: [0.34 * h, 0.306 * h, 0.2 * h], lineGap: 0.3,
        captionRatio: 0.28, captionMin: 0.05 * h, captionMax: 0.085 * h, captionGap: 0.36,
        scale: status.scale / 100,
      });
      drawBlock(ctx, block, box);
      const img = toBits(ctx, w, h);
      img.cap = block.cap;
      return img;
    });
  }

  // The selector's round screen for one status: text plus the position dots.
  function selectorImage(status, index, count, w, h) {
    const lines = DS.model.selectorLines(status);
    const key = 'R' + w + 'x' + h + JSON.stringify([lines, index, count]);
    return cached(key, function () {
      const ctx = blank(w, h);
      const box = { x: 0.14 * w, y: 0.27 * h, w: 0.72 * w, h: 0.4 * h };
      const block = layout(ctx, lines, '', box, {
        capMax: [0.2 * h, 0.155 * h, 0.1 * h], lineGap: 0.32,
        captionRatio: 0, captionMin: 0, captionMax: 0, captionGap: 0, scale: 1,
      });
      drawBlock(ctx, block, box);
      // position dots along the top arc, the current one larger
      const spread = Math.min(120, (count - 1) * 11) * Math.PI / 180;
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + (count > 1 ? (i / (count - 1) - 0.5) * spread : 0);
        const r = i === index ? 0.027 * w : 0.013 * w;
        ctx.beginPath();
        ctx.arc(w / 2 + Math.cos(a) * 0.425 * w, h / 2 + Math.sin(a) * 0.425 * h, r, 0, Math.PI * 2);
        ctx.fill();
      }
      return toBits(ctx, w, h);
    });
  }

  // Small footer images the selector draws under the text.
  function selectorSprite(id, w, h) {
    const sw = Math.round(FOOTER_POS.w * w), sh = Math.round(FOOTER_POS.h * h);
    return cached('F' + id + ':' + sw + 'x' + sh, function () {
      const ctx = blank(sw, sh);
      const text = { 1: 'ON THE DOOR', 2: 'SENDING', 3: 'NO LINK', 4: 'OUT OF SYNC' }[id] || '';
      const cap = sh * 0.56;
      const px = cap / capRatio(ctx);
      ctx.font = font(px);
      const tw = ctx.measureText(text).width;
      const mark = id === 1 ? cap * 1.25 : 0;
      const x0 = (sw - tw - mark) / 2;
      const base = (sh + cap) / 2;
      ctx.fillStyle = '#000';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(text, x0, base);
      if (id === 1) {                         // tick
        const x = x0 + tw + cap * 0.3;
        ctx.lineWidth = Math.max(2, cap * 0.2);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x, base - cap * 0.42);
        ctx.lineTo(x + cap * 0.3, base - cap * 0.08);
        ctx.lineTo(x + cap * 0.85, base - cap * 0.92);
        ctx.stroke();
      }
      return { id: id, w: sw, h: sh, img: toBits(ctx, sw, sh) };
    });
  }

  // Badge the sign draws at the bottom of its screen when its battery is low.
  function signSprite(id, w, h) {
    const sw = Math.round(BADGE_POS.w * w), sh = Math.round(BADGE_POS.h * h);
    return cached('B' + id + ':' + sw + 'x' + sh, function () {
      const ctx = blank(sw, sh);
      const cap = sh * 0.5;
      ctx.font = font(cap / capRatio(ctx));
      ctx.fillStyle = '#000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('LOW BATTERY', sw / 2, (sh + cap) / 2);
      return { id: id, w: sw, h: sh, img: toBits(ctx, sw, sh) };
    });
  }

  // Returns a copy of `img` with `sprite` drawn centred at (cx, cy).
  function overlay(img, sprite, cx, cy) {
    const out = { w: img.w, h: img.h, data: img.data.slice() };
    const x0 = Math.round(cx - sprite.w / 2), y0 = Math.round(cy - sprite.h / 2);
    for (let y = 0; y < sprite.h; y++) {
      for (let x = 0; x < sprite.w; x++) {
        const X = x0 + x, Y = y0 + y;
        if (X < 0 || Y < 0 || X >= out.w || Y >= out.h) continue;
        DS.codec.setPixel(out, X, Y, DS.codec.getPixel(sprite, x, y));
      }
    }
    return out;
  }

  // Paints a 1-bit image into a canvas using two colours.
  function paintBits(img, ink, paper) {
    const c = makeCanvas(img.w, img.h);
    const ctx = c.getContext('2d');
    const id = ctx.createImageData(img.w, img.h);
    const st = DS.codec.stride(img.w);
    for (let y = 0; y < img.h; y++) {
      for (let x = 0; x < img.w; x++) {
        const on = (img.data[y * st + (x >> 3)] >> (7 - (x & 7))) & 1;
        const col = on ? ink : paper;
        const i = (y * img.w + x) * 4;
        id.data[i] = col[0]; id.data[i + 1] = col[1]; id.data[i + 2] = col[2]; id.data[i + 3] = 255;
      }
    }
    ctx.putImageData(id, 0, 0);
    return c;
  }

  // How bright the light looks: a perceptual blend of status level and master.
  function lightStrength(light) {
    if (!light) return 0;
    if (typeof light.strength === 'number') return light.strength;   // already blended by the caller
    if (!light.on) return 0;
    return Math.sqrt((light.level / 255) * (light.master / 255));
  }
  function lightCss(light, alpha) {
    const t = lightStrength(light);
    const f = 0.42 + 0.58 * t;
    return 'rgba(' + Math.round(light.r * f) + ',' + Math.round(light.g * f) + ',' + Math.round(light.b * f) + ',' + (alpha === undefined ? 1 : alpha) + ')';
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fitCanvas(canvas, wMm, hMm) {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || 300;
    const cssH = cssW * hMm / wMm;
    const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    canvas.style.height = cssH + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(W / wMm, 0, 0, W / wMm, 0, 0);
    ctx.clearRect(0, 0, wMm, hMm);
    return ctx;
  }

  const PAPER = [198, 198, 192], INK = [46, 46, 49];          // e-paper as seen in room light
  const LCD_PAPER = [203, 206, 200], LCD_INK = [38, 40, 43];  // reflective memory LCD

  /* The sign, front view, to the dimensions in mechanical/SPEC.md (mm).
   * opts: { img, light, flash: null | 'dark' | 'light' } */
  function drawSign(canvas, opts) {
    const M = 16;                                   // margin for shadow and glow
    const ctx = fitCanvas(canvas, 209 + 2 * M, 144 + 2 * M);
    const t = lightStrength(opts.light);
    ctx.save();
    ctx.translate(M, M);
    if (t > 0) {                                    // glow on the wall
      ctx.save();
      ctx.shadowColor = lightCss(opts.light, 0.3 + 0.5 * t);
      ctx.shadowBlur = (6 + 10 * t) * canvas.width / (209 + 2 * M);
      roundRect(ctx, 2, 2, 205, 140, 12);
      ctx.fillStyle = lightCss(opts.light, 0.5);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();                                     // housing with its shadow
    ctx.shadowColor = 'rgba(0,0,0,0.38)';
    ctx.shadowBlur = 5 * canvas.width / (209 + 2 * M);
    ctx.shadowOffsetY = 2.2 * canvas.width / (209 + 2 * M);
    roundRect(ctx, 0, 0, 209, 144, 13);
    ctx.fillStyle = '#131416';
    ctx.fill();
    ctx.restore();
    // light frame: 6.5 wide, 3.5 in from the edge
    ctx.beginPath();
    roundRect(ctx, 3.5, 3.5, 202, 137, 9.5);
    ctx.fillStyle = t > 0 ? lightCss(opts.light) : '#d6d3cb';
    ctx.fill();
    if (t > 0) {                                    // slightly brighter core, like light in frosted acrylic
      ctx.save();
      roundRect(ctx, 5.2, 5.2, 198.6, 133.6, 7.8);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.1 + 0.16 * t) + ')';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
    roundRect(ctx, 10, 10, 189, 124, 3);            // inner wall
    ctx.fillStyle = '#131416';
    ctx.fill();
    roundRect(ctx, 11.7, 11.7, 185.6, 120.6, 1.5);  // window with its black band
    ctx.fillStyle = '#060607';
    ctx.fill();
    const dx = (209 - 163.2) / 2, dy = (144 - 97.92) / 2;
    if (opts.flash === 'dark') { ctx.fillStyle = 'rgb(' + INK.join(',') + ')'; ctx.fillRect(dx, dy, 163.2, 97.92); }
    else if (opts.flash === 'light' || !opts.img) { ctx.fillStyle = 'rgb(' + PAPER.join(',') + ')'; ctx.fillRect(dx, dy, 163.2, 97.92); }
    else { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(paintBits(opts.img, INK, PAPER), dx, dy, 163.2, 97.92); }
    const g = ctx.createLinearGradient(11.7, 11.7, 120, 132);   // soft reflection on the window
    g.addColorStop(0, 'rgba(255,255,255,0.07)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    roundRect(ctx, 11.7, 11.7, 185.6, 120.6, 1.5);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  /* The selector, top view (mm). opts: { img, light, asleep } */
  function drawSelector(canvas, opts) {
    const M = 10;
    const S = 80 + 2 * M;
    const ctx = fitCanvas(canvas, S, S);
    const k = canvas.width / S;
    const t = lightStrength(opts.light);
    const c = S / 2;
    function disc(r, fill) { ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 5 * k;
    ctx.shadowOffsetY = 2 * k;
    disc(40, '#3d3f43');
    ctx.restore();
    let g = ctx.createLinearGradient(0, M, 0, S - M);            // knurled ring edge
    g.addColorStop(0, '#7a7d83'); g.addColorStop(1, '#3b3d41');
    disc(40, g);
    g = ctx.createLinearGradient(0, M, 0, S - M);                // flat top face
    g.addColorStop(0, '#63666b'); g.addColorStop(1, '#4b4d52');
    disc(39, g);
    disc(26.75, '#1b1c1e');                                      // hairline gap
    g = ctx.createLinearGradient(c - 26, c - 26, c + 20, c + 26);   // gloss lens
    g.addColorStop(0, '#16171a'); g.addColorStop(0.45, '#08090a'); g.addColorStop(1, '#0d0e10');
    disc(26.4, g);
    ctx.beginPath();                                             // light ring, 2.1 wide
    ctx.arc(c, c, 24.35, 0, Math.PI * 2);
    ctx.lineWidth = 2.1;
    if (t > 0) {
      ctx.save();
      ctx.shadowColor = lightCss(opts.light, 0.9);
      ctx.shadowBlur = (1.5 + 3 * t) * k;
      ctx.strokeStyle = lightCss(opts.light);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.strokeStyle = '#232427';
      ctx.stroke();
    }
    const r = 17.64;                                             // display, 35.28 across
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgb(' + LCD_PAPER.join(',') + ')';
    ctx.fillRect(c - r, c - r, 2 * r, 2 * r);
    if (opts.img) {
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(paintBits(opts.img, LCD_INK, LCD_PAPER), c - r, c - r, 2 * r, 2 * r);
    }
    if (opts.asleep) { ctx.fillStyle = 'rgba(14,15,17,0.74)'; ctx.fillRect(c - r, c - r, 2 * r, 2 * r); }   // backlight off
    ctx.restore();
    g = ctx.createLinearGradient(c - 26, c - 26, c + 5, c + 10);    // highlight on the lens
    g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.6, 'rgba(255,255,255,0)');
    disc(26.4, g);
  }

  DS.render = {
    ready: ready, signImage: signImage, selectorImage: selectorImage,
    selectorSprite: selectorSprite, signSprite: signSprite, overlay: overlay,
    paintBits: paintBits, drawSign: drawSign, drawSelector: drawSelector,
    lightCss: lightCss, lightStrength: lightStrength,
    FOOTER_POS: FOOTER_POS, BADGE_POS: BADGE_POS, clearCache: function () { cache.clear(); capRatioCache = 0; },
  };
})(globalThis.DS = globalThis.DS || {});

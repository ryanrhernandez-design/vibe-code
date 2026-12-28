/* The editable configuration: a list of statuses plus a few global settings. */
(function (DS) {
  'use strict';

  const PRESETS = [
    { name: 'Red', hex: '#FF3026' },
    { name: 'Amber', hex: '#FF9E16' },
    { name: 'Green', hex: '#28D75F' },
    { name: 'Blue', hex: '#2D7DFF' },
    { name: 'Magenta', hex: '#EB37C8' },
    { name: 'White', hex: '#FFF4E0' },
  ];

  const LIMITS = {
    maxStatuses: 16, maxLines: 3, lineChars: 24, captionChars: 40,
    labelBytes: 15, nameChars: 32,
  };

  function newId() {
    return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  }

  function status(lines, caption, color, lightOn, extra) {
    return Object.assign({
      id: newId(), label: '', lines: lines, caption: caption || '',
      selectorText: '', color: color, level: 100, lightOn: lightOn !== false,
      uppercase: true, scale: 100,
    }, extra || {});
  }

  function defaultConfig() {
    return {
      version: 1,
      name: 'Office door',
      brightness: 60,
      defaultIndex: 0,
      selector: { sendDelayMs: 800, lightSecs: 6, screenSecs: 10 },
      statuses: [
        status(['AVAILABLE'], 'KNOCK AND COME IN', '#28D75F'),
        status(['ON THE', 'PHONE'], '', '#FF9E16'),
        status(['IN A', 'MEETING'], '', '#FF3026'),
        status(['FOCUS', 'TIME'], '', '#2D7DFF'),
        status(['BACK AT', '2:30'], '', '#EB37C8'),
        status(['OUT OF', 'OFFICE'], '', '#FFF4E0', false),
      ],
    };
  }

  function clamp(v, lo, hi, dflt) {
    v = Number(v);
    if (!isFinite(v)) return dflt;
    return Math.min(hi, Math.max(lo, Math.round(v)));
  }

  function cleanText(s, max) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max);
  }

  function cleanColor(c) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(c || ''));
    return m ? '#' + m[1].toUpperCase() : '#FFFFFF';
  }

  // Returns a sanitised deep copy. Anything missing or out of range is
  // replaced with a default, so imported files and device read-backs are safe.
  function normalize(cfg) {
    const d = defaultConfig();
    cfg = cfg && typeof cfg === 'object' ? cfg : {};
    const sel = cfg.selector && typeof cfg.selector === 'object' ? cfg.selector : {};
    const out = {
      version: 1,
      name: cleanText(cfg.name === undefined ? d.name : cfg.name, LIMITS.nameChars),
      brightness: clamp(cfg.brightness, 1, 100, d.brightness),
      defaultIndex: 0,
      selector: {
        sendDelayMs: clamp(sel.sendDelayMs, 200, 3000, d.selector.sendDelayMs),
        lightSecs: clamp(sel.lightSecs, 0, 600, d.selector.lightSecs),
        screenSecs: clamp(sel.screenSecs, 3, 120, d.selector.screenSecs),
      },
      statuses: [],
    };
    const list = Array.isArray(cfg.statuses) ? cfg.statuses.slice(0, LIMITS.maxStatuses) : [];
    for (const s of list) {
      if (!s || typeof s !== 'object') continue;
      let lines = Array.isArray(s.lines) ? s.lines : [];
      lines = lines.slice(0, LIMITS.maxLines).map(function (l) { return cleanText(l, LIMITS.lineChars); });
      while (lines.length < LIMITS.maxLines) lines.push('');
      out.statuses.push({
        id: typeof s.id === 'string' && s.id ? s.id.slice(0, 16) : newId(),
        label: cleanText(s.label, 24),
        lines: lines,
        caption: cleanText(s.caption, LIMITS.captionChars),
        selectorText: String(s.selectorText === undefined || s.selectorText === null ? '' : s.selectorText)
          .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').split('\n').slice(0, 2)
          .map(function (l) { return l.slice(0, 16); }).join('\n'),
        color: cleanColor(s.color),
        level: clamp(s.level, 0, 100, 100),
        lightOn: s.lightOn !== false,
        uppercase: s.uppercase !== false,
        scale: clamp(s.scale, 40, 100, 100),
      });
    }
    if (!out.statuses.length) out.statuses = d.statuses;
    out.defaultIndex = clamp(cfg.defaultIndex, 0, out.statuses.length - 1, 0);
    return out;
  }

  function applyCase(s, text) { return s.uppercase ? text.toUpperCase() : text; }

  // The lines actually drawn on the sign (empty lines dropped).
  function signLines(s) {
    return s.lines.map(function (l) { return applyCase(s, l.trim()); })
      .filter(function (l) { return l.length > 0; });
  }

  function signCaption(s) { return applyCase(s, s.caption.trim()); }

  // The lines drawn on the selector: its own text if given, else the sign's
  // first two lines.
  function selectorLines(s) {
    const own = s.selectorText.split('\n').map(function (l) { return applyCase(s, l.trim()); })
      .filter(function (l) { return l.length > 0; });
    if (own.length) return own.slice(0, 2);
    const lines = signLines(s);
    return lines.length > 2 ? [lines[0], lines.slice(1).join(' ')] : lines;
  }

  // Short name used in lists, logs and the pack's name field.
  function labelFor(s) {
    if (s.label.trim()) return s.label.trim();
    const t = signLines(s).join(' ');
    return t || 'Blank';
  }

  function hexToRgb(hex) {
    const c = cleanColor(hex);
    return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  }

  function rgbToHex(r, g, b) {
    function h(v) { v = Math.max(0, Math.min(255, v | 0)); return (v < 16 ? '0' : '') + v.toString(16); }
    return ('#' + h(r) + h(g) + h(b)).toUpperCase();
  }

  // Everything both devices must agree on, with a fixed key order. Status ids
  // are left out: they only matter to the editor.
  function canonical(cfg) {
    const c = normalize(cfg);
    return JSON.stringify({
      v: 1, b: c.brightness, d: c.defaultIndex,
      sel: [c.selector.sendDelayMs, c.selector.lightSecs, c.selector.screenSecs],
      s: c.statuses.map(function (s) {
        return [s.label, s.lines, s.caption, s.selectorText, s.color, s.level,
          s.lightOn ? 1 : 0, s.uppercase ? 1 : 0, s.scale];
      }),
    });
  }

  function utf8(str) { return new TextEncoder().encode(str); }

  // A 32-bit fingerprint of the configuration. Both devices store it, so the
  // app and the selector can tell whether the two hold the same statuses.
  function configId(cfg) {
    const id = DS.codec.crc32(utf8(canonical(cfg)));
    return id === 0 ? 1 : id;   // 0 means "no configuration" on the devices
  }

  DS.model = {
    PRESETS: PRESETS, LIMITS: LIMITS, defaultConfig: defaultConfig, normalize: normalize,
    newStatus: function () { return status(['NEW', 'STATUS'], '', '#2D7DFF'); },
    newId: newId, signLines: signLines, signCaption: signCaption, selectorLines: selectorLines,
    labelFor: labelFor, hexToRgb: hexToRgb, rgbToHex: rgbToHex, canonical: canonical,
    configId: configId, utf8: utf8,
  };
})(globalThis.DS = globalThis.DS || {});

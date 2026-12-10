/* The page itself: status editor, live previews, device connections and the
 * "send" flow. With no hardware connected it drives the built-in simulator. */
(function (DS) {
  'use strict';

  const M = DS.model, R = DS.render, P = DS.pack, C = DS.codec, PR = DS.proto, SIM = DS.sim, TR = DS.transports;
  const VERSION = '0.1';
  const STORE_KEY = 'doorsign.config.v1';
  const MM_PER_PX = 163.2 / 800;                 // pixel pitch of the 7.5 in panel
  const OFF = { on: false, r: 0, g: 0, b: 0, level: 0, master: 0 };
  const KINDS = ['sign', 'selector'];
  const TITLE = { sign: 'Sign', selector: 'Selector' };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ───────── storage (may be unavailable in embedded viewers) ─────────
  let storeWorks = true;
  function storeLoad() {
    try { const t = window.localStorage.getItem(STORE_KEY); return t ? JSON.parse(t) : null; }
    catch (e) { storeWorks = false; return null; }
  }
  let saveTimer = null;
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { window.localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); storeWorks = true; }
      catch (e) { storeWorks = false; }
      $('storeNote').textContent = storeWorks
        ? 'Your list is kept in this browser automatically. Save a file as well if you want a backup.'
        : 'This viewer cannot store data, so the list is lost when the page closes. Save it to a file.';
    }, 250);
  }

  // ───────── state ─────────
  let cfg = M.normalize(storeLoad() || M.defaultConfig());
  let cfgId = M.configId(cfg);
  let selectedId = cfg.statuses[0].id;
  let tab = 'edit';
  let busy = false;                    // an upload or read-back is running
  let fontOk = true;
  const undo = [];
  const slots = { sign: null, selector: null };
  const sims = { sign: new SIM.SimDevice(P.KIND_SIGN), selector: new SIM.SimDevice(P.KIND_SELECTOR) };
  const dirty = { list: true, editor: true, devices: true, log: false };
  const logLines = [];

  function indexOfId(id) { return cfg.statuses.findIndex(function (s) { return s.id === id; }); }
  function selectedIndex() { const i = indexOfId(selectedId); return i < 0 ? 0 : i; }
  function selected() { return cfg.statuses[selectedIndex()]; }

  // ───────── toast ─────────
  let toastTimer = null;
  function toast(msg, opts) {
    opts = opts || {};
    const t = $('toast');
    t.textContent = '';
    t.className = 'toast' + (opts.bad ? ' bad' : '');
    t.appendChild(el('span', '', msg));
    if (opts.action) {
      const b = el('button', '', opts.action);
      b.type = 'button';
      b.addEventListener('click', function () { t.hidden = true; opts.fn(); });
      t.appendChild(b);
    }
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, opts.ms || (opts.action ? 7000 : 3200));
  }

  // ───────── change handling ─────────
  function commit() {
    cfgId = M.configId(cfg);
    saveSoon();
    dirty.list = true;
    dirty.devices = true;
    invalidate();
  }

  function pushUndo() {
    undo.push(JSON.stringify({ cfg: cfg, sel: selectedId }));
    if (undo.length > 20) undo.shift();
  }
  function undoLast() {
    const u = undo.pop();
    if (!u) return;
    const o = JSON.parse(u);
    cfg = M.normalize(o.cfg);
    selectedId = indexOfId(o.sel) >= 0 ? o.sel : cfg.statuses[0].id;
    dirty.editor = true;
    fillSettings();
    commit();
  }
  function replaceConfig(next, message) {
    pushUndo();
    cfg = M.normalize(next);
    selectedId = cfg.statuses[0].id;
    dirty.editor = true;
    fillSettings();
    commit();
    toast(message, { action: 'Undo', fn: undoLast });
  }

  // Keeps "status shown after power-up" pointing at the same status while the list is reordered.
  function keepingDefault(fn) {
    const defId = cfg.statuses[cfg.defaultIndex] ? cfg.statuses[cfg.defaultIndex].id : null;
    fn();
    const i = indexOfId(defId);
    cfg.defaultIndex = i >= 0 ? i : 0;
  }

  // ───────── status list ─────────
  function renderList() {
    const ol = $('statusList');
    ol.textContent = '';
    const n = cfg.statuses.length;
    cfg.statuses.forEach(function (s, i) {
      const li = el('li', 'row' + (s.id === selectedId ? ' sel' : ''));
      const pick = el('button', 'pick');
      pick.type = 'button';
      pick.setAttribute('aria-current', s.id === selectedId ? 'true' : 'false');
      pick.appendChild(el('span', 'num', String(i + 1)));
      const dot = el('span', 'dot' + (s.lightOn && s.level > 0 ? '' : ' off'));
      dot.style.setProperty('--c', s.color);
      pick.appendChild(dot);
      const txt = el('span', 'txt');
      txt.appendChild(el('b', '', M.labelFor(s)));
      const sub = [];
      if (M.signCaption(s)) sub.push(M.signCaption(s));
      if (!(s.lightOn && s.level > 0)) sub.push('light off');
      if (i === cfg.defaultIndex) sub.push('shown after power-up');
      if (sub.length) txt.appendChild(el('small', '', sub.join(' · ')));
      pick.appendChild(txt);
      pick.addEventListener('click', function () {
        select(s.id);
        // On a phone the editor is below the list: bring the preview into view.
        if (window.matchMedia && window.matchMedia('(max-width: 860px)').matches) {
          requestAnimationFrame(function () { $('previewStage').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
        }
      });
      li.appendChild(pick);
      const ord = el('span', 'ord');
      const up = el('button', '', '▲'), down = el('button', '', '▼');
      up.type = down.type = 'button';
      up.setAttribute('aria-label', 'Move ' + M.labelFor(s) + ' up');
      down.setAttribute('aria-label', 'Move ' + M.labelFor(s) + ' down');
      up.disabled = i === 0;
      down.disabled = i === n - 1;
      up.addEventListener('click', function () { move(i, -1); });
      down.addEventListener('click', function () { move(i, 1); });
      ord.appendChild(up); ord.appendChild(down);
      li.appendChild(ord);
      ol.appendChild(li);
    });
    $('countLabel').textContent = n + ' of ' + M.LIMITS.maxStatuses;
    $('addBtn').disabled = n >= M.LIMITS.maxStatuses;
    $('delBtn').disabled = n <= 1;
    $('dupBtn').disabled = n >= M.LIMITS.maxStatuses;
    // power-up choice in Settings follows the list
    const sel = $('sDefault');
    sel.textContent = '';
    cfg.statuses.forEach(function (s, i) {
      const o = el('option', '', (i + 1) + '. ' + M.labelFor(s));
      o.value = String(i);
      sel.appendChild(o);
    });
    sel.value = String(cfg.defaultIndex);
  }

  function select(id) {
    if (indexOfId(id) < 0) return;
    selectedId = id;
    dirty.list = true;
    dirty.editor = true;
    invalidate();
  }

  function move(i, by) {
    const j = i + by;
    if (j < 0 || j >= cfg.statuses.length) return;
    keepingDefault(function () {
      const t = cfg.statuses[i];
      cfg.statuses[i] = cfg.statuses[j];
      cfg.statuses[j] = t;
    });
    commit();
  }

  function addStatus(copyOf) {
    if (cfg.statuses.length >= M.LIMITS.maxStatuses) return;
    const s = copyOf ? Object.assign(clone(copyOf), { id: M.newId() }) : M.newStatus();
    const at = copyOf ? indexOfId(copyOf.id) + 1 : cfg.statuses.length;
    keepingDefault(function () { cfg.statuses.splice(at, 0, s); });
    selectedId = s.id;
    dirty.editor = true;
    commit();
    if (!copyOf) { $('fLine0').focus(); $('fLine0').select(); }
  }

  function deleteSelected() {
    if (cfg.statuses.length <= 1) return;
    const i = selectedIndex();
    const name = M.labelFor(cfg.statuses[i]);
    pushUndo();
    keepingDefault(function () { cfg.statuses.splice(i, 1); });
    selectedId = cfg.statuses[Math.min(i, cfg.statuses.length - 1)].id;
    dirty.editor = true;
    commit();
    toast('Deleted “' + name + '”', { action: 'Undo', fn: undoLast });
  }

  // ───────── editor ─────────
  function buildSwatches() {
    const box = $('swatches');
    M.PRESETS.forEach(function (p) {
      const b = el('button', 'sw');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', p.name);
      b.title = p.name;
      b.dataset.hex = p.hex;
      b.style.setProperty('--c', p.hex);
      b.addEventListener('click', function () { selected().color = p.hex; dirty.editor = true; commit(); });
      box.appendChild(b);
    });
    const custom = el('label', 'sw custom');
    custom.id = 'swCustom';
    custom.title = 'Any colour';
    custom.setAttribute('aria-label', 'Any colour');
    const inp = el('input');
    inp.type = 'color';
    inp.id = 'fColor';
    inp.addEventListener('input', function () { selected().color = inp.value.toUpperCase(); dirty.editor = true; commit(); });
    custom.appendChild(inp);
    box.appendChild(custom);
    const name = el('span', 'swname');
    name.id = 'swName';
    box.appendChild(name);
  }

  function fillEditor() {
    const s = selected();
    const active = document.activeElement;
    function set(id, v) { const e = $(id); if (e !== active && e.value !== v) e.value = v; }
    set('fLine0', s.lines[0]); set('fLine1', s.lines[1]); set('fLine2', s.lines[2]);
    set('fCaption', s.caption);
    set('fSelText', s.selectorText);
    set('fLabel', s.label);
    $('fSelText').placeholder = M.selectorLines(Object.assign({}, s, { selectorText: '' })).join('\n');
    $('fLabel').placeholder = M.labelFor(Object.assign({}, s, { label: '' }));
    $('fScale').value = String(s.scale);
    $('oScale').textContent = s.scale >= 100 ? 'as large as fits' : s.scale + '% of the largest';
    $('fUpper').checked = s.uppercase;
    $('fLightOn').checked = s.lightOn;
    $('fLevel').value = String(Math.max(10, s.level));
    $('fLevel').disabled = !s.lightOn;
    $('oLevel').textContent = s.lightOn ? s.level + '%' : 'off';
    let preset = null;
    document.querySelectorAll('#swatches .sw[data-hex]').forEach(function (b) {
      const on = b.dataset.hex === s.color;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      if (on) preset = b.title;
    });
    const custom = $('swCustom');
    custom.classList.toggle('picked', !preset);
    custom.setAttribute('aria-checked', preset ? 'false' : 'true');
    custom.style.setProperty('--c', s.color);
    if ($('fColor') !== active) $('fColor').value = s.color.toLowerCase();
    $('swName').textContent = preset || s.color;
    $('editTitle').textContent = 'Status ' + (selectedIndex() + 1) + ' of ' + cfg.statuses.length;
  }

  function bindEditor() {
    function text(id, apply) {
      $(id).addEventListener('input', function () { apply(selected(), $(id).value); commit(); });
    }
    text('fLine0', function (s, v) { s.lines[0] = v; });
    text('fLine1', function (s, v) { s.lines[1] = v; });
    text('fLine2', function (s, v) { s.lines[2] = v; });
    text('fCaption', function (s, v) { s.caption = v; });
    text('fLabel', function (s, v) { s.label = v; });
    $('fSelText').addEventListener('input', function () {
      const lines = $('fSelText').value.split('\n').slice(0, 2).map(function (l) { return l.slice(0, 16); });
      selected().selectorText = lines.join('\n');
      commit();
    });
    $('fScale').addEventListener('input', function () { selected().scale = Number($('fScale').value); dirty.editor = true; commit(); });
    $('fUpper').addEventListener('change', function () { selected().uppercase = $('fUpper').checked; dirty.editor = true; commit(); });
    $('fLightOn').addEventListener('change', function () {
      const s = selected();
      s.lightOn = $('fLightOn').checked;
      if (s.lightOn && s.level < 10) s.level = 100;
      dirty.editor = true; commit();
    });
    $('fLevel').addEventListener('input', function () { selected().level = Number($('fLevel').value); dirty.editor = true; commit(); });
    $('addBtn').addEventListener('click', function () { addStatus(null); });
    $('dupBtn').addEventListener('click', function () { addStatus(selected()); });
    $('delBtn').addEventListener('click', deleteSelected);
    $('showNowBtn').addEventListener('click', showNow);
  }

  function lightFor(c, s, on) {
    const rgb = M.hexToRgb(s.color);
    return {
      on: on !== false && s.lightOn && s.level > 0, r: rgb[0], g: rgb[1], b: rgb[2],
      level: Math.round(s.level * 2.55), master: Math.round(c.brightness * 2.55),
    };
  }

  function withFooter(img, id, w, h) {
    if (!id) return img;
    const sp = R.selectorSprite(id, w, h);
    return R.overlay(img, sp.img, w / 2, R.FOOTER_POS.cy * h);
  }

  function drawPreview() {
    const s = selected(), i = selectedIndex();
    const light = lightFor(cfg, s);
    const img = R.signImage(s, 800, 480);
    R.drawSign($('pvSign'), { img: img, light: light });
    const selImg = withFooter(R.selectorImage(s, i, cfg.statuses.length, 240, 240), SIM.FOOTER.ON_DOOR, 240, 240);
    R.drawSelector($('pvSel'), { img: selImg, light: light });
    const out = $('readout');
    out.textContent = '';
    if (!img.cap) {
      out.appendChild(el('span', 'attn', 'This status has no words, so the sign will be blank apart from the light.'));
      return;
    }
    const mm = img.cap * MM_PER_PX;
    const metres = mm / 25.4 * 3.048;            // 1 inch of letter height per 10 feet
    out.appendChild(el('span', '', 'Largest letters are about '));
    out.appendChild(el('b', '', Math.round(mm) + ' mm'));
    out.appendChild(el('span', '', ' tall, comfortable to read from about '));
    out.appendChild(el('b', '', (Math.round(metres * 2) / 2) + ' m (' + Math.round(metres * 3.281) + ' ft)'));
    out.appendChild(el('span', '', mm < 14 ? '. That is small for a shop floor: try fewer or shorter words.' : '.'));
  }

  // ───────── packs ─────────
  function buildPack(kind, c, w, h, id) {
    const n = c.statuses.length;
    const images = c.statuses.map(function (s, i) {
      return C.encodeImage(kind === 'sign' ? R.signImage(s, w, h) : R.selectorImage(s, i, n, w, h));
    });
    let sprites;
    if (kind === 'sign') {
      const b = R.signSprite(P.SPRITE_LOW_BATT, w, h);
      sprites = [{ id: b.id, w: b.w, h: b.h, y: h - b.h - Math.round(R.BADGE_POS.bottom * h), data: C.encodeImage(b.img) }];
    } else {
      sprites = [P.SPRITE_ON_DOOR, P.SPRITE_SENDING, P.SPRITE_NO_LINK, P.SPRITE_OUT_OF_SYNC].map(function (sid) {
        const f = R.selectorSprite(sid, w, h);
        return { id: sid, w: f.w, h: f.h, y: Math.round(R.FOOTER_POS.cy * h - f.h / 2), data: C.encodeImage(f.img) };
      });
    }
    return P.build({
      kind: kind === 'sign' ? P.KIND_SIGN : P.KIND_SELECTOR, cfg: c, configId: id,
      imgW: w, imgH: h, images: images, sprites: sprites,
    });
  }

  // ───────── device slots ─────────
  const TYPE_NAME = {};
  Object.keys(PR.T).forEach(function (k) { TYPE_NAME[PR.T[k]] = k; });

  function addLog(line) {
    const d = new Date();
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    logLines.push(p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()) + '  ' + line);
    if (logLines.length > 500) logLines.splice(0, logLines.length - 500);
    dirty.log = true;
    invalidate();
  }
  function hookLog(dev, tag) {
    dev.client.onLog = function (dir, f) {
      let extra = '';
      if (f.type === PR.T.NAK) extra = '  (' + (PR.NAK_TEXT[f.payload[1]] || 'error ' + f.payload[1]) + ')';
      addLog(tag + (dir === 'tx' ? '  ->  ' : '  <-  ') + (TYPE_NAME[f.type] || '0x' + f.type.toString(16)) +
        '  #' + f.seq + '  ' + f.payload.length + ' B' + extra);
    };
  }

  function syncOf(slot) {
    const st = slot && slot.dev.state;
    if (!st) return 'unknown';
    if (!st.packValid) return 'empty';
    return st.configId === cfgId ? 'ok' : 'diff';
  }
  function isReal(slot) { return !!slot && slot.mode !== 'sim'; }

  function setSlot(kind, slot) {
    const old = slots[kind];
    if (old && old !== slot) { old.replaced = true; old.dev.close().catch(function () {}); }
    slots[kind] = slot;
    slot.dev.onState = function () { onDeviceState(slot); };
    slot.dev.onClose = function () { onDeviceClosed(slot); };
    rewire();
    dirty.devices = true;
    invalidate();
  }

  // The simulated selector follows whichever sign is active.
  function rewire() {
    const sel = slots.selector, sign = slots.sign;
    if (!sel || sel.mode !== 'sim' || !sign) return;
    if (sign.mode === 'sim') { if (!sims.selector.ownsSign) sims.selector.linkTo(sims.sign); }
    else if (sims.selector.sign !== sign.dev) sims.selector.useSign(sign.dev);
  }

  async function attachSim(kind) {
    const dev = new PR.Device(SIM.simLink(sims[kind], { mtu: 244, maxPayload: 1024, latency: 2 }));
    hookLog(dev, kind === 'sign' ? 'sign*' : 'sel* ');
    await dev.hello();
    await dev.getState();
    const slot = { kind: kind, mode: 'sim', dev: dev, sim: sims[kind], deviceCfg: sims[kind].parsed ? knownCfg(sims[kind].parsed) : null, progress: null, flashUntil: 0, last: null };
    setSlot(kind, slot);
    return slot;
  }
  function knownCfg(parsed) {
    if (!parsed || !parsed.source) return null;
    const c = M.normalize(parsed.source);
    return M.configId(c) === parsed.header.configId ? c : null;
  }

  function onDeviceState(slot) {
    if (slots[slot.kind] !== slot) return;
    const st = slot.dev.state;
    if (slot.last !== null && st.current !== slot.last && slot.kind === 'sign' && slot.mode !== 'sim') {
      slot.flashUntil = performance.now() + 900;         // show the e-paper refresh
    }
    slot.last = st.current;
    if (slot.kind === 'sign' && slots.selector && slots.selector.mode === 'sim' && slot.mode !== 'sim') {
      sims.selector.signState(st);
    }
    if (slot.kind === 'selector' && slot.mode !== 'sim') {
      const sign = slots.sign;
      if (st.link === 1 && sign && sign.mode === 'sim') tryRelay();
      else if (st.link === 0 && sign && sign.mode === 'relay') sign.dev.close().catch(function () {});
      else if (sign && sign.mode === 'relay' && sign.dev.state && st.aux === SIM.FOOTER.ON_DOOR && st.synced === 1) {
        if (sign.dev.state.current !== st.current) { sign.flashUntil = performance.now() + 900; sign.dev.state.current = st.current; }
      }
    }
    dirty.devices = true;
    invalidate();
  }

  function onDeviceClosed(slot) {
    if (slot.replaced || slots[slot.kind] !== slot) return;
    slot.replaced = true;
    if (slot.mode !== 'sim') {
      toast(TITLE[slot.kind] + ' disconnected. Showing the simulator again.');
      addLog(slot.kind + ' link closed');
    }
    attachSim(slot.kind).catch(function () {});
  }

  async function learnDeviceConfig(slot) {
    slot.deviceCfg = null;
    const st = slot.dev.state;
    if (!st || !st.packValid) return;
    if (st.configId === cfgId) { slot.deviceCfg = clone(cfg); return; }
    try {
      const r = await slot.dev.readSource();
      if (r.source) {
        const c = M.normalize(r.source);
        if (M.configId(c) === r.header.configId) slot.deviceCfg = c;
      }
    } catch (e) { addLog(slot.kind + ' read-back failed: ' + e.message); }
  }

  // Take over a freshly opened link: find out what is on the other end.
  async function adopt(transport, mode) {
    const dev = new PR.Device(transport);
    hookLog(dev, mode === 'usb' ? 'usb  ' : 'ble  ');
    let info;
    try { info = await dev.hello(); await dev.getState(); }
    catch (e) {
      dev.close().catch(function () {});
      toast('That device did not answer as a sign or selector. ' + e.message, { bad: true, ms: 6000 });
      return null;
    }
    const kind = info.kind === P.KIND_SIGN ? 'sign' : info.kind === P.KIND_SELECTOR ? 'selector' : null;
    if (!kind) { dev.close().catch(function () {}); toast('Unknown kind of device.', { bad: true }); return null; }
    hookLog(dev, kind === 'sign' ? 'sign ' : 'sel  ');
    const slot = { kind: kind, mode: mode, dev: dev, sim: null, deviceCfg: null, progress: null, flashUntil: 0, last: null };
    setSlot(kind, slot);
    await learnDeviceConfig(slot);
    if (kind === 'selector') await tryRelay();
    toast(TITLE[kind] + ' connected' + (info.name ? ' (' + info.name + ')' : '') + '.');
    dirty.devices = true;
    invalidate();
    return slot;
  }

  // Reach the sign through a connected selector when there is no direct link to it.
  let relayBusy = false;
  async function tryRelay() {
    const sel = slots.selector, sign = slots.sign;
    if (relayBusy || !sel || sel.mode === 'sim' || !sign || sign.mode !== 'sim') return;
    if (!sel.dev.state || sel.dev.state.link !== 1) return;
    relayBusy = true;
    try {
      const rt = sel.dev.openRelay();
      const dev = new PR.Device(rt, { seqMin: 128, seqMax: 254 });
      hookLog(dev, 'sign~');
      try {
        const info = await dev.hello();
        if (info.kind !== P.KIND_SIGN) throw new Error('not a sign');
        await dev.getState();
      } catch (e) {
        rt.close();
        addLog('relay to the sign failed: ' + e.message);
        return;
      }
      const slot = { kind: 'sign', mode: 'relay', dev: dev, sim: null, deviceCfg: null, progress: null, flashUntil: 0, last: null };
      setSlot('sign', slot);
      await learnDeviceConfig(slot);
      dirty.devices = true;
      invalidate();
    } finally { relayBusy = false; }
  }

  async function connectHardware(via) {
    const sup = TR.support();
    if (via === 'ble' ? !sup.bluetooth : !sup.serial) { toast(hardwareHelp(via), { bad: true, ms: 7000 }); return; }
    let t;
    try { t = via === 'ble' ? await TR.connectBluetooth() : await TR.connectSerial(); }
    catch (e) {
      if (e && (e.name === 'NotFoundError' || e.name === 'AbortError')) return;      // chooser cancelled
      toast('Could not connect: ' + (e && e.message ? e.message : e), { bad: true, ms: 6000 });
      return;
    }
    await adopt(t, via);
  }

  function hardwareHelp(via) {
    const sup = TR.support();
    if (!sup.secure) return 'Hardware links need a secure page. Open this page over https or from localhost.';
    if (via === 'ble') return 'This browser has no Bluetooth access. Use Chrome or Edge on a computer or Android, or Bluefy on an iPhone.';
    return 'This browser has no USB serial access. Use Chrome or Edge on a computer.';
  }

  // ───────── sending ─────────
  async function sendAll(opts) {
    opts = opts || {};
    if (busy) return false;
    const targets = KINDS.map(function (k) { return slots[k]; }).filter(Boolean);
    if (!targets.length) return false;
    busy = true;
    dirty.devices = true;
    invalidate();
    const id = cfgId;
    const snapshot = clone(cfg);
    const done = [], failed = [];
    for (const s of targets) {
      try {
        const info = s.dev.info;
        if (snapshot.statuses.length > info.maxStatuses) throw new Error('it holds at most ' + info.maxStatuses + ' statuses');
        const pack = buildPack(s.kind, snapshot, info.imgW, info.imgH, id);
        if (pack.length > info.packCapacity) throw new Error('the list needs ' + Math.ceil(pack.length / 1024) + ' kB and it has room for ' + Math.floor(info.packCapacity / 1024) + ' kB');
        s.progress = 0;
        s.packBytes = pack.length;
        await s.dev.upload(pack, id, function (sent, total) { s.progress = sent / total; dirty.devices = true; invalidate(); });
        s.deviceCfg = snapshot;
        done.push(s);
      } catch (e) {
        failed.push(TITLE[s.kind] + ': ' + e.message);
        addLog('send to ' + s.kind + ' failed: ' + e.message);
      }
      s.progress = null;
    }
    busy = false;
    dirty.devices = true;
    invalidate();
    if (!opts.quiet) {
      if (failed.length) toast('Not sent. ' + failed.join('. '), { bad: true, ms: 8000 });
      else {
        const real = done.filter(isReal);
        if (!real.length) toast('Sent to the simulator.');
        else if (real.length === 2) toast('Sign and selector updated.');
        else toast(TITLE[real[0].kind] + ' updated. The other device shown is simulated.', { ms: 5000 });
      }
    }
    return failed.length === 0;
  }

  async function showNow() {
    const sign = slots.sign;
    if (!sign) return;
    if (syncOf(sign) !== 'ok') {
      toast('The sign does not have these changes yet.', { action: 'Send now', fn: function () { sendAll().then(function (ok) { if (ok) showNow(); }); } });
      return;
    }
    try {
      await sign.dev.setStatus(selectedIndex());
      toast(isReal(sign) ? 'Showing on the sign.' : 'Showing on the simulated sign.', { action: 'View', fn: function () { setTab('devices'); } });
    } catch (e) { toast('The sign refused: ' + e.message, { bad: true }); }
  }

  async function loadFromDevice(slot) {
    if (busy) return;
    let c = slot.deviceCfg;
    if (!c) {
      busy = true; dirty.devices = true; invalidate();
      try {
        const r = await slot.dev.readSource();
        if (r.source) c = M.normalize(r.source);
      } catch (e) { toast('Could not read the ' + slot.kind + ': ' + e.message, { bad: true }); }
      busy = false; dirty.devices = true; invalidate();
    }
    if (!c) { toast('That device holds no list to load.'); return; }
    slot.deviceCfg = c;
    replaceConfig(clone(c), 'Loaded the list from the ' + slot.kind + '.');
  }

  // ───────── device views ─────────
  function flashPhase(left) { return left > 0.66 ? 'dark' : left > 0.33 ? 'light' : 'dark'; }

  function viewOf(slot) {
    const nowMs = Date.now(), now = performance.now();
    if (slot.mode === 'sim') {
      const sim = slot.sim;
      const v = { img: sim.screen(), light: sim.lightNow() };
      if (slot.kind === 'sign') {
        if (sim.refreshUntil > nowMs) { v.flash = flashPhase((sim.refreshUntil - nowMs) / sim.refreshMs); v.moving = true; }
      } else v.asleep = !!sim.parsed && nowMs > sim.awakeUntil;
      return v;
    }
    const st = slot.dev.state, info = slot.dev.info, c = slot.deviceCfg;
    if (!st || !st.packValid || !c || M.configId(c) !== st.configId || st.current >= c.statuses.length) return { img: null, light: OFF };
    const s = c.statuses[st.current];
    const v = { light: lightFor(c, s, st.lightOn) };
    if (slot.kind === 'sign') {
      v.img = R.signImage(s, info.imgW, info.imgH);
      if (st.battPct <= SIM.LOW_BATT_PCT) {
        const b = R.signSprite(P.SPRITE_LOW_BATT, info.imgW, info.imgH);
        v.img = R.overlay(v.img, b.img, info.imgW / 2, info.imgH - Math.round(R.BADGE_POS.bottom * info.imgH) - b.h / 2);
      }
      if (slot.flashUntil > now) { v.flash = flashPhase((slot.flashUntil - now) / 900); v.moving = true; }
    } else {
      v.img = withFooter(R.selectorImage(s, st.current, c.statuses.length, info.imgW, info.imgH), st.aux, info.imgW, info.imgH);
    }
    return v;
  }

  const shown = {};
  function tween(key, light, now) {
    const target = { r: light.r, g: light.g, b: light.b, strength: R.lightStrength(light) };
    let cur = shown[key];
    if (!cur) { cur = shown[key] = Object.assign({ t: now }, target); return false; }
    const dt = Math.min(100, Math.max(0, now - cur.t));
    cur.t = now;
    const k = 1 - Math.exp(-dt / 110);
    if (cur.strength < 0.02 && target.strength > 0) { cur.r = target.r; cur.g = target.g; cur.b = target.b; }
    const fields = target.strength > 0 ? ['r', 'g', 'b', 'strength'] : ['strength'];
    let moving = false;
    for (const f of fields) {
      const d = target[f] - cur[f];
      if (Math.abs(d) > (f === 'strength' ? 0.004 : 0.6)) { cur[f] += d * k; moving = true; } else cur[f] = target[f];
    }
    return moving;
  }

  function drawDevices() {
    const now = performance.now();
    let moving = false;
    for (const kind of KINDS) {
      const slot = slots[kind];
      const v = slot ? viewOf(slot) : { img: null, light: OFF };
      if (tween(kind, v.light, now)) moving = true;
      if (v.moving) moving = true;
      if (kind === 'sign') R.drawSign($('cvSign'), { img: v.img, light: shown[kind], flash: v.flash });
      else R.drawSelector($('cvSel'), { img: v.img, light: shown[kind], asleep: v.asleep });
    }
    return moving;
  }

  function fact(card, name) { return card.querySelector('[data-f="' + name + '"]'); }

  function renderDevices() {
    let allOk = true, anyReal = false;
    for (const kind of KINDS) {
      const slot = slots[kind];
      const card = $('dev-' + kind);
      const chip = fact(card, 'mode');
      if (!slot) { chip.textContent = 'Starting'; chip.className = 'chip'; allOk = false; continue; }
      const st = slot.dev.state, info = slot.dev.info, sync = syncOf(slot);
      if (sync !== 'ok') allOk = false;
      if (isReal(slot)) anyReal = true;
      chip.textContent = { sim: 'Simulated', ble: 'Bluetooth', usb: 'USB', relay: 'Via the selector' }[slot.mode];
      chip.className = 'chip ' + (slot.mode === 'sim' ? 'sim' : 'live');
      fact(card, 'name').textContent = info ? info.name : '';
      const c = slot.deviceCfg;
      const cur = st && c && st.configId === M.configId(c) && st.current < c.statuses.length ? c.statuses[st.current] : null;
      fact(card, 'showing').textContent = cur ? (st.current + 1) + '. ' + M.labelFor(cur) : '—';
      fact(card, 'batt').textContent = st ? st.battPct + '%  ·  ' + (st.battMv / 1000).toFixed(2) + ' V' + (slot.kind === 'sign' && (st.aux & 1) ? '  ·  on USB power' : '') : '—';
      const sy = fact(card, 'sync');
      sy.textContent = { ok: 'Same as the editor', diff: 'Different from the editor', empty: 'None yet', unknown: '—' }[sync];
      sy.className = sync === 'ok' ? 'ok' : sync === 'unknown' ? '' : 'attn';
      const bar = fact(card, 'bar');
      bar.hidden = slot.progress === null;
      if (slot.progress !== null) bar.firstElementChild.style.width = Math.round(slot.progress * 100) + '%';
      card.querySelector('[data-a="disconnect"]').hidden = slot.mode === 'sim' || slot.mode === 'relay';
      card.querySelector('[data-a="load"]').disabled = busy || !st || !st.packValid || sync === 'ok';
      card.querySelector('[data-a="identify"]').disabled = busy;
    }
    const selSim = slots.selector && slots.selector.mode === 'sim';
    $('knobCtl').hidden = !selSim;

    const label = busy ? 'Sending…' : allOk ? 'Up to date' : anyReal ? 'Send to devices' : 'Send to simulator';
    for (const id of ['sendTop', 'sendMain']) {
      const b = $(id);
      b.textContent = label;
      b.disabled = busy;
      b.classList.toggle('calm', allOk && !busy);
    }
    $('devPip').hidden = allOk;
    $('showNowBtn').disabled = busy;

    const sign = slots.sign, sel = slots.selector;
    let note;
    if (!sign || !sel) note = 'Starting…';
    else if (!anyReal) note = 'No hardware connected. You are driving a simulator of both devices: turn the knob below to try your list.';
    else if (isReal(sign) && isReal(sel)) note = allOk ? 'Both devices hold the list shown in the editor.' : 'Press Send to copy the editor’s list to both devices.';
    else if (isReal(sel)) note = 'Selector connected. It is not linked to a sign right now, so the sign shown here is simulated.';
    else note = 'Sign connected. The selector shown here is simulated, and its knob drives the real sign. Connect the selector too before relying on it: both need the same list.';
    $('sendNote').textContent = note;
    $('sendTitle').textContent = anyReal ? 'Devices' : 'Devices (simulated)';

    // A connected device holding some other list
    const dn = $('diffNotice');
    const other = KINDS.map(function (k) { return slots[k]; }).filter(function (s) { return isReal(s) && syncOf(s) === 'diff' && s.deviceCfg && !s.dismissed; })[0];
    dn.hidden = !other;
    if (other) {
      dn.textContent = '';
      dn.appendChild(el('span', '', 'The ' + other.kind + ' holds a different list: “' + other.deviceCfg.name + '”, ' + other.deviceCfg.statuses.length + ' statuses.'));
      const box = el('span', 'btnrow');
      const a = el('button', 'btn small', 'Load it into the editor');
      a.type = 'button';
      a.addEventListener('click', function () { loadFromDevice(other); });
      const b = el('button', 'btn small ghost', 'Keep mine');
      b.type = 'button';
      b.addEventListener('click', function () { other.dismissed = true; dirty.devices = true; invalidate(); });
      box.appendChild(a); box.appendChild(b);
      dn.appendChild(box);
    }
    renderDiag();
  }

  function renderDiag() {
    if (!$('diag').open) return;
    const t = $('diagInfo');
    t.textContent = '';
    function row(k, a, b) {
      const tr = el('tr');
      tr.appendChild(el('th', '', k)); tr.appendChild(el('td', '', a)); tr.appendChild(el('td', '', b));
      t.appendChild(tr);
    }
    function col(fn) { return KINDS.map(function (k) { const s = slots[k]; return s && s.dev.info ? fn(s, s.dev.info, s.dev.state || {}) : '—'; }); }
    function hex(v) { return v === undefined ? '—' : ('00000000' + (v >>> 0).toString(16)).slice(-8); }
    let r = ['Sign', 'Selector']; row('', r[0], r[1]);
    r = col(function (s, i) { return i.name; }); row('Name', r[0], r[1]);
    r = col(function (s) { return s.dev.transport.label || s.mode; }); row('Link', r[0], r[1]);
    r = col(function (s, i) { return i.fwMajor + '.' + i.fwMinor + ' / protocol ' + i.proto; }); row('Firmware', r[0], r[1]);
    r = col(function (s, i) { return i.imgW + ' × ' + i.imgH; }); row('Screen', r[0], r[1]);
    r = col(function (s, i) { return i.maxPayload + ' B frames, ' + i.linkMtu + ' B writes'; }); row('Link size', r[0], r[1]);
    r = col(function (s, i) { return (s.packBytes ? (s.packBytes / 1024).toFixed(1) + ' of ' : '') + Math.floor(i.packCapacity / 1024) + ' kB'; }); row('Storage', r[0], r[1]);
    r = col(function (s, i, st) { return hex(st.configId); }); row('List id', r[0], r[1]);
    row('Editor id', hex(cfgId), '');
    r = col(function (s, i, st) { return st.battMv ? st.battMv + ' mV' : '—'; }); row('Battery', r[0], r[1]);
    if (dirty.log) {
      const box = $('logBox');
      box.textContent = logLines.join('\n');
      box.scrollTop = box.scrollHeight;
      dirty.log = false;
    }
  }

  // ───────── settings ─────────
  function fillSettings() {
    $('sBright').value = String(cfg.brightness);
    $('oBright').textContent = cfg.brightness + '%';
    $('sDelay').value = String(cfg.selector.sendDelayMs);
    $('oDelay').textContent = (cfg.selector.sendDelayMs / 1000).toFixed(1) + ' s';
    $('sLight').value = String(Math.min(30, cfg.selector.lightSecs));
    $('oLight').textContent = cfg.selector.lightSecs ? cfg.selector.lightSecs + ' s after a change' : 'never on';
    $('sScreen').value = String(Math.min(60, cfg.selector.screenSecs));
    $('oScreen').textContent = cfg.selector.screenSecs + ' s';
    if (document.activeElement !== $('sName')) $('sName').value = cfg.name;
  }

  function bindSettings() {
    function range(id, apply) {
      $(id).addEventListener('input', function () { apply(Number($(id).value)); fillSettings(); commit(); });
    }
    range('sBright', function (v) { cfg.brightness = v; });
    range('sDelay', function (v) { cfg.selector.sendDelayMs = v; });
    range('sLight', function (v) { cfg.selector.lightSecs = v; });
    range('sScreen', function (v) { cfg.selector.screenSecs = v; });
    $('sDefault').addEventListener('change', function () { cfg.defaultIndex = Number($('sDefault').value) || 0; commit(); });
    $('sName').addEventListener('input', function () { cfg.name = $('sName').value; commit(); });
    $('exportBtn').addEventListener('click', exportFile);
    $('importBtn').addEventListener('click', function () { $('importFile').click(); });
    $('importFile').addEventListener('change', function () {
      const f = $('importFile').files[0];
      $('importFile').value = '';
      if (!f) return;
      const rd = new FileReader();
      rd.onload = function () {
        let o = null;
        try { o = JSON.parse(String(rd.result)); } catch (e) { o = null; }
        if (!o || !Array.isArray(o.statuses) || !o.statuses.length) { toast('That file is not a saved list.', { bad: true }); return; }
        replaceConfig(o, 'Opened “' + M.normalize(o).name + '”.');
      };
      rd.readAsText(f);
    });
    $('resetBtn').addEventListener('click', function () { replaceConfig(M.defaultConfig(), 'Back to the example list.'); });
  }

  function exportFile() {
    const text = JSON.stringify(M.normalize(cfg), null, 2);
    const name = (cfg.name || 'door-sign').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'door-sign';
    try {
      const a = el('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = name + '.doorsign.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      toast('Saved ' + a.download + '.');
    } catch (e) {
      toast('This viewer blocks downloads. Open the page in Chrome or Edge to save a file.', { bad: true, ms: 6000 });
    }
  }

  // ───────── tabs and frame loop ─────────
  function setTab(name) {
    tab = name;
    for (const n of ['edit', 'devices', 'settings']) {
      $('tab-' + n).hidden = n !== name;
      $('tabbtn-' + n).setAttribute('aria-selected', n === name ? 'true' : 'false');
    }
    dirty.devices = true;
    invalidate();
  }

  let pending = false;
  function invalidate() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(frame);
  }
  function frame() {
    pending = false;
    if (dirty.list) { renderList(); dirty.list = false; dirty.editor = true; }
    if (dirty.editor) { fillEditor(); dirty.editor = false; }
    if (dirty.devices) { renderDevices(); dirty.devices = false; }
    else if (dirty.log) renderDiag();
    if (tab === 'edit') drawPreview();
    if (tab === 'devices' && drawDevices()) invalidate();
  }

  // ───────── start ─────────
  function bindDevices() {
    $('sendTop').addEventListener('click', function () { sendAll(); });
    $('sendMain').addEventListener('click', function () { sendAll(); });
    $('bleBtn').addEventListener('click', function () { connectHardware('ble'); });
    $('usbBtn').addEventListener('click', function () { connectHardware('usb'); });
    for (const kind of KINDS) {
      const card = $('dev-' + kind);
      card.querySelector('[data-a="identify"]').addEventListener('click', function () {
        const s = slots[kind];
        if (s) s.dev.identify().catch(function (e) { toast(e.message, { bad: true }); });
      });
      card.querySelector('[data-a="load"]').addEventListener('click', function () { if (slots[kind]) loadFromDevice(slots[kind]); });
      card.querySelector('[data-a="disconnect"]').addEventListener('click', function () { if (slots[kind]) slots[kind].dev.close(); });
    }
    function turn(n) { if (slots.selector && slots.selector.mode === 'sim') sims.selector.turn(n); }
    function press() { if (slots.selector && slots.selector.mode === 'sim') sims.selector.press(); }
    $('turnL').addEventListener('click', function () { turn(-1); });
    $('turnR').addEventListener('click', function () { turn(1); });
    $('pressBtn').addEventListener('click', press);
    const cv = $('cvSel');
    cv.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { turn(-1); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { turn(1); e.preventDefault(); }
      else if (e.key === 'Enter' || e.key === ' ') { press(); e.preventDefault(); }
    });
    let wheelAt = 0;
    cv.addEventListener('wheel', function (e) {
      if (!slots.selector || slots.selector.mode !== 'sim') return;
      e.preventDefault();
      const now = performance.now();
      if (now - wheelAt < 90) return;
      wheelAt = now;
      turn(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    cv.addEventListener('click', function () { cv.focus(); press(); });
    $('diag').addEventListener('toggle', function () { dirty.log = true; dirty.devices = true; invalidate(); });
    $('copyLog').addEventListener('click', function () {
      const text = logLines.join('\n');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast('Log copied.'); }, function () { toast('Select the log and copy it by hand.'); });
      else toast('Select the log and copy it by hand.');
    });
    $('clearLog').addEventListener('click', function () { logLines.length = 0; dirty.log = true; invalidate(); });
  }

  async function start() {
    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab); });
    });
    buildSwatches();
    bindEditor();
    bindSettings();
    bindDevices();
    fillSettings();
    saveSoon();
    window.addEventListener('resize', invalidate);

    fontOk = await R.ready();
    R.clearCache();

    const sup = TR.support();
    const hw = $('hwNotice');
    if (!sup.bluetooth && !sup.serial) {
      hw.hidden = false;
      hw.textContent = sup.secure
        ? 'This browser cannot reach hardware, so only the simulator is available here. To update real devices, open this page in Chrome or Edge on a computer or Android phone (Bluefy on an iPhone).'
        : 'Hardware links are off because this page is not on a secure address. Open it over https or from localhost. The simulator works here.';
    }
    $('bleBtn').disabled = !sup.bluetooth;
    $('usbBtn').disabled = !sup.serial;
    $('aboutLine').textContent = 'Door Sign Setup ' + VERSION + ' · link protocol ' + PR.PROTO_VERSION +
      ' · Bluetooth ' + (sup.bluetooth ? 'available' : 'not available') + ' · USB ' + (sup.serial ? 'available' : 'not available') +
      (fontOk ? '' : ' · sign typeface failed to load, using a fallback');

    sims.sign.onChange = sims.selector.onChange = function () { dirty.devices = true; invalidate(); };
    await attachSim('sign');
    await attachSim('selector');
    await sendAll({ quiet: true });          // give the simulator the current list
    logLines.length = 0;
    invalidate();
    document.documentElement.dataset.ready = '1';
  }

  DS.app = {
    start: start, adopt: adopt, sendAll: sendAll, setTab: setTab, buildPack: buildPack, slots: slots, sims: sims,
    get config() { return cfg; }, get configId() { return cfgId; }, syncOf: syncOf,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { start(); });
  else start();
})(globalThis.DS = globalThis.DS || {});

/* Links to real hardware: Bluetooth LE (the Nordic UART service) and USB
 * serial. Each returns a transport for DS.proto.Device:
 *   write(bytes) -> Promise, close() -> Promise, onData(bytes), onClose().
 * Both browser APIs need a secure page (https or localhost) and a user click.
 */
(function (DS) {
  'use strict';

  const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  const NUS_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';   // app -> device (write)
  const NUS_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';   // device -> app (notify)

  function support() {
    const nav = typeof navigator === 'undefined' ? {} : navigator;
    return {
      secure: typeof window !== 'undefined' && window.isSecureContext === true,
      bluetooth: !!(nav.bluetooth && nav.bluetooth.requestDevice),
      serial: !!(nav.serial && nav.serial.requestPort),
    };
  }

  async function openBluetooth(dev) {
    const t = {
      label: 'Bluetooth', name: dev.name || '', onData: null, onClose: null,
      chunk: 20,                                  // safe before the link size is known
    };
    let closed = false;
    function gone() {
      if (closed) return;
      closed = true;
      dev.removeEventListener('gattserverdisconnected', gone);
      if (t.onClose) t.onClose();
    }
    const server = await dev.gatt.connect();
    let rx, tx;
    try {
      const svc = await server.getPrimaryService(NUS);
      rx = await svc.getCharacteristic(NUS_RX);
      tx = await svc.getCharacteristic(NUS_TX);
      tx.addEventListener('characteristicvaluechanged', function (ev) {
        const v = ev.target.value;
        if (t.onData) t.onData(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)));
      });
      await tx.startNotifications();
    } catch (e) {
      try { dev.gatt.disconnect(); } catch (e2) { /* already gone */ }
      throw e;
    }
    dev.addEventListener('gattserverdisconnected', gone);
    const fast = !!(rx.properties && rx.properties.writeWithoutResponse && rx.writeValueWithoutResponse);
    let chain = Promise.resolve();
    // The device reports the largest write its link accepts; use it once known.
    t.setChunk = function (n) { t.chunk = Math.max(20, Math.min(244, n | 0)); };
    t.write = function (bytes) {
      const p = chain.then(async function () {
        if (closed) throw new Error('Not connected');
        for (let o = 0; o < bytes.length; o += t.chunk) {
          const piece = bytes.slice(o, o + t.chunk);
          if (fast) await rx.writeValueWithoutResponse(piece);
          else await rx.writeValue(piece);
        }
      });
      chain = p.catch(function () {});
      return p;
    };
    t.close = function () {
      if (!closed) { try { dev.gatt.disconnect(); } catch (e) { /* already gone */ } gone(); }
      return Promise.resolve();
    };
    return t;
  }

  // Shows the browser's device chooser, limited to signs and selectors.
  async function connectBluetooth() {
    const dev = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: 'DoorSign' }, { namePrefix: 'DoorSel' }, { services: [NUS] }],
      optionalServices: [NUS],
    });
    return openBluetooth(dev);
  }

  async function openSerial(port) {
    await port.open({ baudRate: 115200, bufferSize: 8192 });
    try { await port.setSignals({ dataTerminalReady: true, requestToSend: false }); } catch (e) { /* not all adapters */ }
    const t = { label: 'USB', name: '', onData: null, onClose: null, setChunk: function () {} };
    let closed = false;
    let reader = null;
    const writer = port.writable.getWriter();
    async function finish() {
      if (closed) return;
      closed = true;
      try { if (reader) await reader.cancel(); } catch (e) { /* ignore */ }
      try { writer.releaseLock(); } catch (e) { /* ignore */ }
      try { await port.close(); } catch (e) { /* ignore */ }
      if (t.onClose) t.onClose();
    }
    (async function pump() {
      try {
        while (!closed && port.readable) {
          reader = port.readable.getReader();
          try {
            for (;;) {
              const r = await reader.read();
              if (r.done) break;
              if (r.value && r.value.length && t.onData) t.onData(r.value);
            }
          } finally {
            try { reader.releaseLock(); } catch (e) { /* ignore */ }
            reader = null;
          }
          if (closed) break;
        }
      } catch (e) { /* unplugged */ }
      finish();
    })();
    let chain = Promise.resolve();
    t.write = function (bytes) {
      const p = chain.then(function () {
        if (closed) throw new Error('Not connected');
        return writer.write(bytes);
      });
      chain = p.catch(function () {});
      return p;
    };
    t.close = finish;
    return t;
  }

  async function connectSerial() {
    const port = await navigator.serial.requestPort({});
    return openSerial(port);
  }

  DS.transports = {
    support: support, connectBluetooth: connectBluetooth, connectSerial: connectSerial,
    openBluetooth: openBluetooth, openSerial: openSerial, NUS: NUS, NUS_RX: NUS_RX, NUS_TX: NUS_TX,
  };
})(globalThis.DS = globalThis.DS || {});

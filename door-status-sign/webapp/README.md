# Door sign setup page

A web page for writing the list of statuses and loading it into the sign and the selector. Day-to-day use needs only the knob; this page is for changing the list.

It is a static page with no server, no account and no build step. The whole app is also packed into one file, `dist/door-sign-setup.html`, which can be opened, copied or hosted on its own.

**Tested against a simulator only.** No hardware exists yet. The page has been tested in headless Chromium against the built-in simulator of both devices, and the firmware core has been tested against the same simulator byte for byte. The Bluetooth and USB links have never carried data to a real board.

## Using it

1. Open `dist/door-sign-setup.html` in Chrome or Edge. With nothing connected it drives the simulator, so everything can be tried first.
2. On the **Statuses** page, write each status: up to 3 lines of text, an optional caption, a light colour and brightness, and whether the light is on at all. The pictures show what each device will display. Up to 16 statuses.
3. On the **Devices** page, connect the sign and the selector, then press **Send to devices**. Both must hold the same list.
4. **Save to a file** keeps a copy of the list (`.doorsign.json`); **Open a file** loads one. The page also remembers the list in the browser.

Other controls on the Devices page: show a status on the sign straight from the page, flash a device's light to identify it, read a device's list back into the editor, and a diagnostics log of every message exchanged.

## Connecting to real devices

| Link | Works in | Notes |
|---|---|---|
| Bluetooth | Chrome or Edge on Windows, macOS, Linux, ChromeOS and Android | The devices advertise as `DoorSign` and `DoorSel` |
| USB | Chrome or Edge on a computer | Through the XIAO's own USB-C socket, which is only reachable with the housing open |
| Through the selector | Any of the above | If only the selector is connected, the page reaches the sign through the selector's own link to it |
| iPhone or iPad | The Bluefy browser, Bluetooth only | Safari has no Bluetooth access. Bluefy needs the page on an https address |

Browsers allow Bluetooth and USB only on a secure page: an `https://` address or `localhost`. Two ways to get one:

- **On a computer:** run `python3 -m http.server 8000` in this folder and open `http://localhost:8000/dist/door-sign-setup.html`. Opening the file directly may also work in Chrome; I have not checked.
- **On a phone:** host the single file on any https static host. Nothing is hosted yet.

Firefox and Safari can run the page and its simulator but cannot reach hardware.

## Files

| Path | Contents |
|---|---|
| `index.html`, `css/`, `fonts/` | The page |
| `js/model.js` | The list of statuses, its limits and its file format |
| `js/render.js` | Draws each status as the 1-bit pictures the devices show |
| `js/codec.js`, `js/pack.js` | Image coding and the binary "pack" sent to each device |
| `js/protocol.js` | The link protocol (see `../firmware/PROTOCOL.md`) |
| `js/transports.js` | Bluetooth and USB serial |
| `js/simdevice.js` | Simulator of the sign and the selector, used when no hardware is connected and by the tests |
| `js/app.js` | The user interface |
| `tools/build.js` | Packs everything into `dist/door-sign-setup.html` |
| `test/` | Tests |

## Tests and build

Needs Node. The browser tests also need Playwright with Chromium.

```sh
node test/node-test.js                                      # codec, pack, protocol, simulator
node test/browser-test.js                                   # the page, driven in headless Chromium
node tools/build.js                                         # rebuild dist/door-sign-setup.html
PAGE=dist/door-sign-setup.html node test/browser-test.js    # the same tests on the single file
```

Rebuild `dist/` after any change to the page, and rerun `../firmware/test/run.sh` after any change to the protocol, the pack format or the simulator: it checks the firmware against them.

// Renders the CAD meshes with three.js in headless Chromium.
//   node run.js <mesh_dir> <tex_dir> <three_dir> <out_dir> [shot_name ...]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [MESH, TEX, THREE_DIR, OUT, ...ONLY] = process.argv.slice(2);
const ROOTS = { '/mesh/': MESH, '/tex/': TEX, '/three/': THREE_DIR };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.stl': 'model/stl' };

const WALL = { axis: 'z', at: -2.5, color: 0xd6d3cc };
const DESK = { axis: 'y', at: 0, color: 0x6f6257 };
const INSIDE = ['cell_1', 'cell_2', 'main_board', 'standoffs', 'ble_module'];
const SHOTS = {
  'sign-front-red': { size: [2000, 1500], units: [{ unit: 'sign', state: 'red', hide: INSIDE }], plane: WALL, cam: [0, 0, 760], target: [0, 0, 10], fov: 22, keyPos: [-200, 420, 620] },
  'sign-hero-red': { size: [2000, 1500], units: [{ unit: 'sign', state: 'red', hide: INSIDE }], plane: WALL, cam: [-330, 90, 560], target: [0, -4, 8], fov: 24 },
  'sign-hero-green': { size: [2000, 1500], units: [{ unit: 'sign', state: 'green', hide: INSIDE }], plane: WALL, cam: [-330, 90, 560], target: [0, -4, 8], fov: 24 },
  'sign-edge-detail': { size: [2000, 1500], units: [{ unit: 'sign', state: 'amber', hide: INSIDE }], plane: WALL, cam: [-178, -150, 150], target: [-70, -52, 12], fov: 24 },
  'sign-rear': { size: [2000, 1500], units: [{ unit: 'sign', state: 'off', hide: ['wall_plate', 'studs'] }, { unit: 'sign', state: 'off', hide: ['frame', 'rear_cover', 'window', 'diffuser', 'led_board', 'leds', 'gasket', 'panel', 'panel_tail', 'foam', 'chassis', 'chassis_screws', 'cell_1', 'cell_2', 'main_board', 'usb_c', 'ble_module', 'standoffs'], pos: [0, 0, -70] }], cam: [330, 150, -620], target: [0, 0, -20], fov: 24, keyPos: [300, 420, -520], bloom: false, background: 0xe9e7e2 },
  'sign-inside': { size: [2000, 1500], units: [{ unit: 'sign', state: 'off', hide: ['rear_cover', 'wall_plate', 'studs'] }], cam: [150, 170, -600], target: [0, 0, 8], fov: 24, keyPos: [200, 420, -520], bloom: false },
  'sign-exploded': { size: [2000, 1500], units: [{ unit: 'sign', state: 'red', explode: 3.0 }], cam: [-760, 330, 560], target: [0, -6, -30], fov: 24, keyPos: [-300, 520, 420], bloomStrength: 0.1 },
  'selector-hero-red': { size: [2000, 1500], units: [{ unit: 'selector', state: 'red' }], plane: DESK, cam: [-150, 175, 215], target: [0, 15, 0], fov: 22, keyPos: [-240, 420, 260] },
  'selector-top-green': { size: [1600, 1600], units: [{ unit: 'selector', state: 'green' }], plane: DESK, cam: [0, 420, 105], target: [0, 20, 0], fov: 16, keyPos: [-260, 420, 320], env: 0.45 },
  'selector-side': { size: [2000, 1100], units: [{ unit: 'selector', state: 'amber' }], plane: DESK, cam: [0, 26, 430], target: [0, 17, 0], fov: 15, keyPos: [-240, 420, 360] },
  'selector-exploded': { size: [1500, 2000], units: [{ unit: 'selector', state: 'red', explode: 1.55 }], cam: [-330, 240, 430], target: [0, 78, 0], fov: 24, keyPos: [-240, 520, 360], bloomStrength: 0.1 },
  'family': { size: [2000, 1300], units: [{ unit: 'sign', state: 'red', pos: [0, 150, -150], hide: INSIDE }, { unit: 'selector', state: 'red', pos: [150, 0, 60] }], plane: DESK, plane2: { axis: 'z', at: -152.5, color: 0xd6d3cc }, cam: [-150, 170, 560], target: [45, 88, -70], fov: 24, keyPos: [-300, 560, 520] },
};

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(__dirname, url);
  for (const [pre, root] of Object.entries(ROOTS)) if (url.startsWith(pre)) file = path.join(root, url.slice(pre.length));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(data);
  });
});

(async () => {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const port = server.address().port;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  for (const [name, cfg] of Object.entries(SHOTS)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const page = await browser.newPage({ viewport: { width: cfg.size[0], height: cfg.size[1] }, deviceScaleFactor: 1 });
    page.on('console', (m) => { if (m.type() === 'error') console.log('  page error:', m.text()); });
    page.on('pageerror', (e) => console.log('  page exception:', e.message));
    await page.goto(`http://127.0.0.1:${port}/scene.html`);
    await page.waitForFunction('window.ready === true', null, { timeout: 60000 });
    const t = Date.now();
    await page.evaluate((c) => window.renderShot(c), cfg);
    await page.locator('canvas').screenshot({ path: path.join(OUT, `${name}.png`) });
    console.log(name, `${((Date.now() - t) / 1000).toFixed(1)} s`);
    await page.close();
  }
  await browser.close(); server.close();
})();

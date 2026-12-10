// PC test for the firmware core. It replays what the web app's simulated
// devices do (vectors.txt, written by gen-vectors.js) against the C++ code
// that runs on the boards, byte for byte, and adds tests for the parts the
// simulator does not have: the flash store, the knob decoder and timeouts.
//
//   ./run.sh        (or: g++ -std=c++11 -I../libraries/DoorSignCore/src ... )
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <fstream>
#include <functional>
#include <map>
#include <memory>
#include <sstream>
#include <string>
#include <vector>

#include "DoorSignCore.h"

using namespace ds;
typedef std::vector<uint8_t> Bytes;

static int g_checks = 0, g_failures = 0;
static std::string g_where;
#define CHECK(cond, ...) do { g_checks++; if (!(cond)) { g_failures++; \
  std::printf("FAIL [%s] %s:%d  ", g_where.c_str(), __FILE__, __LINE__); std::printf(__VA_ARGS__); std::printf("\n"); \
  if (g_failures > 25) { std::printf("too many failures\n"); std::exit(1); } } } while (0)

static Bytes unhex(const std::string& s) {
  Bytes out;
  if (s == "-") return out;
  for (size_t i = 0; i + 1 < s.size(); i += 2) out.push_back((uint8_t)std::strtoul(s.substr(i, 2).c_str(), nullptr, 16));
  return out;
}
static std::string tohex(const uint8_t* p, size_t n) {
  static const char* d = "0123456789abcdef";
  std::string s;
  for (size_t i = 0; i < n; i++) { s += d[p[i] >> 4]; s += d[p[i] & 15]; }
  return s.empty() ? "-" : s;
}
static std::string crcHex(uint32_t c) { char b[16]; std::snprintf(b, sizeof(b), "%08x", (unsigned)c); return b; }

// ------------------------------------------------------------ test doubles
struct Clock { uint32_t now = 0xFFFFF000u; };            // starts just before the 32-bit wrap on purpose

struct TestHal : Hal {
  explicit TestHal(Clock& c) : clock(c) {}
  uint32_t millis() override { return clock.now; }
  void battery(uint16_t& m, uint8_t& p, uint8_t& pw) override { m = mv; p = pct; pw = power; }
  Clock& clock;
  uint16_t mv = 3920;
  uint8_t pct = 74, power = 0;
};

struct QLink : Link {
  explicit QLink(uint16_t m = 180) : m_(m) {}
  void send(const uint8_t* d, size_t n) override { out.push_back(Bytes(d, d + n)); }
  uint16_t mtu() override { return m_; }
  std::deque<Bytes> out;
  uint16_t m_;
};

// NOR flash: erase sets a sector to FF, programming can only clear bits.
struct FakeFlash : FlashDev {
  explicit FakeFlash(size_t bytes) : mem(bytes, 0xA5) {}   // not erased, like a chip with old contents
  bool read(uint32_t a, uint8_t* d, uint32_t n) override {
    if (a + n > mem.size()) return false;
    std::memcpy(d, &mem[a], n);
    return true;
  }
  bool program(uint32_t a, const uint8_t* s, uint32_t n) override {
    if (a + n > mem.size()) return false;
    if (failAfter >= 0 && failAfter-- == 0) return false;
    for (uint32_t i = 0; i < n; i++) {
      if ((mem[a + i] & s[i]) != s[i]) notErased++;        // programming over data that was not erased
      mem[a + i] &= s[i];
    }
    return true;
  }
  bool eraseSector(uint32_t s) override {
    if ((s + 1) * 4096 > mem.size()) return false;
    std::memset(&mem[s * 4096], 0xFF, 4096);
    erases++;
    return true;
  }
  Bytes mem;
  int notErased = 0, erases = 0, failAfter = -1;
};

struct Collect : FrameSink {
  struct F { uint8_t type, seq; Bytes payload; };
  void onFrame(const Frame& f) override { frames.push_back(F{ f.type, f.seq, Bytes(f.payload, f.payload + f.len) }); }
  std::vector<F> frames;
};

static uint32_t screenCrc(Device& d) { return crc32(d.frame(), stride(d.width()) * d.height()); }

// A device plus everything it needs, with either kind of store.
struct Rig {
  Rig(Clock& c, bool sign, uint16_t w, uint16_t h, uint32_t cap, const std::string& name, bool useFlash,
      std::shared_ptr<FakeFlash> chip = nullptr)
      : hal(c), fb(stride(w) * h) {
    if (useFlash) {
      const uint32_t sectors = cap / 4096;
      flash = chip ? chip : std::make_shared<FakeFlash>((2 + 2 * sectors) * 4096);
      fstore.reset(new FlashPackStore(*flash, sectors));
      fstore->begin();
      store = fstore.get();
    } else {
      a.resize(cap); b.resize(cap);
      rstore.reset(new RamPackStore(a.data(), b.data(), cap));
      store = rstore.get();
    }
    if (sign) { signDev.reset(new SignDevice(hal, *store, fb.data(), name.c_str(), w, h)); dev = signDev.get(); }
    else { selDev.reset(new SelectorDevice(hal, *store, fb.data(), name.c_str(), w, h)); dev = selDev.get(); }
    dev->begin();
  }
  TestHal hal;
  Bytes fb, a, b;
  std::shared_ptr<FakeFlash> flash;
  std::unique_ptr<FlashPackStore> fstore;
  std::unique_ptr<RamPackStore> rstore;
  PackStore* store = nullptr;
  std::unique_ptr<SignDevice> signDev;
  std::unique_ptr<SelectorDevice> selDev;
  Device* dev = nullptr;
};

// ------------------------------------------------------------ vector file
struct Line { char tag; std::vector<std::string> f; int no; };

static std::vector<Line> loadVectors(const std::string& path) {
  std::vector<Line> out;
  std::ifstream in(path.c_str());
  if (!in) { std::printf("cannot open %s (run gen-vectors.js first)\n", path.c_str()); std::exit(2); }
  std::string s;
  int no = 0;
  while (std::getline(in, s)) {
    no++;
    if (s.empty() || s[0] == '#') continue;
    Line l; l.tag = s[0]; l.no = no;
    std::istringstream is(s.substr(1));
    std::string tok;
    while (is >> tok) l.f.push_back(tok);
    out.push_back(l);
  }
  return out;
}

// ------------------------------------------------------------ basics
static void testChecksums() {
  g_where = "checksums";
  const uint8_t* s = (const uint8_t*)"123456789";
  CHECK(crc16(s, 9) == 0x29B1, "crc16");
  CHECK(crc32(s, 9) == 0xCBF43926u, "crc32");
  CHECK(crc32(s + 4, 5, crc32(s, 4)) == 0xCBF43926u, "crc32 in two parts");
}

static void testImages(const std::vector<Line>& v) {
  int n = 0;
  for (const Line& l : v) {
    if (l.tag != 'I') continue;
    g_where = "image line " + std::to_string(l.no);
    const uint16_t w = (uint16_t)std::stoi(l.f[0]), h = (uint16_t)std::stoi(l.f[1]);
    const Bytes enc = unhex(l.f[2]);
    const size_t pieces[] = { 1, 7, 100000 };
    for (size_t piece : pieces) {
      Bytes out(stride(w) * h + 8, 0xEE);                  // 8 guard bytes
      ImageDecoder dec;
      dec.begin(out.data(), w, h);
      bool ok = true;
      for (size_t o = 0; o < enc.size() && ok; o += piece) ok = dec.feed(&enc[o], std::min(piece, enc.size() - o));
      ok = dec.finish() && ok;
      for (size_t g = 0; g < 8; g++) CHECK(out[stride(w) * h + g] == 0xEE, "wrote past the image");
      if (l.f[3] == "FAIL") CHECK(!ok, "accepted a malformed image");
      else CHECK(ok && crcHex(crc32(out.data(), stride(w) * h)) == l.f[3], "decoded image differs (piece %zu)", piece);
    }
    n++;
  }
  g_where = "images";
  CHECK(n >= 10, "expected image vectors, found %d", n);
}

static void testParser(const std::vector<Line>& v) {
  for (size_t i = 0; i < v.size(); i++) {
    if (v[i].tag != 'P') continue;
    g_where = "parser line " + std::to_string(v[i].no);
    const Bytes stream = unhex(v[i].f[0]);
    std::vector<Line> want;
    for (size_t k = i + 1; k < v.size() && v[k].tag == 'F'; k++) want.push_back(v[k]);
    const size_t pieces[] = { 1, 3, 64, 100000 };
    for (size_t piece : pieces) {
      FrameParser p;
      Collect c;
      for (size_t o = 0; o < stream.size(); o += piece) p.push(&stream[o], std::min(piece, stream.size() - o), c);
      CHECK(c.frames.size() == want.size(), "frames: got %zu, want %zu (piece %zu)", c.frames.size(), want.size(), piece);
      for (size_t k = 0; k < want.size() && k < c.frames.size(); k++) {
        CHECK(c.frames[k].type == std::stoi(want[k].f[0]) && c.frames[k].seq == std::stoi(want[k].f[1]) &&
              c.frames[k].payload == unhex(want[k].f[2]), "frame %zu differs", k);
      }
      CHECK(p.errors > 0, "corruption went unnoticed");
    }
  }
  g_where = "frames";
  uint8_t buf[DS_FRAME_MAX];
  uint8_t payload[DS_MAX_PAYLOAD];
  for (int i = 0; i < DS_MAX_PAYLOAD; i++) payload[i] = (uint8_t)i;
  const size_t n = encodeFrame(buf, 0x05, 200, payload, DS_MAX_PAYLOAD);
  CHECK(n == DS_FRAME_MAX, "largest frame is %zu bytes", n);
  FrameParser p; Collect c;
  for (int rep = 0; rep < 3; rep++) p.push(buf, n, c);
  CHECK(c.frames.size() == 3 && c.frames[2].payload.size() == DS_MAX_PAYLOAD, "largest frame, three in a row");
}

// ------------------------------------------------------------ transcripts
static int runTranscript(const std::vector<Line>& v, size_t start, bool useFlash) {
  Clock clock;
  std::unique_ptr<Rig> rig;
  std::unique_ptr<QLink> link;
  int frames = 0;
  const std::string name = v[start].f[0] + (useFlash ? " (flash store)" : " (RAM store)");
  auto drained = [&](const Line& l) {
    if (link && !link->out.empty()) {
      CHECK(false, "line %d: device sent a frame the simulator did not: %s", l.no,
            tohex(link->out.front().data(), link->out.front().size()).c_str());
      link->out.clear();
    }
  };
  for (size_t i = start + 1; i < v.size(); i++) {
    const Line& l = v[i];
    if (l.tag == 'T' || l.tag == 'X') break;
    g_where = name + " line " + std::to_string(l.no);
    if (l.tag != '<') drained(l);
    switch (l.tag) {
      case 'K':
        rig.reset(new Rig(clock, l.f[0] == "sign", (uint16_t)std::stoi(l.f[1]), (uint16_t)std::stoi(l.f[2]),
                          (uint32_t)std::stoul(l.f[3]), l.f[5], useFlash));
        link.reset(new QLink((uint16_t)std::stoi(l.f[4])));
        rig->dev->attach(*link);
        break;
      case 'B': rig->hal.mv = (uint16_t)std::stoi(l.f[0]); rig->hal.pct = (uint8_t)std::stoi(l.f[1]); break;
      case '>': { const Bytes b = unhex(l.f[0]); rig->dev->onBytes(*link, b.data(), b.size()); break; }
      case '<': {
        const Bytes want = unhex(l.f[0]);
        if (link->out.empty()) { CHECK(false, "device sent nothing; simulator sent %s", l.f[0].substr(0, 40).c_str()); break; }
        const Bytes got = link->out.front();
        link->out.pop_front();
        CHECK(got == want, "frame differs\n   got  %s\n   want %s", tohex(got.data(), got.size()).substr(0, 96).c_str(),
              l.f[0].substr(0, 96).c_str());
        frames++;
        break;
      }
      case 'D':
        if (l.f[0] != "none") CHECK(crcHex(screenCrc(*rig->dev)) == l.f[0], "screen differs");
        break;
      case 'L': {
        const Light g = rig->dev->light();
        CHECK(g.on == (l.f[0] == "1") && g.r == std::stoi(l.f[1]) && g.g == std::stoi(l.f[2]) && g.b == std::stoi(l.f[3]) &&
              g.level == std::stoi(l.f[4]) && g.master == std::stoi(l.f[5]),
              "light is on=%d %d,%d,%d level %d master %d", g.on, g.r, g.g, g.b, g.level, g.master);
        break;
      }
      case 'S':
        if (l.f[0] == "turn") rig->selDev->turn(std::stoi(l.f[1]));
        else rig->selDev->press();
        break;
      case 'A':
        for (int t = std::stoi(l.f[0]); t > 0; t -= 5) { clock.now += 5; rig->dev->poll(); }
        break;
      default: break;
    }
  }
  g_where = name;
  if (link) { Line end; end.no = -1; drained(end); }
  CHECK(frames > 100, "only %d frames compared", frames);
  if (useFlash && rig) CHECK(rig->flash->notErased == 0, "programmed %d bytes that were not erased", rig->flash->notErased);
  // What is stored must still be there, and shown, after a power cycle.
  if (useFlash && rig && rig->dev->hasPack()) {
    const uint32_t id = rig->dev->header().configId;
    Clock c2;
    Rig again(c2, rig->dev->kind() == KIND_SIGN, rig->dev->width(), rig->dev->height(), rig->store->capacity(), "again", true, rig->flash);
    CHECK(again.dev->hasPack() && again.dev->header().configId == id, "pack lost over a power cycle");
    uint8_t s[16];
    again.dev->stateBytes(s);
    CHECK(s[0] == 1 && s[2] == again.dev->header().defaultIndex, "power-up status not shown");
  }
  return frames;
}

// ------------------------------------------------------------ two devices
struct World;
struct Host : FrameSink {                     // the app's end of a link
  Host(World& w, uint8_t lo, uint8_t hi) : world(w), seq((uint8_t)(lo - 1)), seqMin(lo), seqMax(hi) {}
  void onFrame(const Frame& f) override {
    if (f.seq == 0 || f.type >= 0xC0) { events.push_back(Collect::F{ f.type, f.seq, Bytes(f.payload, f.payload + f.len) }); if (onEvent) onEvent(events.back()); }
    else replies.push_back(Collect::F{ f.type, f.seq, Bytes(f.payload, f.payload + f.len) });
  }
  Collect::F request(uint8_t type, const Bytes& payload);
  World& world;
  FrameParser parser;
  std::vector<Collect::F> events, replies;
  std::function<void(const Bytes&)> write;
  std::function<void(const Collect::F&)> onEvent;
  uint8_t seq, seqMin, seqMax;
};

struct World {
  World() : sign(clock, true, 800, 480, 491520, "DoorSign-SIM", true), sel(clock, false, 240, 240, 491520, "DoorSel-SIM", true),
            appSignLink(180), appSelLink(20), signSide(240), appSign(*this, 1, 255), appSel(*this, 1, 255), via(*this, 128, 254) {
    sign.dev->attach(appSignLink);
    sel.dev->attach(appSelLink);
    toSign.world = this;
    appSign.write = [this](const Bytes& b) { sign.dev->onBytes(appSignLink, b.data(), b.size()); };
    appSel.write = [this](const Bytes& b) { sel.dev->onBytes(appSelLink, b.data(), b.size()); };
    // The tunnel: frames for the sign go inside RELAY_DATA; what comes back arrives as EVT_RELAY.
    via.write = [this](const Bytes& b) {
      if (!tunnelOpen) { CHECK(appSel.request(T_RELAY_OPEN, Bytes()).type == T_ACK, "tunnel did not open"); tunnelOpen = true; }
      for (size_t o = 0; o < b.size(); o += DS_MAX_PAYLOAD) {   // as the app does: pieces a device accepts
        const Bytes piece(b.begin() + o, b.begin() + std::min<size_t>(b.size(), o + DS_MAX_PAYLOAD));
        CHECK(appSel.request(T_RELAY_DATA, piece).type == T_ACK, "tunnel refused data");
      }
    };
    appSel.onEvent = [this](const Collect::F& f) {
      if (f.type == T_EVT_RELAY_CLOSED) { tunnelOpen = false; tunnelClosedEvents++; }
      if (f.type == T_EVT_RELAY) via.parser.push(f.payload.data(), f.payload.size(), via);
    };
  }
  void link() { linked = true; sign.dev->attach(signSide); sel.selDev->signUp(toSign); pump(); }
  void unlink() { linked = false; sign.dev->detach(signSide); signSide.out.clear(); toSign.q.clear(); sel.selDev->signDown(); pump(); }
  void pump() {
    for (bool busy = true; busy;) {
      busy = false;
      while (!toSign.q.empty()) { Bytes b = toSign.q.front(); toSign.q.pop_front(); if (linked) sign.dev->onBytes(signSide, b.data(), b.size()); busy = true; }
      while (!signSide.out.empty()) { Bytes b = signSide.out.front(); signSide.out.pop_front(); if (linked) sel.selDev->onSignBytes(b.data(), b.size()); busy = true; }
      while (!appSignLink.out.empty()) { Bytes b = appSignLink.out.front(); appSignLink.out.pop_front(); appSign.parser.push(b.data(), b.size(), appSign); busy = true; }
      while (!appSelLink.out.empty()) { Bytes b = appSelLink.out.front(); appSelLink.out.pop_front(); appSel.parser.push(b.data(), b.size(), appSel); busy = true; }
    }
  }
  void pass(uint32_t ms) { for (uint32_t t = 0; t < ms; t += 5) { clock.now += 5; sign.dev->poll(); sel.dev->poll(); pump(); } }
  std::string snapshot() {
    std::ostringstream o;
    o << (int)sel.selDev->shown() << ' ' << (int)sel.selDev->footer() << ' ' << (int)sel.selDev->synced() << ' '
      << (sel.selDev->signLinked() ? 1 : 0) << ' ' << (int)sign.signDev->current() << ' '
      << (sel.dev->hasPack() ? crcHex(screenCrc(*sel.dev)) : "none") << ' ' << (sign.dev->hasPack() ? crcHex(screenCrc(*sign.dev)) : "none");
    return o.str();
  }
  struct ToSign : Link {                      // the selector's radio link to the sign
    void send(const uint8_t* d, size_t n) override { q.push_back(Bytes(d, d + n)); }
    uint16_t mtu() override { return 240; }
    std::deque<Bytes> q;
    World* world = nullptr;
  };
  Clock clock;
  Rig sign, sel;
  QLink appSignLink, appSelLink, signSide;
  ToSign toSign;
  Host appSign, appSel, via;
  bool linked = false, tunnelOpen = false;
  int tunnelClosedEvents = 0;
};

Collect::F Host::request(uint8_t type, const Bytes& payload) {
  seq = (uint8_t)(seq >= seqMax ? seqMin : seq + 1);
  uint8_t buf[DS_FRAME_MAX];
  if (payload.size() > DS_MAX_PAYLOAD) { CHECK(false, "test sent an oversized payload"); return Collect::F{ 0, 0, Bytes() }; }
  const size_t n = encodeFrame(buf, type, seq, payload.empty() ? nullptr : payload.data(), (uint16_t)payload.size());
  replies.clear();
  write(Bytes(buf, buf + n));
  world.pump();
  for (const Collect::F& f : replies) if (f.seq == seq) return f;
  CHECK(false, "no reply to request 0x%02x", type);
  return Collect::F{ 0, 0, Bytes() };
}

static void upload(Host& h, const Bytes& pack) {
  Bytes begin(12, 0);
  wr32(&begin[0], (uint32_t)pack.size());
  wr32(&begin[4], crc32(pack.data(), pack.size()));
  CHECK(h.request(T_PACK_BEGIN, begin).type == T_ACK, "PACK_BEGIN refused");
  for (size_t off = 0; off < pack.size();) {
    const size_t n = std::min<size_t>(236, pack.size() - off);
    Bytes p(4 + n);
    wr32(&p[0], (uint32_t)off);
    std::memcpy(&p[4], &pack[off], n);
    const Collect::F r = h.request(T_PACK_DATA, p);
    CHECK(r.type == T_ACK && r.payload.size() == 5, "PACK_DATA refused at %zu", off);
    if (r.type != T_ACK) return;
    off = rd32(&r.payload[1]);
  }
  CHECK(h.request(T_PACK_END, Bytes()).type == T_ACK, "PACK_END refused");
}

static void testScenario(const std::vector<Line>& v) {
  std::map<std::string, Bytes> packs;
  std::deque<Line> want;
  for (const Line& l : v) {
    if (l.tag == 'Z') packs[l.f[0]] = unhex(l.f[1]);
    if (l.tag == 'X') want.push_back(l);
  }
  g_where = "scenario";
  CHECK(packs.size() == 3 && want.size() >= 18, "scenario vectors missing");
  World w;
  auto check = [&](const char* label, uint32_t wait) {
    w.pass(wait);
    g_where = std::string("scenario: ") + label;
    if (want.empty()) { CHECK(false, "no more checkpoints"); return; }
    const Line l = want.front(); want.pop_front();
    std::string exp;
    for (size_t i = 1; i < l.f.size(); i++) exp += (i > 1 ? " " : "") + l.f[i];
    CHECK(l.f[0] == label, "checkpoint order: file has %s", l.f[0].c_str());
    const std::string got = w.snapshot();
    CHECK(got == exp, "\n   firmware  %s\n   simulator %s", got.c_str(), exp.c_str());
  };
  auto literal = [&](const char* label, const std::string& got) {
    g_where = std::string("scenario: ") + label;
    const Line l = want.front(); want.pop_front();
    std::string exp;
    for (size_t i = 1; i < l.f.size(); i++) exp += (i > 1 ? " " : "") + l.f[i];
    CHECK(l.f[0] == label && got == exp, "got %s, simulator %s", got.c_str(), exp.c_str());
  };
  const uint32_t turn = 560;
  w.appSign.request(T_HELLO, Bytes()); w.appSel.request(T_HELLO, Bytes());
  w.link(); check("linked-empty", 160);
  upload(w.appSign, packs["signA"]); check("sign-loaded", 160);
  upload(w.appSel, packs["selA"]); check("both-loaded", 160);
  w.sel.selDev->turn(2); check("turn-shown-not-sent", 60); check("turn-sent", turn);
  w.sel.selDev->turn(-3); check("wrapped", turn);
  w.sel.selDev->turn(1); w.sel.selDev->turn(1); w.sel.selDev->press(); w.pump(); check("press-sends-at-once", 160);
  CHECK(w.appSign.request(T_SET_STATUS, Bytes(1, 4)).type == T_ACK, "set"); check("sign-set-by-app-selector-follows", 160);
  w.unlink(); check("link-lost", 160);
  w.sel.selDev->turn(1); check("no-link", turn);
  w.link(); check("relinked-choice-resent", 260);
  upload(w.appSign, packs["signB"]); check("sign-has-another-list", 160);
  w.sel.selDev->turn(1); check("out-of-sync", turn);
  const Collect::F info = w.via.request(T_HELLO, Bytes());
  CHECK(info.type == T_INFO && info.payload.size() == 36, "no INFO through the tunnel");
  if (info.payload.size() == 36) {
    std::ostringstream o;
    o << (int)info.payload[1] << ' ' << rd16(&info.payload[8]) << ' ' << rd16(&info.payload[10]);
    literal("relay-hello", o.str());
  }
  upload(w.via, packs["signA"]); check("sign-reloaded-through-the-selector", 160);
  CHECK(w.via.request(T_SET_STATUS, Bytes(1, 2)).type == T_ACK, "set via tunnel"); check("set-through-the-selector", 160);
  CHECK(w.tunnelOpen && w.tunnelClosedEvents == 0, "tunnel should still be open");
  w.sel.selDev->turn(1); check("knob-closes-the-tunnel", turn);
  CHECK(w.tunnelClosedEvents == 1, "the app was not told the tunnel closed");
  literal("tunnel-open", w.tunnelOpen ? "1" : "0");
  CHECK(w.via.request(T_SET_STATUS, Bytes(1, 0)).type == T_ACK, "set after reopen"); check("tunnel-reopens", 160);
  w.sign.hal.pct = 10; w.sign.hal.mv = 3400; check("sign-battery-low", 61000);
  g_where = "scenario";
  CHECK(want.empty(), "%zu checkpoints not reached", want.size());

  // Sequence numbers: the selector's own requests stay in 1..127, the app's tunnelled ones in 128..254.
  g_where = "sequence ranges";
  struct Spy : FrameSink { void onFrame(const Frame& f) override { if (f.seq) seqs.push_back(f.seq); } std::vector<uint8_t> seqs; } spy;
  FrameParser sp;
  w.sel.selDev->press();
  while (!w.toSign.q.empty()) { Bytes b = w.toSign.q.front(); w.toSign.q.pop_front(); sp.push(b.data(), b.size(), spy); w.sign.dev->onBytes(w.signSide, b.data(), b.size()); w.pump(); }
  CHECK(!spy.seqs.empty(), "press sent nothing");
  for (uint8_t s : spy.seqs) CHECK(s >= 1 && s <= 127, "selector used sequence %d", s);
  for (int i = 0; i < 300; i++) { w.sel.selDev->press(); w.pump(); }
  CHECK(w.sel.selDev->footer() == FOOTER_ON_DOOR, "300 presses in a row");
}

// ------------------------------------------------------------ selector timeouts
static void testTimeouts(const std::vector<Line>& v) {
  g_where = "timeouts";
  Bytes selA, signA;
  for (const Line& l : v) if (l.tag == 'Z') { if (l.f[0] == "selA") selA = unhex(l.f[1]); if (l.f[0] == "signA") signA = unhex(l.f[1]); }
  World w;
  w.link();
  upload(w.appSign, signA); upload(w.appSel, selA); w.pass(100);
  CHECK(w.sel.selDev->footer() == FOOTER_ON_DOOR, "setup");
  // The sign stops answering but the link stays up: three tries, 3 s apart, then "no link".
  w.linked = false;
  w.sel.selDev->turn(1);
  w.pass(400);
  CHECK(w.sel.selDev->footer() == FOOTER_SENDING, "should be sending");
  w.pass(8000);
  CHECK(w.sel.selDev->footer() == FOOTER_SENDING, "gave up too early");
  w.pass(1500);
  CHECK(w.sel.selDev->footer() == FOOTER_NO_LINK, "did not give up: footer %d", w.sel.selDev->footer());
  // A second choice made while the first is still on its way is sent afterwards.
  w.toSign.q.clear(); w.linked = true;
  w.sel.selDev->turn(1); w.sel.selDev->press();           // request leaves, not yet delivered
  w.sel.selDev->turn(2); w.sel.selDev->press();           // while it is in flight
  const uint8_t wantIndex = w.sel.selDev->shown();
  w.pass(200);
  CHECK(w.sign.signDev->current() == wantIndex && w.sel.selDev->footer() == FOOTER_ON_DOOR,
        "sign shows %d, selector %d, footer %d", w.sign.signDev->current(), wantIndex, w.sel.selDev->footer());
  // The knob moves on while a send is in the air: the footer must not say
  // "on the door" for a choice the sign has not been given yet.
  w.sel.selDev->press();                                  // leaves, not yet delivered
  w.sel.selDev->turn(1);                                  // now showing the next one, pause running
  w.pump();                                               // the first send completes
  CHECK(w.sel.selDev->footer() == FOOTER_SENDING && w.sign.signDev->current() != w.sel.selDev->shown(),
        "footer %d while the sign still shows the old choice", w.sel.selDev->footer());
  w.pass(400);
  CHECK(w.sel.selDev->footer() == FOOTER_ON_DOOR && w.sign.signDev->current() == w.sel.selDev->shown(), "the newer choice was not sent");
  // The screen and the light go to sleep on their own timers (3 s and 1 s in this pack).
  CHECK(w.appSel.request(T_SET_STATUS, Bytes(1, 2)).type == T_ACK, "choose a status whose light is on");
  w.pass(100);
  w.sel.selDev->press(); w.pump();
  CHECK(w.sel.selDev->awake() && w.sel.dev->light().on, "awake after a press");
  w.pass(1200);
  CHECK(w.sel.selDev->awake() && !w.sel.dev->light().on, "light off after its time");
  w.pass(2000);
  CHECK(!w.sel.selDev->awake(), "screen off after its time");
  // The app's link drops while its tunnel is open: the tunnel goes with it.
  CHECK(w.via.request(T_GET_STATE, Bytes()).type == T_STATE, "tunnel");
  w.sel.dev->detach(w.appSelLink);
  w.sign.dev->onBytes(w.appSignLink, nullptr, 0);
  CHECK(w.appSign.request(T_SET_STATUS, Bytes(1, 1)).type == T_ACK, "direct set");   // the sign's event must not go to a dead link
  w.pass(50);
  CHECK(w.sel.selDev->shown() == 1, "selector did not follow after the app left");
}

// ------------------------------------------------------------ flash store
static Bytes blob(size_t n, uint8_t seed) { Bytes b(n); for (size_t i = 0; i < n; i++) b[i] = (uint8_t)(seed + i * 31 + (i >> 8)); return b; }

static bool storeHolds(FlashPackStore& s, const Bytes& want) {
  if (!s.valid() || s.size() != want.size()) return false;
  Bytes got(want.size());
  return s.read(0, got.data(), (uint32_t)got.size()) && got == want;
}

static void testFlashStore() {
  g_where = "flash store";
  const uint32_t sectors = 8;
  FakeFlash chip((2 + 2 * sectors) * 4096);
  const Bytes a = blob(9000, 1), b = blob(20000, 2), c = blob(300, 3);
  auto put = [&](FlashPackStore& s, const Bytes& d) {
    if (!s.stageBegin((uint32_t)d.size())) return false;
    for (size_t o = 0; o < d.size(); o += 777) if (!s.stageWrite((uint32_t)o, &d[o], (uint32_t)std::min<size_t>(777, d.size() - o))) return false;
    Bytes back(d.size());
    if (!s.staged().read(0, back.data(), (uint32_t)back.size()) || back != d) return false;
    return s.commit(crc32(d.data(), d.size()));
  };
  { FlashPackStore s(chip, sectors); s.begin(); CHECK(!s.valid(), "blank chip reported a pack"); CHECK(put(s, a) && storeHolds(s, a), "first pack"); }
  { FlashPackStore s(chip, sectors); s.begin(); CHECK(storeHolds(s, a), "first pack after restart"); }
  // Power lost at every stage of the next upload: the old pack must survive.
  {
    FakeFlash t = chip; FlashPackStore s(t, sectors); s.begin(); s.stageBegin((uint32_t)b.size());
    FlashPackStore r(t, sectors); r.begin(); CHECK(storeHolds(r, a), "lost the pack after stageBegin");
  }
  {
    FakeFlash t = chip; FlashPackStore s(t, sectors); s.begin(); s.stageBegin((uint32_t)b.size());
    s.stageWrite(0, b.data(), 12000);
    FlashPackStore r(t, sectors); r.begin(); CHECK(storeHolds(r, a), "lost the pack mid-upload");
  }
  {
    FakeFlash t = chip; FlashPackStore s(t, sectors); s.begin(); s.stageBegin((uint32_t)b.size());
    s.stageWrite(0, b.data(), (uint32_t)b.size());
    t.failAfter = 0;                                         // the record write fails
    CHECK(!s.commit(crc32(b.data(), b.size())), "commit should have failed");
    FlashPackStore r(t, sectors); r.begin(); CHECK(storeHolds(r, a), "lost the pack when the record write failed");
  }
  { FlashPackStore s(chip, sectors); s.begin(); CHECK(put(s, b) && storeHolds(s, b), "second pack"); }
  { FlashPackStore s(chip, sectors); s.begin(); CHECK(storeHolds(s, b), "second pack after restart"); CHECK(put(s, c) && storeHolds(s, c), "third pack"); }
  { FlashPackStore s(chip, sectors); s.begin(); CHECK(storeHolds(s, c), "third pack after restart"); }
  // The newest pack is damaged: fall back to the one before it.
  {
    FakeFlash t = chip;
    FlashPackStore probe(t, sectors); probe.begin();
    // c went to the slot b was not in; find it by content and flip a bit there.
    for (size_t at = 2 * 4096; at + c.size() <= t.mem.size(); at += sectors * 4096) {
      if (std::memcmp(&t.mem[at], c.data(), c.size()) == 0) t.mem[at + 5] ^= 0x10;
    }
    FlashPackStore r(t, sectors); r.begin(); CHECK(storeHolds(r, b), "did not fall back to the previous pack");
    CHECK(put(r, a) && storeHolds(r, a), "upload after falling back");
    FlashPackStore r2(t, sectors); r2.begin(); CHECK(storeHolds(r2, a), "upload after falling back, restart");
  }
  { FlashPackStore s(chip, sectors); s.begin(); CHECK(!s.stageBegin(sectors * 4096 + 1), "accepted a pack larger than a slot"); CHECK(storeHolds(s, c), "refusal changed the store"); }
  for (int i = 0; i < 40; i++) { FlashPackStore s(chip, sectors); s.begin(); const Bytes d = blob(500 + i * 613, (uint8_t)i); CHECK(put(s, d) && storeHolds(s, d), "cycle %d", i); }
  CHECK(chip.notErased == 0, "programmed %d bytes that were not erased", chip.notErased);
}

// ------------------------------------------------------------ knob
static void testKnob() {
  g_where = "knob";
  Quadrature q(2);
  const bool A[4] = { false, false, true, true }, B[4] = { false, true, true, false };   // B changes first
  int phase = 0, total = 0;
  q.reset(A[0], B[0]);
  auto step = [&](int dir) { phase = (phase + dir + 4) % 4; q.update(A[phase], B[phase]); };
  for (int i = 0; i < 48; i++) { step(+1); total += q.take(); }
  CHECK(total == 24, "one turn clockwise gave %d detents", total);
  for (int i = 0; i < 48; i++) { step(-1); total += q.take(); }
  CHECK(total == 0, "and back gave %d", total);
  for (int i = 0; i < 50; i++) { step(+1); step(-1); total += q.take(); }      // resting on an edge
  CHECK(total == 0, "jitter on an edge moved %d detents", total);
  for (int i = 0; i < 10; i++) step(+1);                                       // fast: several edges between polls
  CHECK(q.take() == 5, "fast turn");
  step(+1); CHECK(q.take() == 0, "half a detent");
  step(+1); CHECK(q.take() == 1, "second half");
  phase = (phase + 2) % 4; q.update(A[phase], B[phase]);                       // both signals at once: a missed edge
  CHECK(q.glitches == 1 && q.take() == 0, "glitch");
}

int main(int argc, char** argv) {
  const std::string path = argc > 1 ? argv[1] : "vectors.txt";
  const std::vector<Line> v = loadVectors(path);
  testChecksums();
  testImages(v);
  testParser(v);
  int transcripts = 0, frames = 0;
  for (size_t i = 0; i < v.size(); i++) {
    if (v[i].tag != 'T') continue;
    frames += runTranscript(v, i, false);
    frames += runTranscript(v, i, true);
    transcripts++;
  }
  g_where = "transcripts";
  CHECK(transcripts == 2, "expected 2 transcripts, found %d", transcripts);
  testScenario(v);
  testTimeouts(v);
  testFlashStore();
  testKnob();
  std::printf("%d checks, %d failed; %d simulator frames matched byte for byte\n", g_checks, g_failures, frames);
  return g_failures ? 1 : 0;
}

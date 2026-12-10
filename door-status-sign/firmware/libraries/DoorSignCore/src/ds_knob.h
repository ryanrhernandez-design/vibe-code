// Turns the two Hall-latch signals into detents.
#pragma once
#include "ds_config.h"

namespace ds {

/* The magnet ring has 24 poles and the two latches sit a quarter of a pole
 * pair apart, so one turn gives 48 edges in quadrature: two per detent.
 * update() may be called from a pin interrupt; take() from the main loop. */
class Quadrature {
 public:
  explicit Quadrature(uint8_t edgesPerDetent = 2) : per_(edgesPerDetent ? edgesPerDetent : 1) {}
  void reset(bool a, bool b) { prev_ = (uint8_t)((a ? 2 : 0) | (b ? 1 : 0)); edges_ = 0; taken_ = 0; }
  void update(bool a, bool b) {
    static const int8_t step[16] = { 0, 1, -1, 0, -1, 0, 0, 1, 1, 0, 0, -1, 0, -1, 1, 0 };
    const uint8_t now = (uint8_t)((a ? 2 : 0) | (b ? 1 : 0));
    const int8_t d = step[(prev_ << 2) | now];
    if (now != prev_ && d == 0) glitches++;      // both changed at once: a missed edge
    prev_ = now;
    edges_ += d;
  }
  // Whole detents turned since the last call. Positive when B changes first;
  // swap the two pins (or negate) if the knob counts backwards.
  int take() {
    const int32_t delta = edges_ - taken_;
    const int32_t steps = delta / per_;
    taken_ += steps * per_;
    return (int)steps;
  }
  int32_t edges() const { return edges_; }
  volatile uint32_t glitches = 0;
 private:
  uint8_t per_;
  volatile uint8_t prev_ = 0;
  volatile int32_t edges_ = 0;
  int32_t taken_ = 0;
};

}  // namespace ds

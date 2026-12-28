// Where a device keeps its pack. A new pack is staged next to the old one and
// only replaces it after it has been checked, so a failed or interrupted
// upload leaves the device working with what it had.
#pragma once
#include "ds_pack.h"

namespace ds {

class PackStore : public BlobReader {
 public:
  virtual uint32_t capacity() = 0;          // largest pack accepted
  virtual bool valid() = 0;                 // a committed pack is present
  // BlobReader::size() and read() address the committed pack.
  virtual bool stageBegin(uint32_t size) = 0;
  virtual bool stageWrite(uint32_t off, const uint8_t* data, uint32_t len) = 0;
  virtual BlobReader& staged() = 0;         // what has been staged, for checking
  virtual bool commit(uint32_t crc) = 0;    // the staged pack becomes the pack
};

// Two caller-owned RAM buffers. Nothing survives a power cycle: for the PC
// tests and as a fallback when the flash chip cannot be used.
class RamPackStore : public PackStore {
 public:
  RamPackStore(uint8_t* a, uint8_t* b, uint32_t cap) : cap_(cap), stage_(*this) { buf_[0] = a; buf_[1] = b; }
  uint32_t capacity() override { return cap_; }
  bool valid() override { return size_ != 0; }
  uint32_t size() override { return size_; }
  bool read(uint32_t off, uint8_t* dst, uint32_t len) override;
  bool stageBegin(uint32_t size) override;
  bool stageWrite(uint32_t off, const uint8_t* data, uint32_t len) override;
  BlobReader& staged() override { return stage_; }
  bool commit(uint32_t crc) override;
 private:
  struct Stage : BlobReader {
    explicit Stage(RamPackStore& s) : s_(s) {}
    uint32_t size() override { return s_.stageSize_; }
    bool read(uint32_t off, uint8_t* dst, uint32_t len) override;
    RamPackStore& s_;
  };
  uint8_t* buf_[2];
  uint32_t cap_;
  uint8_t active_ = 0;
  uint32_t size_ = 0, stageSize_ = 0;
  Stage stage_;
};

// A NOR flash chip: 4096-byte erase sectors, programming can only clear bits.
class FlashDev {
 public:
  virtual ~FlashDev() {}
  virtual bool read(uint32_t addr, uint8_t* dst, uint32_t len) = 0;
  virtual bool program(uint32_t addr, const uint8_t* src, uint32_t len) = 0;
  virtual bool eraseSector(uint32_t sector) = 0;
};

/* Two slots in flash plus two small records saying which slot is current.
 *   sector 0, 1          records (written alternately, newest valid one wins)
 *   sector 2 ...         slot 0, slotSectors long
 *   then                 slot 1, slotSectors long
 * A record is only written after the staged pack has been read back and
 * checked, and the old slot is not erased until the next upload, so losing
 * power at any moment leaves either the old or the new pack, never neither. */
class FlashPackStore : public PackStore {
 public:
  enum { SECTOR = 4096 };
  FlashPackStore(FlashDev& dev, uint32_t slotSectors) : dev_(dev), slotSectors_(slotSectors), stage_(*this) {}
  bool begin();                             // reads the records and checks the pack's CRC
  uint32_t capacity() override { return slotSectors_ * SECTOR; }
  bool valid() override { return size_ != 0; }
  uint32_t size() override { return size_; }
  bool read(uint32_t off, uint8_t* dst, uint32_t len) override;
  bool stageBegin(uint32_t size) override;
  bool stageWrite(uint32_t off, const uint8_t* data, uint32_t len) override;
  BlobReader& staged() override { return stage_; }
  bool commit(uint32_t crc) override;
 private:
  struct Stage : BlobReader {
    explicit Stage(FlashPackStore& s) : s_(s) {}
    uint32_t size() override { return s_.stageSize_; }
    bool read(uint32_t off, uint8_t* dst, uint32_t len) override;
    FlashPackStore& s_;
  };
  uint32_t slotBase(uint8_t slot) const { return (2 + slot * slotSectors_) * SECTOR; }
  bool readRecord(uint8_t which, uint32_t& seq, uint8_t& slot, uint32_t& size, uint32_t& crc);
  FlashDev& dev_;
  uint32_t slotSectors_;
  uint8_t active_ = 0, lastRecord_ = 1;
  uint32_t seq_ = 0, size_ = 0, stageSize_ = 0;
  Stage stage_;
};

}  // namespace ds

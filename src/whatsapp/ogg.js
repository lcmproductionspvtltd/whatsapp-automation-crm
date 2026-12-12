// Converts a browser voice recording (WebM/Opus, what Chrome & Edge record) into Ogg/Opus —
// the only format WhatsApp shows as a real voice note. Pure JavaScript: no ffmpeg needed.
// The audio itself is not re-encoded; the Opus packets are just moved into an Ogg container.
'use strict';

// ---------- WebM (EBML) reading ----------
const ID = {
  EBML: 0x1a45dfa3,
  Segment: 0x18538067,
  Tracks: 0x1654ae6b,
  TrackEntry: 0xae,
  TrackNumber: 0xd7,
  CodecID: 0x86,
  CodecPrivate: 0x63a2,
  Audio: 0xe1,
  Channels: 0x9f,
  Cluster: 0x1f43b675,
  SimpleBlock: 0xa3,
  BlockGroup: 0xa0,
  Block: 0xa1,
};
const MASTER = new Set([ID.Segment, ID.Tracks, ID.TrackEntry, ID.Audio, ID.Cluster, ID.BlockGroup]);

function readVint(buf, pos, keepMarker) {
  const first = buf[pos];
  if (first === undefined) return null;
  let len = 1,
    mask = 0x80;
  while (len <= 8 && !(first & mask)) {
    len++;
    mask >>= 1;
  }
  if (len > 8 || pos + len > buf.length) return null;
  let value = keepMarker ? first : first & (mask - 1);
  let allOnes = (first & (mask - 1)) === mask - 1;
  for (let i = 1; i < len; i++) {
    value = value * 256 + buf[pos + i];
    if (buf[pos + i] !== 0xff) allOnes = false;
  }
  return { value, len, unknown: !keepMarker && allOnes };
}

function readUint(buf, start, size) {
  let v = 0;
  for (let i = 0; i < size; i++) v = v * 256 + buf[start + i];
  return v;
}

function parseWebm(buf) {
  let pos = 0,
    codec = '',
    codecPrivate = null,
    channels = 1,
    audioTrack = null,
    curTrack = {};
  const frames = [];
  while (pos < buf.length) {
    const id = readVint(buf, pos, true);
    if (!id) break;
    const size = readVint(buf, pos + id.len, false);
    if (!size) break;
    const start = pos + id.len + size.len;
    if (MASTER.has(id.value)) {
      if (id.value === ID.TrackEntry) curTrack = {};
      pos = start; // step inside (works for "unknown size" segments/clusters too)
      continue;
    }
    if (size.unknown) break;
    const end = Math.min(start + size.value, buf.length);
    switch (id.value) {
      case ID.TrackNumber:
        curTrack.number = readUint(buf, start, end - start);
        break;
      case ID.CodecID:
        curTrack.codec = buf.toString('ascii', start, end).replace(/\0+$/, '');
        if (curTrack.codec === 'A_OPUS' && audioTrack === null) {
          codec = curTrack.codec;
          audioTrack = curTrack.number ?? 1;
        }
        break;
      case ID.CodecPrivate:
        if (!codecPrivate) codecPrivate = buf.subarray(start, end);
        break;
      case ID.Channels:
        channels = readUint(buf, start, end - start);
        break;
      case ID.SimpleBlock:
      case ID.Block: {
        const tn = readVint(buf, start, false);
        if (!tn) break;
        if (audioTrack !== null && tn.value !== audioTrack) break;
        const flags = buf[start + tn.len + 2];
        let p = start + tn.len + 3;
        const lacing = (flags >> 1) & 3;
        if (lacing === 0) {
          frames.push(buf.subarray(p, end));
          break;
        }
        const count = buf[p++] + 1;
        const sizes = [];
        if (lacing === 1) {
          // Xiph
          for (let i = 0; i < count - 1; i++) {
            let s = 0,
              b;
            do {
              b = buf[p++];
              s += b;
            } while (b === 255);
            sizes.push(s);
          }
        } else if (lacing === 3) {
          // EBML
          const f = readVint(buf, p, false);
          p += f.len;
          sizes.push(f.value);
          for (let i = 1; i < count - 1; i++) {
            const d = readVint(buf, p, false);
            p += d.len;
            const signed = d.value - (2 ** (7 * d.len - 1) - 1);
            sizes.push(sizes[i - 1] + signed);
          }
        } else {
          // fixed
          const each = Math.floor((end - p) / count);
          for (let i = 0; i < count - 1; i++) sizes.push(each);
        }
        sizes.push(end - p - sizes.reduce((a, b) => a + b, 0));
        for (const s of sizes) {
          frames.push(buf.subarray(p, p + s));
          p += s;
        }
        break;
      }
    }
    pos = end;
  }
  if (codec !== 'A_OPUS') throw new Error('Recording is not Opus audio');
  if (!frames.length) throw new Error('Recording is empty');
  return { codecPrivate, channels, frames };
}

// ---------- Ogg writing ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let crc = 0;
  for (let i = 0; i < buf.length; i++) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ buf[i]) & 0xff]) >>> 0;
  return crc >>> 0;
}

function page(packets, { granule, serial, seq, bos, eos }) {
  const lacing = [];
  for (const p of packets) {
    let n = p.length;
    while (n >= 255) {
      lacing.push(255);
      n -= 255;
    }
    lacing.push(n);
  }
  const header = Buffer.alloc(27 + lacing.length);
  header.write('OggS', 0, 'ascii');
  header[4] = 0;
  header[5] = (bos ? 2 : 0) | (eos ? 4 : 0);
  header.writeBigInt64LE(BigInt(granule), 6);
  header.writeUInt32LE(serial, 14);
  header.writeUInt32LE(seq, 18);
  header.writeUInt32LE(0, 22);
  header[26] = lacing.length;
  Buffer.from(lacing).copy(header, 27);
  const out = Buffer.concat([header, ...packets]);
  out.writeUInt32LE(crc32(out), 22);
  return out;
}

// Number of 48 kHz samples in one Opus packet (from its TOC byte, RFC 6716 §3.1)
function opusSamples(pkt) {
  if (!pkt.length) return 0;
  const toc = pkt[0],
    config = toc >> 3;
  let ms;
  if (config < 12) ms = [10, 20, 40, 60][config & 3];
  else if (config < 16) ms = [10, 20][config & 1];
  else ms = [2.5, 5, 10, 20][config & 3];
  const c = toc & 3;
  const count = c === 0 ? 1 : c < 3 ? 2 : (pkt[1] || 0) & 0x3f;
  return Math.round(ms * 48) * count;
}

function opusHead(channels) {
  const h = Buffer.alloc(19);
  h.write('OpusHead', 0, 'ascii');
  h[8] = 1;
  h[9] = channels;
  h.writeUInt16LE(312, 10);
  h.writeUInt32LE(48000, 12);
  h.writeInt16LE(0, 16);
  h[18] = 0;
  return h;
}

function webmToOgg(input) {
  const { codecPrivate, channels, frames } = parseWebm(Buffer.from(input));
  const head =
    codecPrivate && codecPrivate.toString('ascii', 0, 8) === 'OpusHead'
      ? Buffer.from(codecPrivate)
      : opusHead(channels);
  const vendor = Buffer.from('iBill WhatsApp CRM');
  const tags = Buffer.alloc(8 + 4 + vendor.length + 4);
  tags.write('OpusTags', 0, 'ascii');
  tags.writeUInt32LE(vendor.length, 8);
  vendor.copy(tags, 12);
  tags.writeUInt32LE(0, 12 + vendor.length);

  const serial = (Math.random() * 0xffffffff) >>> 0;
  let seq = 0;
  const out = [
    page([head], { granule: 0, serial, seq: seq++, bos: true }),
    page([tags], { granule: 0, serial, seq: seq++ }),
  ];

  let granule = head.readUInt16LE(10); // pre-skip
  let batch = [],
    segs = 0;
  const flush = (eos) => {
    out.push(page(batch, { granule, serial, seq: seq++, eos }));
    batch = [];
    segs = 0;
  };
  frames.forEach((f, i) => {
    const need = Math.floor(f.length / 255) + 1;
    if (segs + need > 255 || batch.length >= 50) flush(false);
    batch.push(f);
    segs += need;
    granule += opusSamples(f);
    if (i === frames.length - 1) flush(true);
  });
  return { ogg: Buffer.concat(out), channels: head[9], seconds: (granule - head.readUInt16LE(10)) / 48000 };
}

const isWebm = (buf) => buf.length > 4 && buf.readUInt32BE(0) === ID.EBML;
const isOgg = (buf) => buf.length > 4 && buf.toString('ascii', 0, 4) === 'OggS';

// ---------- Ogg/Opus -> WebM/Opus (for iPhone / Safari playback of WhatsApp voice notes) ----------
// Safari plays WebM/Opus (iOS 17.4+) but not reliably Ogg/Opus. Same audio, different box.
function oggPackets(buf) {
  const packets = [];
  let pos = 0,
    cur = [];
  while (pos + 27 <= buf.length && buf.toString('ascii', pos, pos + 4) === 'OggS') {
    const nseg = buf[pos + 26];
    const table = buf.subarray(pos + 27, pos + 27 + nseg);
    let data = pos + 27 + nseg;
    for (const len of table) {
      cur.push(buf.subarray(data, data + len));
      data += len;
      if (len < 255) {
        packets.push(Buffer.concat(cur));
        cur = [];
      }
    }
    pos = data;
  }
  return packets;
}

// EBML writing helpers
function vintSize(n) {
  for (let len = 1; len <= 8; len++)
    if (n < 2 ** (7 * len) - 1) {
      const b = Buffer.alloc(len);
      let v = n;
      for (let i = len - 1; i >= 0; i--) {
        b[i] = v & 0xff;
        v = Math.floor(v / 256);
      }
      b[0] |= 0x80 >> (len - 1);
      return b;
    }
  throw new Error('EBML size too large');
}
function idBytes(id) {
  const out = [];
  while (id > 0) {
    out.unshift(id & 0xff);
    id = Math.floor(id / 256);
  }
  return Buffer.from(out);
}
const el = (id, data) => Buffer.concat([idBytes(id), vintSize(data.length), data]);
const master = (id, children) => el(id, Buffer.concat(children));
function uint(id, n) {
  const out = [];
  do {
    out.unshift(n & 0xff);
    n = Math.floor(n / 256);
  } while (n > 0);
  return el(id, Buffer.from(out));
}
function float(id, n) {
  const b = Buffer.alloc(8);
  b.writeDoubleBE(n);
  return el(id, b);
}
const str = (id, s) => el(id, Buffer.from(s, 'utf8'));

function oggToWebm(input) {
  const packets = oggPackets(Buffer.from(input));
  const head = packets[0];
  if (!head || head.toString('ascii', 0, 8) !== 'OpusHead') throw new Error('Not an Ogg/Opus file');
  const channels = head[9] || 1;
  const frames = packets.slice(2); // after OpusHead and OpusTags
  const clusters = [];
  let ms = 0,
    clusterStart = 0,
    blocks = [];
  const flush = () => {
    if (blocks.length) clusters.push(master(0x1f43b675, [uint(0xe7, Math.round(clusterStart)), ...blocks]));
    blocks = [];
  };
  for (const f of frames) {
    if (ms - clusterStart >= 5000 || !blocks.length) {
      flush();
      clusterStart = ms;
    }
    const rel = Math.round(ms - clusterStart);
    const hdr = Buffer.from([0x81, (rel >> 8) & 0xff, rel & 0xff, 0x80]); // track 1, timecode, keyframe
    blocks.push(el(0xa3, Buffer.concat([hdr, f])));
    ms += opusSamples(f) / 48;
  }
  flush();
  const ebml = master(0x1a45dfa3, [
    uint(0x4286, 1),
    uint(0x42f7, 1),
    uint(0x42f2, 4),
    uint(0x42f3, 8),
    str(0x4282, 'webm'),
    uint(0x4287, 4),
    uint(0x4285, 2),
  ]);
  const info = master(0x1549a966, [
    uint(0x2ad7b1, 1000000),
    str(0x4d80, 'iBill WhatsApp CRM'),
    str(0x5741, 'iBill WhatsApp CRM'),
    float(0x4489, ms),
  ]);
  const tracks = master(0x1654ae6b, [
    master(0xae, [
      uint(0xd7, 1),
      uint(0x73c5, 1),
      uint(0x83, 2),
      str(0x86, 'A_OPUS'),
      el(0x63a2, head),
      uint(0x56aa, 6500000),
      uint(0x56bb, 80000000),
      master(0xe1, [float(0xb5, 48000), uint(0x9f, channels)]),
    ]),
  ]);
  return Buffer.concat([ebml, master(0x18538067, [info, tracks, ...clusters])]);
}

module.exports = { webmToOgg, oggToWebm, isWebm, isOgg };

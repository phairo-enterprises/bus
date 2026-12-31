// Private protocol-only receiving component. This file does not open devices,
// sockets, ADB processes, or control channels. Source: scrcpy 5.2 at
// ac19d5fc07d4fa6c14afd90c9f882952f7a5b59b (see SOURCE.md).
export const SCRCPY_SOURCE = 'ac19d5fc07d4fa6c14afd90c9f882952f7a5b59b';
export const SCRCPY_PACKET_MAX = 64 * 1024 * 1024;
const FLAG_SESSION = 1n << 63n, FLAG_CONFIG = 1n << 62n, FLAG_KEY = 1n << 61n;
const PTS_MASK = FLAG_KEY - 1n;
const VIDEO_CODECS = new Map([
  [0x68323634, 'h264'], [0x68323635, 'h265'], [0x00617631, 'av1'],
  [0x00767038, 'vp8'], [0x00767039, 'vp9']
]);
const TOUCH_ACTIONS = Object.freeze({down: 0, up: 1, move: 2});
const FINGER_ID = 0xfffffffffffffffen; // SC_POINTER_ID_GENERIC_FINGER (uint64(-2)).
const opaqueId = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const dataView = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

export class ScrcpyWireError extends Error {
  constructor(code, message) { super(message); this.name = 'ScrcpyWireError'; this.code = code; }
}
const fail = (code, message) => { throw new ScrcpyWireError(code, message); };

/**
 * One instance for one consented video socket AFTER its documented initial
 * connection metadata. The next four bytes are the codec ID; stream and frame
 * metadata must both be enabled. Streaming callback avoids accumulating output.
 *
 * Input may be split at any byte. Header memory is fixed; payload allocation
 * occurs only after a validated length. Each completed payload is independent
 * of the caller's input buffer. Receiver-side limits can be lowered explicitly.
 */
export class ScrcpyVideoParser {
  #id; #packetMax; #mergedMax; #dimensionMax;
  #stage = 'codec'; #storage = new Uint8Array(4); #offset = 0;
  #codec = null; #session = null; #config = null; #media = null;
  #revision = 0; #closed = false; #disabled = false; #feeding = false;
  constructor({sessionId, maxPacketBytes = SCRCPY_PACKET_MAX,
      maxMergedBytes = maxPacketBytes, maxDimension = 0xffff} = {}) {
    if (!opaqueId(sessionId)) fail('SESSION_ID', 'Expected an opaque receiving session ID.');
    if (!integer(maxPacketBytes, 1, SCRCPY_PACKET_MAX)
      || !integer(maxMergedBytes, 1, SCRCPY_PACKET_MAX)
      || !integer(maxDimension, 1, 0xffffffff))
      fail('LIMIT', 'Invalid receiver limits.');
    this.#id = sessionId; this.#packetMax = maxPacketBytes;
    this.#mergedMax = maxMergedBytes; this.#dimensionMax = maxDimension;
  }
  #next(stage, size) {
    this.#stage = stage; this.#storage = new Uint8Array(size); this.#offset = 0;
  }
  #terminal() {
    this.#closed = true; this.#storage = new Uint8Array(0); this.#offset = 0;
    this.#media = null; this.#session = null; this.#config = null;
  }
  #consume(emit) {
    const bytes = this.#storage, view = dataView(bytes);
    if (this.#stage === 'codec') {
      const raw = view.getUint32(0, false);
      if (raw === 0) {
        this.#disabled = true; this.#terminal();
        emit(Object.freeze({type:'disabled', sessionId:this.#id})); return;
      }
      if (raw === 1) fail('DEVICE_CONFIGURATION', 'Device reported a stream configuration error.');
      this.#codec = VIDEO_CODECS.get(raw);
      if (!this.#codec) fail('CODEC', 'Not a supported scrcpy v5.2 video codec.');
      this.#next('header', 12);
      emit(Object.freeze({type:'codec', sessionId:this.#id, codec:this.#codec, codecId:raw}));
      return;
    }
    if (this.#stage === 'header') {
      const flags = view.getBigUint64(0, false);
      if (flags & FLAG_SESSION) {
        const sessionFlags = view.getUint32(0, false);
        const width = view.getUint32(4, false), height = view.getUint32(8, false);
        // Streamer.writeSessionMeta only emits the top bit and bit 0.
        if (sessionFlags !== 0x80000000 && sessionFlags !== 0x80000001)
          fail('SESSION_FLAGS', 'Reserved session header bits set.');
        if (!integer(width,1,this.#dimensionMax) || !integer(height,1,this.#dimensionMax))
          fail('DIMENSIONS', 'Invalid or over-limit video dimensions.');
        if (!Number.isSafeInteger(this.#revision+1)) fail('SESSION_REVISION', 'Session revision exhausted.');
        this.#session = Object.freeze({type:'session',sessionId:this.#id,revision:++this.#revision,
          width,height,clientResized:Boolean(sessionFlags & 1)});
        this.#next('header',12);emit(this.#session);return;
      }
      if (!this.#session) fail('INITIAL_SESSION', 'Video frame before initial session header.');
      const length = view.getUint32(8,false);
      if (!integer(length,1,this.#packetMax)) fail('PACKET_LENGTH', 'Empty or over-limit video packet.');
      const config = Boolean(flags & FLAG_CONFIG), keyFrame = Boolean(flags & FLAG_KEY);
      const pts = flags & PTS_MASK;
      // The pinned Streamer writes only CONFIG for a config packet.
      if (config && (keyFrame || pts !== 0n)) fail('CONFIG_FLAGS', 'Invalid config frame flags.');
      const h26x = this.#codec==='h264' || this.#codec==='h265';
      const merged = h26x && keyFrame && this.#config !== null ? this.#config.byteLength : 0;
      if (length + merged > this.#mergedMax) fail('MERGED_LENGTH', 'Over-limit decoded packet envelope.');
      this.#media = {config,keyFrame,ptsUs:config?null:pts,revision:this.#session.revision};
      this.#next('payload',length);return;
    }
    const meta = this.#media;
    let data = bytes;
    if (this.#codec==='h264' || this.#codec==='h265') {
      // Upstream packet_merger.c caches only the latest config and emits
      // config packets unchanged. It prepends that config to EVERY keyframe,
      // including after session metadata; non-key packets stay unchanged.
      if (meta.config) this.#config = bytes.slice();
      else if (meta.keyFrame && this.#config !== null) {
        data = new Uint8Array(this.#config.byteLength + bytes.byteLength);
        data.set(this.#config);data.set(bytes,this.#config.byteLength);
      }
    }
    this.#media = null;this.#next('header',12);
    emit(Object.freeze({type:'packet',sessionId:this.#id,codec:this.#codec,
      ...meta,data}));
  }
  feed(chunk, emit) {
    if (this.#closed) fail('CLOSED', 'Receiving parser is closed.');
    if (this.#feeding) fail('REENTRANT','Do not feed the parser from its event callback.');
    if (!(chunk instanceof Uint8Array) || typeof emit!=='function')
      fail('ARGUMENT', 'Expected a Uint8Array and streaming event callback.');
    let index = 0;this.#feeding=true;
    try {
      while (index < chunk.byteLength) {
        if (this.#closed) fail('TRAILING_BYTES','Bytes after a terminal codec response.');
        const count = Math.min(chunk.byteLength-index,this.#storage.byteLength-this.#offset);
        this.#storage.set(chunk.subarray(index,index+count),this.#offset);
        index += count;this.#offset += count;
        if (this.#offset===this.#storage.byteLength) this.#consume(emit);
      }
    } catch (error) { this.#disabled=false;this.#terminal();throw error; }
    finally {this.#feeding=false;}
  }
  finish() {
    if (this.#feeding) fail('REENTRANT','Do not finish the parser from its event callback.');
    if (this.#disabled) return 'disabled';
    if (this.#closed) fail('CLOSED','Receiving parser is closed.');
    const complete = this.#stage==='header' && this.#offset===0 && this.#session!==null;
    this.#terminal();
    if (!complete) fail('TRUNCATED','Incomplete video codec, session, header, or packet.');
    return 'eos';
  }
  close() { this.#terminal(); }
}

/**
 * Serialize exactly the pinned 32-byte INJECT_TOUCH_EVENT for ONE scoped
 * generic finger, no buttons/keycodes/clipboard/power/resize. This is bytes
 * only. An actual native receiver must independently enforce its consent.
 */
export class ScopedTouchEncoder {
  #id; #granted; #geometry = null; #pressed = false; #needsReconnect = false;
  constructor({sessionId, controlGranted = false} = {}) {
    if (!opaqueId(sessionId)) fail('SESSION_ID','Expected an opaque receiving session ID.');
    this.#id = sessionId;this.#granted = controlGranted===true;
  }
  setVideoSession(session) {
    if (session?.type!=='session' || session.sessionId!==this.#id)
      fail('WRONG_SESSION','Geometry belongs to another receiving session.');
    if (!integer(session.revision,1,Number.MAX_SAFE_INTEGER) ||
        (this.#geometry && session.revision<=this.#geometry.revision))
      fail('STALE_GEOMETRY','Video session revision is stale.');
    if (!integer(session.width,1,0xffff) || !integer(session.height,1,0xffff))
      fail('TOUCH_DIMENSIONS','Screen size does not fit the touch wire.');
    // A resize/rotation during a held finger changes the server coordinate
    // space. No invented release in the wrong coordinate system: the native
    // session owner must release/reset/reconnect before control can resume.
    if (this.#pressed) {this.#needsReconnect = true;this.#pressed = false;}
    this.#geometry = Object.freeze({revision:session.revision,width:session.width,height:session.height});
  }
  revoke() {this.#granted=false;this.#pressed=false;this.#needsReconnect=true;this.#geometry=null;}
  encode(event) {
    if (!this.#granted) fail('NO_CONTROL_CONSENT','View permission is not control permission.');
    if (this.#needsReconnect) fail('RECONNECT_REQUIRED','Gesture geometry changed; native control reset is required.');
    if (event?.sessionId!==this.#id) fail('WRONG_SESSION','Touch belongs to another receiving session.');
    const geometry=this.#geometry;
    if (!geometry || event.revision!==geometry.revision) fail('STALE_GEOMETRY','Touch has no matching current video geometry.');
    if (typeof event.action!=='string'||!Object.hasOwn(TOUCH_ACTIONS,event.action)) fail('ACTION','Only finger down, move, and up are supported.');
    if (event.action==='down'?this.#pressed:!this.#pressed) fail('GESTURE','Touch event is out of sequence.');
    if (!integer(event.x,0,geometry.width-1) || !integer(event.y,0,geometry.height-1))
      fail('COORDINATES','Touch coordinates are outside the current video frame.');
    const pressure=event.pressure===undefined?(event.action==='up'?0:1):event.pressure;
    if (typeof pressure!=='number'||!Number.isFinite(pressure)||pressure<0||pressure>1||event.action==='up'&&pressure!==0)
      fail('PRESSURE','Invalid finger pressure.');
    // C sc_float_to_u16fp multiplies float by 2^16, truncates, and
    // saturates 1.0 to 0xffff. Math.fround matches the float input.
    const u16Pressure=Math.min(0xffff,Math.trunc(Math.fround(pressure)*65536));
    const bytes=new Uint8Array(32),view=dataView(bytes);
    bytes[0]=2;bytes[1]=TOUCH_ACTIONS[event.action];
    view.setBigUint64(2,FINGER_ID,false);
    view.setUint32(10,event.x,false);view.setUint32(14,event.y,false);
    view.setUint16(18,geometry.width,false);view.setUint16(20,geometry.height,false);
    view.setUint16(22,u16Pressure,false);
    // Action-button and button bitmaps at 24 and 28 are zero for fingers.
    this.#pressed=event.action!=='up';
    return bytes;
  }
}

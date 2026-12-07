// Each cabinet can inherit the shared source, use a local source, or show
// its game feed. The resolution belongs to the display independently of routing.
const SHARED = '';
const SOURCE_HEIGHTS = [72, 144, 240, 360, 480, 720, 1080, 1440];

export function createScreenFeeds(document,onEnded,preview) {
  const sources = new Map();
  const pending = new Map();
  const resolutions = new Map();
  let nextSourceId=0;
  const streamVideo = input => typeof input.getVideoTracks === 'function';
  const stopInput = input => {
    if (streamVideo(input)) for (const track of input.getTracks()) track.stop();
  };
  const sourceFor = id => sources.has(id) ? sources.get(id) : sources.get(SHARED);
  const heightFor = id => resolutions.get(id) ?? resolutions.get(SHARED) ?? Infinity;

  function release(source) {
    if (!source?.video) return;
    const {video, input, url, samples, track, ended} = source;
    track?.removeEventListener('ended', ended);
    if (source.callback !== undefined) video.cancelVideoFrameCallback?.(source.callback);
    video.pause();
    stopInput(input);
    video.srcObject = null;
    video.removeAttribute('src');
    video.load();
    if (url) URL.revokeObjectURL(url);
    samples.clear();
  }
  function cancel(id) {
    release(pending.get(id));
    pending.delete(id);
  }
  function route(id, source) {
    release(sources.get(id));
    if (source !== undefined) sources.set(id, source);
    else sources.delete(id);
  }
  async function attach(id, inputOrRequest) {
    cancel(id);
    const source = {id:++nextSourceId};
    pending.set(id, source);
    try {
      const input = await inputOrRequest;
      if (pending.get(id) !== source) {
        stopInput(input);
        return false;
      }
      const video = document.createElement('video');
      video.playsInline = true;
      video.muted = true;
      video.autoplay = true;
      Object.assign(source,{video,input,samples:new Map(),frame:0});
      if (streamVideo(input)) {
        source.track = input.getVideoTracks()[0];
        if (!source.track || source.track.readyState === 'ended') throw new Error('The selected capture has no live video.');
        source.ended = () => {
          if (pending.get(id) === source) cancel(id);
          if (sources.get(id) === source) {
            route(id, undefined);
            onEnded(id);
          }
        };
        source.track.addEventListener('ended', source.ended, {once:true});
        video.srcObject = input;
      } else {
        source.url = URL.createObjectURL(input);
        video.src = source.url;
        video.loop = true;
      }
      await video.play();
    } catch (error) {
      if (pending.get(id) !== source) return false;
      cancel(id);
      throw error;
    }
    if (pending.get(id) !== source) return false;
    pending.delete(id);
    route(id, source);
    const {video} = source;
    if (video.requestVideoFrameCallback) {
      const nextFrame = () => {
        source.frame++;
        source.callback = video.requestVideoFrameCallback(nextFrame);
      };
      source.callback = video.requestVideoFrameCallback(nextFrame);
    }
    return true;
  }
  function setRoute(id, mode) {
    cancel(id);
    route(id, id && mode === 'game' ? null : undefined);
  }
  function info(id) {
    const source = sourceFor(id);
    const height = source?.video.videoHeight || 0;
    const levels = [...SOURCE_HEIGHTS.filter(level => level < height), Infinity];
    const limit = heightFor(id);
    const index = levels.findIndex(level => level >= limit);
    const width = source?.video.videoWidth || 0;
    const outputHeight = Math.min(height, limit);
    return {
      mode: sources.has(id) ? (source ? 'local' : 'game') : id ? 'shared' : 'game',
      active: Boolean(source), outputHeight, outputWidth:height ? Math.max(1, Math.round(width * outputHeight / height)) : 0,
      native: limit >= height, lower: index > 0, higher: limit < height,
      inherited: Boolean(id) && !resolutions.has(id)
    };
  }
  function changeResolution(id, delta) {
    const height = sourceFor(id)?.video.videoHeight;
    if (!height) return;
    const limit = Math.min(heightFor(id), height);
    const next = delta < 0
      ? SOURCE_HEIGHTS.findLast(level => level < limit)
      : SOURCE_HEIGHTS.find(level => level > limit && level < height) ?? Infinity;
    if (next !== undefined) resolutions.set(id, next);
  }
  function resetResolution(id) {
    resolutions.delete(id);
  }
  // Inspecting a distant screen must not downsample its video frame. The
  // capture scheduler requests drawable pixels only when replacing a snapshot.
  function revision(id) {
    const source=sourceFor(id), video=source?.video;
    if(!source)return preview?.revision(id) || '';
    if(!(video?.readyState>=2 && video.videoWidth && video.videoHeight))return '';
    const frame=video.requestVideoFrameCallback ? source.frame : video.currentTime;
    return [source.id,frame,heightFor(id),video.videoWidth,video.videoHeight].join(',');
  }
  function drawable(id) {
    const source = sourceFor(id);
    if(!source)return preview?.drawable(id) || null;
    const video = source?.video;
    if (!(video?.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0)) return null;
    const height = heightFor(id);
    if (height >= video.videoHeight) return {image:video};
    let sample = source.samples.get(height);
    if (!sample) {
      const image = document.createElement('canvas');
      sample = {image, context:image.getContext('2d', {alpha:false}), frame:-1};
      if (!sample.context) return {image:video};
      source.samples.set(height, sample);
    }
    const frame = video.requestVideoFrameCallback ? source.frame : video.currentTime;
    const width = Math.max(1, Math.round(video.videoWidth * height / video.videoHeight));
    if (sample.frame !== frame || sample.image.width !== width || sample.image.height !== height) {
      if (sample.image.width !== width) sample.image.width = width;
      if (sample.image.height !== height) sample.image.height = height;
      sample.context.drawImage(video, 0, 0, width, height);
      sample.frame = frame;
    }
    return sample;
  }
  function hasSources() {
    return [...sources.values()].some(Boolean);
  }
  function liveCapture(id) {
    const source=sourceFor(id);
    return source?.track?.readyState==='live'?source.id:null;
  }
  function clear() {
    for (const id of pending.keys()) cancel(id);
    for (const id of sources.keys()) route(id, undefined);
    resolutions.clear();
  }
  return {attach,setRoute,info,changeResolution,resetResolution,revision,drawable,hasSources,liveCapture,clear,
    observe:(state,camera,height)=>preview?.observe(state,camera,height,sourceFor)};
}

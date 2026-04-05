export class AudioEngine {
  private ctx: AudioContext;
  private source: AudioBufferSourceNode | null = null;
  private element: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private gainNode: GainNode;
  
  // FX Nodes
  private lowpassFilter: BiquadFilterNode;
  private delayNode: DelayNode;
  private distortionNode: WaveShaperNode;

  // Playback state
  private buffer: AudioBuffer | null = null;
  private startTime = 0;
  private pauseTime = 0; 
  private isPlaying = false;
  private useElement = false;

  constructor() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    
    // Gain (Volume) Setup
    this.gainNode = this.ctx.createGain();
    
    // FX Setup
    this.lowpassFilter = this.ctx.createBiquadFilter();
    this.lowpassFilter.type = 'lowpass';
    this.lowpassFilter.frequency.value = 22000; // Max

    this.delayNode = this.ctx.createDelay();
    this.delayNode.delayTime.value = 0; // Off

    this.distortionNode = this.ctx.createWaveShaper();

    // Routing: Source -> Distortion -> Lowpass -> Delay -> Gain -> Destination
    this.distortionNode.connect(this.lowpassFilter);
    this.lowpassFilter.connect(this.delayNode);
    this.delayNode.connect(this.gainNode);
    this.gainNode.connect(this.ctx.destination);
  }

  public async loadTrack(url: string) {
    this.stop();
    this.buffer = null;
    this.useElement = false;
    this.pauseTime = 0;

    try {
      // Primary: Attempt fetch (Vite Proxy handles CORS)
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP error: ${response.status}`);
      
      const arrayBuffer = await response.arrayBuffer();
      this.buffer = await this.ctx.decodeAudioData(arrayBuffer);
    } catch (err) {
      console.warn("Direct fetch failed in AudioEngine. Falling back to HTMLAudioElement (Direct Playback).", err);
      // Secondary: Fallback to HTMLAudioElement (Bypasses CORS for playback, limited FX)
      this.setupElementPlayback(url);
      this.useElement = true;
    }
  }

  private setupElementPlayback(url: string) {
    if (this.element) {
       this.element.pause();
       this.element.src = "";
    }
    this.element = new Audio(url);
    // REMOVED crossOrigin = "anonymous". This is the key to bypassing CORS for basic playback.
    
    // Attempt to connect to FX Rack (Optional, might be silent if cross-origin without CORS)
    try {
      if (this.mediaSource) this.mediaSource.disconnect();
      this.mediaSource = this.ctx.createMediaElementSource(this.element);
      this.mediaSource.connect(this.distortionNode);
    } catch {
       console.warn("MediaElementSource connection failed (expected for non-CORS). Audio still plays but FX may be dry.");
    }
  }

  public play(offset?: number) {
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    if (this.useElement && this.element) {
      if (typeof offset === 'number') this.element.currentTime = offset;
      this.element.play();
      this.isPlaying = true;
      return;
    }

    if (!this.buffer) return;

    // If already playing, stop first to avoid overlap
    if (this.isPlaying) {
      this.stopSource();
    }

    this.source = this.ctx.createBufferSource();
    this.source.buffer = this.buffer;
    this.source.connect(this.distortionNode);
    
    const startOffset = typeof offset === 'number' ? offset : this.pauseTime;
    const clampedOffset = Math.max(0, Math.min(startOffset, this.buffer.duration));
    
    this.source.start(0, clampedOffset);
    this.startTime = this.ctx.currentTime - clampedOffset;
    this.pauseTime = clampedOffset;
    this.isPlaying = true;
  }

  public pause() {
    if (!this.isPlaying) return;

    if (this.useElement && this.element) {
      this.element.pause();
      this.isPlaying = false;
      return;
    }

    this.stopSource();
    this.pauseTime = this.ctx.currentTime - this.startTime;
    this.isPlaying = false;
  }

  public stop() {
    if (this.useElement && this.element) {
      this.element.pause();
      this.element.currentTime = 0;
      this.isPlaying = false;
      return;
    }

    this.stopSource();
    this.pauseTime = 0;
    this.isPlaying = false;
  }

  private stopSource() {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        // ignore
      }
      this.source.disconnect();
      this.source = null;
    }
  }

  public getDuration(): number {
    if (this.useElement && this.element) return this.element.duration || 0;
    return this.buffer ? this.buffer.duration : 0;
  }

  public getCurrentTime(): number {
    if (this.useElement && this.element) return this.element.currentTime;
    if (!this.isPlaying) return this.pauseTime;
    return this.ctx.currentTime - this.startTime;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  // FX Handlers
  public setLowpass(value: number) {
    const minValue = 100;
    const maxValue = 22000;
    const logVal = Math.pow((maxValue / minValue), (value / 100));
    this.lowpassFilter.frequency.setTargetAtTime(minValue * logVal, this.ctx.currentTime, 0.1);
  }

  public setDelay(value: number) {
    this.delayNode.delayTime.setTargetAtTime(value / 100, this.ctx.currentTime, 0.1);
  }

  public setDistortion(amount: number) {
    const k = typeof amount === 'number' ? amount * 10 : 50;
    const n_samples = 44100;
    const curve = new Float32Array(n_samples);
    const deg = Math.PI / 180;
    for ( let i = 0 ; i < n_samples; ++i ) {
      const x = i * 2 / n_samples - 1;
      curve[i] = ( 3 + k ) * x * 20 * deg / ( Math.PI + k * Math.abs(x) );
    }
    this.distortionNode.curve = curve;
  }

  // --- EXPORT MASTER (RENDER WITH FX) ---

  /**
   * Renders the current track into a WAV blob with the specified FX settings applied.
   */
  public async exportMaster(lowpass: number, delay: number, distortion: number): Promise<Blob | null> {
    if (!this.buffer) return null;

    // 1. Create Offline Context
    const offlineCtx = new OfflineAudioContext(
      this.buffer.numberOfChannels,
      this.buffer.length,
      this.buffer.sampleRate
    );

    // 2. Re-create FX Rack in Offline Context
    const offlineSource = offlineCtx.createBufferSource();
    offlineSource.buffer = this.buffer;

    const offlineDistortion = offlineCtx.createWaveShaper();
    const k = distortion * 10;
    const n_samples = 44100;
    const curve = new Float32Array(n_samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < n_samples; ++i) {
      const x = i * 2 / n_samples - 1;
      curve[i] = (3 + k) * x * 20 * deg / (Math.PI + k * Math.abs(x));
    }
    offlineDistortion.curve = curve;

    const offlineLowpass = offlineCtx.createBiquadFilter();
    offlineLowpass.type = 'lowpass';
    const minValue = 100;
    const maxValue = 22000;
    const logVal = Math.pow((maxValue / minValue), (lowpass / 100));
    offlineLowpass.frequency.value = minValue * logVal;

    const offlineDelay = offlineCtx.createDelay();
    offlineDelay.delayTime.value = delay / 100;

    // 3. Connect Routing
    offlineSource.connect(offlineDistortion);
    offlineDistortion.connect(offlineLowpass);
    offlineLowpass.connect(offlineDelay);
    offlineDelay.connect(offlineCtx.destination);

    // 4. Start Render
    offlineSource.start(0);
    const renderedBuffer = await offlineCtx.startRendering();

    // 5. Encode to WAV
    return this.audioBufferToWav(renderedBuffer);
  }

  /**
   * Helper: Converts an AudioBuffer to a 16-bit PCM WAV Blob
   */
  private audioBufferToWav(buffer: AudioBuffer): Blob {
    const numOfChan = buffer.numberOfChannels;
    const length = buffer.length * numOfChan * 2 + 44;
    const bufferArray = new ArrayBuffer(length);
    const view = new DataView(bufferArray);
    const channels = [];
    let offset = 0;
    let pos = 0;

    // write WAVE header
    setUint32(0x46464952); // "RIFF"
    setUint32(length - 8); // file length - 8
    setUint32(0x45564157); // "WAVE"

    setUint32(0x20746d66); // "fmt " chunk
    setUint32(16); // length = 16
    setUint16(1); // PCM (uncompressed)
    setUint16(numOfChan);
    setUint32(buffer.sampleRate);
    setUint32(buffer.sampleRate * 2 * numOfChan); // avg. bytes/sec
    setUint16(numOfChan * 2); // block-align
    setUint16(16); // 16-bit (hardcoded)

    setUint32(0x61746164); // "data" - chunk
    setUint32(length - pos - 4); // chunk length

    // write interleaved data
    for (let i = 0; i < buffer.numberOfChannels; i++) channels.push(buffer.getChannelData(i));

    while (pos < length) {
      for (let i = 0; i < numOfChan; i++) {
        // interleave channels
        let sample = Math.max(-1, Math.min(1, channels[i][offset])); // clamp
        sample = (sample < 0 ? sample * 0x8000 : sample * 0x7fff) | 0; // scale to 16-bit signed int
        view.setInt16(pos, sample, true); // write 16-bit sample
        pos += 2;
      }
      offset++; // next source sample
    }

    return new Blob([bufferArray], { type: "audio/wav" });

    function setUint16(data: number) {
      view.setUint16(pos, data, true);
      pos += 2;
    }

    function setUint32(data: number) {
      view.setUint32(pos, data, true);
      pos += 4;
    }
  }
}

export const engineInstance = new AudioEngine();

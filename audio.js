export class SoundEngine {
  constructor() {
    this.started = false;
    this.enabled = false;
    this.ambienceOn = true;
    this.musicOn = true;
    this.masterVol = 0.72;
    this.fftAnalyser = null;
    this.waveAnalyser = null;
    this.nodes = {};
    this.musicLoop = null;
    this.natureLoop = null;
    this.thunderTimer = 0;
    this.chapterIdx = 0;
    this.env = { time: 14, season: 'spring', weather: 'clear' };
    this.mood = { scale: [293.66, 329.63, 392.0, 440.0, 493.88, 587.33], tempo: 0.9, brightness: 0.7 };
  }

  hasTone() {
    return typeof window !== 'undefined' && typeof window.Tone !== 'undefined';
  }

  async init() {
    if (this.started || !this.hasTone()) return;
    const Tone = window.Tone;
    await Tone.start();

    const limiter = new Tone.Limiter(-2).toDestination();
    const masterGain = new Tone.Gain(this.masterVol).connect(limiter);

    this.fftAnalyser = new Tone.Analyser('fft', 64);
    this.waveAnalyser = new Tone.Analyser('waveform', 128);
    masterGain.connect(this.fftAnalyser);
    masterGain.connect(this.waveAnalyser);

    const ambienceGain = new Tone.Gain(0.55).connect(masterGain);
    const musicGain = new Tone.Gain(0.42).connect(masterGain);
    const sfxGain = new Tone.Gain(0.7).connect(masterGain);

    const reverb = new Tone.Reverb({ decay: 4.5, wet: 0.55 }).connect(musicGain);

    // 1. Wind layer (pink noise -> modulated bandpass)
    const windFilter = new Tone.Filter({ type: 'bandpass', frequency: 380, Q: 1.4 }).connect(ambienceGain);
    const windLfo = new Tone.LFO({ frequency: 0.14, min: 190, max: 620 }).start();
    windLfo.connect(windFilter.frequency);
    const windGain = new Tone.Gain(0.18).connect(windFilter);
    const windNoise = new Tone.Noise('pink').connect(windGain).start();

    // 2. Rain layer (white noise -> high-mid bandpass)
    const rainFilter = new Tone.Filter({ type: 'bandpass', frequency: 1900, Q: 0.7 }).connect(ambienceGain);
    const rainGain = new Tone.Gain(0.0).connect(rainFilter);
    const rainNoise = new Tone.Noise('white').connect(rainGain).start();

    // 3. Locust swarm buzz (AM modulated sawtooth + bandpass)
    const locustFilter = new Tone.Filter({ type: 'bandpass', frequency: 920, Q: 2.5 }).connect(ambienceGain);
    const locustGain = new Tone.Gain(0.0).connect(locustFilter);
    const locustOsc = new Tone.AMSynth({
      harmonicity: 2.5,
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.4, decay: 0.1, sustain: 1, release: 0.4 },
      modulation: { type: 'triangle' }
    }).connect(locustGain);
    locustOsc.triggerAttack(118);

    // 4. Thunder synth
    const thunder = new Tone.MembraneSynth({
      pitchDecay: 0.35,
      octaves: 3,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.08, decay: 1.8, sustain: 0.05, release: 1.4 }
    }).connect(ambienceGain);

    // 5. Nature chirps (birds & crickets)
    const natureSynth = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.015, decay: 0.09, sustain: 0.02, release: 0.12 }
    }).connect(reverb);

    // 6. Generative historical chamber score (Pluck + Warm Pad)
    const padFilter = new Tone.Filter({ type: 'lowpass', frequency: 950 }).connect(reverb);
    const padSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 1.4, decay: 0.6, sustain: 0.7, release: 2.5 }
    }).connect(padFilter);
    padSynth.volume.value = -16;

    const pluckSynth = new Tone.PluckSynth({
      attackNoise: 0.8,
      dampening: 2600,
      resonance: 0.92
    }).connect(reverb);
    pluckSynth.volume.value = -10;

    // 7. Mechanical SFX synths
    const sfxSynth = new Tone.Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.14, sustain: 0.05, release: 0.15 }
    }).connect(sfxGain);

    const metalSynth = new Tone.MetalSynth({
      frequency: 420,
      envelope: { attack: 0.002, decay: 0.25, release: 0.2 },
      harmonicity: 5.1,
      modulationIndex: 18,
      resonance: 3000,
      octaves: 1.2
    }).connect(sfxGain);
    metalSynth.volume.value = -14;

    const splashFilter = new Tone.Filter({ type: 'bandpass', frequency: 1200, Q: 1.1 }).connect(sfxGain);
    const splashNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.02, decay: 0.35, sustain: 0, release: 0.2 }
    }).connect(splashFilter);
    splashNoise.volume.value = -10;

    const telegraphOsc = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.004, decay: 0.05, sustain: 0.8, release: 0.02 }
    }).connect(sfxGain);
    telegraphOsc.volume.value = -12;

    // 8. Extra narrative SFX (page turn, whoosh, train whistle, bell, stamp, empathy chime)
    const sfxReverb = new Tone.Reverb({ decay: 2.2, wet: 0.35 }).connect(sfxGain);
    const paperFilter = new Tone.Filter({ type: 'highpass', frequency: 1800, Q: 0.6 }).connect(sfxGain);
    const paperNoise = new Tone.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.004, decay: 0.16, sustain: 0, release: 0.08 }
    }).connect(paperFilter);
    paperNoise.volume.value = -8;

    const whooshFilter = new Tone.Filter({ type: 'bandpass', frequency: 400, Q: 1.2 }).connect(sfxGain);
    const whooshNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.18, decay: 0.45, sustain: 0, release: 0.2 }
    }).connect(whooshFilter);
    whooshNoise.volume.value = -14;

    const vibrato = new Tone.Vibrato(5.5, 0.06).connect(sfxReverb);
    const whistle = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.12, decay: 0.1, sustain: 0.8, release: 0.6 }
    }).connect(vibrato);
    whistle.volume.value = -17;

    const bell = new Tone.FMSynth({
      harmonicity: 3.01,
      modulationIndex: 11,
      envelope: { attack: 0.001, decay: 3, sustain: 0, release: 2 },
      modulationEnvelope: { attack: 0.002, decay: 1.4, sustain: 0, release: 1 }
    }).connect(sfxReverb);
    bell.volume.value = -14;

    const thump = new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.2 }
    }).connect(sfxGain);
    thump.volume.value = -10;

    const softSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sine' },
      envelope: { attack: 0.01, decay: 0.4, sustain: 0.2, release: 1.2 }
    }).connect(sfxReverb);
    softSynth.volume.value = -12;

    this.nodes = {
      paperNoise,
      paperFilter,
      whooshNoise,
      whooshFilter,
      whistle,
      bell,
      thump,
      softSynth,
      masterGain,
      ambienceGain,
      musicGain,
      sfxGain,
      windGain,
      windLfo,
      rainGain,
      locustGain,
      thunder,
      natureSynth,
      padSynth,
      padFilter,
      pluckSynth,
      sfxSynth,
      metalSynth,
      splashNoise,
      telegraphOsc
    };

    // Music generative loop
    let step = 0;
    this.musicLoop = new Tone.Loop((time) => {
      if (!this.enabled || !this.musicOn) return;
      const sc = this.mood.scale;
      if (step % 4 === 0) {
        const root = sc[0] * 0.5;
        const fifth = sc[2] * 0.5;
        padSynth.triggerAttackRelease([root, fifth], '2n', time, 0.25);
      }
      if (Math.random() < 0.72) {
        const note = sc[Math.floor(Math.random() * sc.length)];
        pluckSynth.triggerAttack(note, time);
      }
      step++;
    }, '1.4s').start(0);

    // Nature / Weather detail loop
    this.natureLoop = new Tone.Loop((time) => {
      if (!this.enabled || !this.ambienceOn) return;
      const h = ((this.env.time % 24) + 24) % 24;
      const isNight = h < 5.5 || h > 19.2;
      const w = this.env.weather;

      if (w === 'rain' && Math.random() < 0.16) {
        thunder.triggerAttackRelease(42 + Math.random() * 14, '1.2s', time, 0.35);
      } else if (isNight && w !== 'snow' && w !== 'rain' && this.env.season !== 'winter') {
        if (Math.random() < 0.55) {
          // Subtle night cricket pulse
          const f = 3200 + Math.random() * 400;
          natureSynth.triggerAttackRelease(f, 0.04, time, 0.035);
          natureSynth.triggerAttackRelease(f, 0.04, time + 0.07, 0.035);
        }
      } else if (!isNight && (w === 'clear' || w === 'overcast') && this.env.season !== 'winter') {
        if (Math.random() < 0.42) {
          // Sparse daytime birdsong
          const base = 1320 + Math.random() * 700;
          natureSynth.triggerAttackRelease(base, 0.06, time, 0.04);
          natureSynth.triggerAttackRelease(base * 1.25, 0.08, time + 0.09, 0.035);
        }
      }
    }, '1.9s').start(0);

    Tone.Transport.start();
    this.started = true;
    this.applyEnvironment(this.env, this.chapterIdx, this.mood);
  }

  async setEnabled(on) {
    this.enabled = on;
    if (on && !this.started) {
      await this.init();
    }
    if (!this.started) return;
    const Tone = window.Tone;
    const target = on ? this.masterVol : 0;
    this.nodes.masterGain.gain.rampTo(target, 0.25);
    if (on && Tone.context.state !== 'running') {
      await Tone.context.resume();
    }
  }

  setLayerToggles({ ambienceOn, musicOn, masterVol }) {
    if (typeof ambienceOn === 'boolean') this.ambienceOn = ambienceOn;
    if (typeof musicOn === 'boolean') this.musicOn = musicOn;
    if (typeof masterVol === 'number') this.masterVol = masterVol;
    if (!this.started) return;
    this.nodes.ambienceGain.gain.rampTo(this.ambienceOn ? 0.55 : 0, 0.2);
    this.nodes.musicGain.gain.rampTo(this.musicOn ? 0.42 : 0, 0.2);
    if (this.enabled) {
      this.nodes.masterGain.gain.rampTo(this.masterVol, 0.15);
    }
  }

  applyEnvironment(env, chapterIdx, mood) {
    this.env = { ...env };
    this.chapterIdx = chapterIdx;
    if (mood) this.mood = mood;
    if (!this.started) return;

    const w = env.weather;
    const windLevel =
      w === 'drought' ? 0.42 :
      w === 'snow' ? 0.38 :
      w === 'rain' ? 0.28 :
      w === 'locust' ? 0.24 :
      w === 'overcast' ? 0.18 : 0.12;

    this.nodes.windGain.gain.rampTo(windLevel, 0.5);
    this.nodes.windLfo.frequency.value = w === 'drought' || w === 'snow' ? 0.32 : 0.14;
    this.nodes.rainGain.gain.rampTo(w === 'rain' ? 0.34 : 0.0, 0.5);
    this.nodes.locustGain.gain.rampTo(w === 'locust' ? 0.14 : 0.0, 0.4);
    this.nodes.padFilter.frequency.rampTo(380 + (this.mood.brightness || 0.5) * 900, 0.6);
  }

  // Interactive SFX helpers
  playChime(freq = 523.25) {
    if (!this.enabled || !this.started) return;
    this.nodes.pluckSynth.triggerAttack(freq);
  }

  playCartCreak() {
    if (!this.enabled || !this.started) return;
    const now = window.Tone.now();
    this.nodes.sfxSynth.triggerAttackRelease(185, 0.12, now, 0.22);
    this.nodes.sfxSynth.triggerAttackRelease(162, 0.14, now + 0.12, 0.16);
  }

  playWellSplash() {
    if (!this.enabled || !this.started) return;
    const now = window.Tone.now();
    this.nodes.sfxSynth.triggerAttackRelease(280, 0.04, now, 0.2);
    this.nodes.sfxSynth.triggerAttackRelease(310, 0.04, now + 0.09, 0.2);
    this.nodes.splashNoise.triggerAttackRelease(0.32, now + 0.25);
  }

  playMillGrind() {
    if (!this.enabled || !this.started) return;
    this.nodes.sfxSynth.triggerAttackRelease(110, 0.22, window.Tone.now(), 0.26);
  }

  playScaleClink() {
    if (!this.enabled || !this.started) return;
    this.nodes.metalSynth.triggerAttackRelease(0.18, window.Tone.now(), 0.3);
  }

  playCameraFlash() {
    if (!this.enabled || !this.started) return;
    const now = window.Tone.now();
    this.nodes.metalSynth.triggerAttackRelease(0.06, now, 0.4);
    this.nodes.sfxSynth.triggerAttackRelease(1480, 0.08, now + 0.03, 0.12);
  }

  playTelegraphMorse() {
    if (!this.enabled || !this.started) return;
    const now = window.Tone.now();
    // "... --- ..." (SOS / urgent dispatch)
    const pattern = [0.06, 0.06, 0.06, 0.16, 0.16, 0.16];
    let t = now;
    for (const d of pattern) {
      this.nodes.telegraphOsc.triggerAttackRelease(820, d, t, 0.35);
      t += d + 0.07;
    }
  }

  playTypewriterKey() {
    if (!this.enabled || !this.started) return;
    this.nodes.metalSynth.triggerAttackRelease(0.04, window.Tone.now(), 0.25);
  }

  playPageTurn() {
    if (!this.enabled || !this.started) return;
    const now = window.Tone.now();
    this.nodes.paperFilter.frequency.cancelScheduledValues(now);
    this.nodes.paperFilter.frequency.setValueAtTime(900, now);
    this.nodes.paperFilter.frequency.exponentialRampToValueAtTime(4200, now + 0.16);
    this.nodes.paperNoise.triggerAttackRelease(0.14, now);
    this.nodes.paperNoise.triggerAttackRelease(0.08, now + 0.12, 0.5);
  }

  playWhoosh() {
    if (!this.enabled || !this.started) return;
    const now = window.Tone.now();
    const f = this.nodes.whooshFilter.frequency;
    f.cancelScheduledValues(now);
    f.setValueAtTime(260, now);
    f.exponentialRampToValueAtTime(2600, now + 0.45);
    f.exponentialRampToValueAtTime(500, now + 0.8);
    this.nodes.whooshNoise.triggerAttackRelease(0.55, now);
  }

  playTrainWhistle() {
    if (!this.enabled || !this.started) return;
    const now = window.Tone.now();
    this.nodes.whistle.triggerAttackRelease([466.16, 554.37, 698.46], 0.9, now, 0.5);
    this.nodes.whistle.triggerAttackRelease([466.16, 554.37, 698.46], 1.4, now + 1.05, 0.45);
  }

  playBell(freq = 110) {
    if (!this.enabled || !this.started) return;
    this.nodes.bell.triggerAttackRelease(freq, 3, window.Tone.now(), 0.8);
  }

  playStamp() {
    if (!this.enabled || !this.started) return;
    const now = window.Tone.now();
    this.nodes.thump.triggerAttackRelease(90, 0.2, now, 0.9);
    this.nodes.paperNoise.triggerAttackRelease(0.05, now + 0.01, 0.6);
  }

  playEmpathy() {
    if (!this.enabled || !this.started) return;
    const now = window.Tone.now();
    this.nodes.softSynth.triggerAttackRelease(523.25, 0.5, now, 0.5);
    this.nodes.softSynth.triggerAttackRelease(659.25, 0.5, now + 0.14, 0.5);
    this.nodes.softSynth.triggerAttackRelease(783.99, 0.9, now + 0.28, 0.45);
  }

  playSoftThud() {
    if (!this.enabled || !this.started) return;
    this.nodes.thump.triggerAttackRelease(62, 0.3, window.Tone.now(), 0.5);
  }

  playClick() {
    if (!this.enabled || !this.started) return;
    this.nodes.sfxSynth.triggerAttackRelease(1320, 0.025, window.Tone.now(), 0.08);
  }

  playBreathCue(phase) {
    if (!this.enabled || !this.started) return;
    const notes = { in: 392, out: 293.66 };
    if (notes[phase]) this.nodes.softSynth.triggerAttackRelease(notes[phase], 1.2, window.Tone.now(), 0.25);
  }

  getSpectrumData() {
    if (!this.started || !this.fftAnalyser) return null;
    return this.fftAnalyser.getValue();
  }

  getWaveformData() {
    if (!this.started || !this.waveAnalyser) return null;
    return this.waveAnalyser.getValue();
  }
}

const MIN_INTERFERENCE_DURATION_MS = 650;

export class RetroTvAudio {
  constructor(video, { soundToggleEl, volumeControlEl, balanceControlEl, reduce }) {
    this.video = video;
    this.soundToggleEl = soundToggleEl;
    this.volumeControlEl = volumeControlEl;
    this.balanceControlEl = balanceControlEl;
    this.reduce = reduce;

    this.soundEnabled = true;
    this.audioUnlocked = true;
    this.isLoading = false;
    this.isTvVisible = false;
    this.interferenceSource = null;
    this.interferenceGain = null;
    this.interferenceLevel = 0;
    this.interferenceStartedAt = 0;
    this.interferenceStopTimer = 0;
    this.balance = 50;
    this.audioContext = null;
    this.mediaSource = null;
    this.stereoPanner = null;
    this.audioResumePending = null;

    if (window.AudioContext || window.webkitAudioContext) this.ensureAudioContext();
    this.updateVolumeControls();
    this.updateBalanceControl();
    this.updateSoundToggle();
    this.video.addEventListener('loadstart', () => this.setLoadingNoise(true));
    this.video.addEventListener('waiting', () => this.setLoadingNoise(true));
    this.video.addEventListener('stalled', () => this.setLoadingNoise(true));
    this.video.addEventListener('canplay', () => this.setLoadingNoise(false));
    this.video.addEventListener('playing', () => this.setLoadingNoise(false));
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    this.video.muted = !this.soundEnabled;

    if (this.soundEnabled) {
      this.audioUnlocked = true;
      this.ensureAudioRouting();
      this.resumeAudioContext();
    }

    this.updateSoundToggle();
    this.setLoadingNoise(this.isLoading);
  }

  updateSoundToggle() {
    if (!this.soundToggleEl) return;
    this.soundToggleEl.setAttribute('aria-pressed', String(this.soundEnabled));
    this.soundToggleEl.setAttribute(
      'aria-label',
      this.soundEnabled ? 'Silenciar televisor' : 'Activar sonido del televisor'
    );
  }

  updateVolumeControls() {
    if (!this.volumeControlEl) return;
    this.volumeControlEl.value = String(Math.round(this.video.volume * 100));
    this.volumeControlEl.disabled = this.reduce;
  }

  setVolume(value) {
    this.video.volume = Math.max(0, Math.min(1, value / 100));

    if (this.video.volume > 0) {
      this.soundEnabled = true;
      this.audioUnlocked = true;
      this.video.muted = false;
      this.ensureAudioRouting();
      this.resumeAudioContext();
    }

    this.updateSoundToggle();
    this.updateVolumeControls();
    this.setLoadingNoise(this.isLoading);
  }

  updateBalanceControl() {
    if (!this.balanceControlEl) return;
    this.balanceControlEl.value = String(this.balance);
    this.balanceControlEl.disabled = this.reduce;
    this.balanceControlEl.setAttribute('aria-valuetext', this.getBalanceLabel());
  }

  getBalanceLabel() {
    if (this.balance === 50) return 'Centro';
    const side = this.balance < 50 ? 'Izquierda' : 'Derecha';
    const amount = Math.abs(this.balance - 50) * 2;
    return `${side} ${amount}%`;
  }

  ensureAudioContext() {
    if (this.audioContext) return true;
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return false;

    try {
      this.audioContext = new AudioContextConstructor();
      try {
        this.initInterferenceNoise();
      } catch (error) {
        console.error('No se pudo iniciar el sonido de interferencia del televisor.', error);
      }
      return true;
    } catch (error) {
      console.error('No se pudo iniciar el audio del televisor.', error);
      return false;
    }
  }

  ensureAudioRouting() {
    if (this.stereoPanner) return true;
    if (!this.ensureAudioContext()) {
      console.error('Este navegador no admite el balance estéreo del televisor.');
      if (this.balanceControlEl) this.balanceControlEl.disabled = true;
      return false;
    }

    const context = this.audioContext;
    if (typeof context.createStereoPanner !== 'function') {
      console.error('Este navegador no admite el balance estéreo del televisor.');
      if (this.balanceControlEl) this.balanceControlEl.disabled = true;
      return false;
    }

    try {
      const panner = context.createStereoPanner();
      const source = context.createMediaElementSource(this.video);
      source.connect(panner);
      panner.connect(context.destination);
      this.mediaSource = source;
      this.stereoPanner = panner;
      return true;
    } catch (error) {
      console.error('No se pudo habilitar el balance estéreo del televisor.', error);
      if (this.balanceControlEl) this.balanceControlEl.disabled = true;
      return false;
    }
  }

  setBalance(value) {
    this.balance = Math.round(Math.max(0, Math.min(100, value)));
    this.updateBalanceControl();

    if (!this.ensureAudioRouting()) return;
    this.stereoPanner.pan.value = (this.balance - 50) / 50;
    this.resumeAudioContext();
  }

  initInterferenceNoise() {
    if (!this.audioContext || this.interferenceSource) return;

    const context = this.audioContext;
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.6;

    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    source.start();

    this.interferenceSource = source;
    this.interferenceGain = gain;
    this.interferenceLevel = 0;
    this.setLoadingNoise(this.isLoading);
  }

  setLoadingNoise(loading) {
    const wasLoading = this.isLoading;
    this.isLoading = Boolean(loading);

    if (this.isLoading) {
      if (!wasLoading) this.interferenceStartedAt = performance.now();
      if (this.interferenceStopTimer) {
        clearTimeout(this.interferenceStopTimer);
        this.interferenceStopTimer = 0;
      }
    } else if (wasLoading && this.canPlayInterference()) {
      const remaining = this.interferenceStartedAt +
        MIN_INTERFERENCE_DURATION_MS -
        performance.now();
      if (remaining > 0) {
        this.interferenceStopTimer = setTimeout(() => {
          this.interferenceStopTimer = 0;
          this.setLoadingNoise(false);
        }, remaining);
      }
    } else if (this.interferenceStopTimer && !this.canPlayInterference()) {
      clearTimeout(this.interferenceStopTimer);
      this.interferenceStopTimer = 0;
    }

    if (!this.interferenceGain || !this.audioContext) return;

    const audible = (this.isLoading || this.interferenceStopTimer) &&
      this.canPlayInterference();
    const level = audible ? this.video.volume * 0.22 : 0;
    if (Math.abs(level - this.interferenceLevel) < 0.001) return;

    const now = this.audioContext.currentTime;
    const gain = this.interferenceGain.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(level, now, level > 0 ? 0.035 : 0.08);
    this.interferenceLevel = level;
  }

  canPlayInterference() {
    return this.soundEnabled &&
      this.audioUnlocked &&
      !this.video.muted &&
      this.video.volume > 0 &&
      this.isTvVisible &&
      !this.video.error &&
      this.audioContext &&
      this.audioContext.state === 'running';
  }

  setTvVisible(visible) {
    this.isTvVisible = Boolean(visible);
    if (!this.isTvVisible) this.setLoadingNoise(false);
  }

  unlockAudio() {
    if (!this.soundEnabled) return;

    this.audioUnlocked = true;
    this.video.muted = false;
    this.ensureAudioRouting();
    this.resumeAudioContext();
    this.setLoadingNoise(this.isLoading);
  }

  resumeAudioContext() {
    if (!this.audioContext || this.audioContext.state !== 'suspended' || this.audioResumePending) return;
    this.audioResumePending = this.audioContext.resume()
      .then(() => this.setLoadingNoise(this.isLoading))
      .catch(error => {
        console.error('No se pudo reanudar el audio del televisor.', error);
      })
      .finally(() => {
        this.audioResumePending = null;
      });
  }
}

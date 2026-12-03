import { TV_CHANNELS } from '../data/channels.js';
import { getNextChannelIndex } from './channelNavigation.js';

export class RetroTv {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d');

    this.retroTv = document.getElementById('retroTv');
    this.osdEl = document.getElementById('tvChannel');
    this.dialEl = document.getElementById('tvDial');
    this.previousEl = document.getElementById('tvPrevious');
    this.soundToggleEl = document.getElementById('tvSoundToggle');
    this.volumeControlEl = document.getElementById('tvVolumeControl');
    this.balanceControlEl = document.getElementById('tvBalanceControl');

    this.isTvVisible = false;
    this.current = 0;
    this.nextDialRotation = 0;
    this.previousDialRotation = 0;
    this.changing = false;
    this.lastSwitch = performance.now();
    this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.channelDuration = 9000;
    this.lastFrame = 0;
    this.loopFrame = 0;
    this.changeTimer = 0;
    this.observer = null;

    this.noiseCan = document.createElement('canvas');
    this.noiseCan.width = 160;
    this.noiseCan.height = 120;
    this.noiseCtx = this.noiseCan.getContext('2d');
    this.noiseFrames = [];

    this.initNoise();

    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.volume = 0.5;
    this.video.loop = true;
    this.video.playsInline = true;
    this.video.preload = 'auto';

    this.channels = TV_CHANNELS;
    this.dialStep = 30;
    this.balance = 50;
    this.audioContext = null;
    this.mediaSource = null;
    this.stereoPanner = null;
    this.audioResumePending = null;
    this.updateVolumeControls();
    this.updateBalanceControl();
    this.video.addEventListener('error', () => {
      console.error(`No se pudo cargar el video del canal ${this.channels[this.current].name}.`, this.video.error);
    });

    this.initDOMEvents();
    if (!this.ctx) {
      this.canvas.hidden = true;
      this.updateOSD();
      return;
    }

    this.W = this.canvas.width;
    this.H = this.canvas.height;
    this.initObserver();
    this.updateOSD();
  }

  initNoise() {
    for (let nf = 0; nf < 6; nf++) {
      const id = this.noiseCtx.createImageData(160, 120);
      for (let pi = 0; pi < id.data.length; pi += 4) {
        const v = (Math.random() * 255) | 0;
        id.data[pi] = v; id.data[pi+1] = v; id.data[pi+2] = v; id.data[pi+3] = 255;
      }
      this.noiseFrames.push(id);
    }
  }

  // --- Placeholder while a video loads ---
  drawStatic(t) {
    const f = Math.floor(t * 30) % this.noiseFrames.length;
    this.noiseCtx.putImageData(this.noiseFrames[f], 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.noiseCan, 0, 0, this.W, this.H);
    this.ctx.imageSmoothingEnabled = true;
    if (Math.random() < 0.08) {
      this.ctx.fillStyle = 'rgba(255,0,80,.22)';
      this.ctx.fillRect(0, Math.random() * this.H, this.W, 2);
    }
  }

  updateOSD() {
    const n = String(this.current + 1).padStart(2, '0');
    if (this.osdEl) this.osdEl.innerHTML = `CH ${n} <small>${this.channels[this.current].name}</small>`;
  }

  loadCurrentVideo() {
    const channel = this.channels[this.current];
    if (this.video.getAttribute('src') !== channel.src) {
      this.video.pause();
      this.video.src = channel.src;
      this.video.load();
    }

    if (!this.reduce) {
      const playPromise = this.video.play();
      if (playPromise) {
        playPromise.catch(error => {
          if (error.name !== 'AbortError') {
            console.error(`No se pudo reproducir el video del canal ${channel.name}.`, error);
          }
        });
      }
    }
  }

  toggleSound() {
    this.video.muted = !this.video.muted;
    this.updateSoundToggle();

    if (!this.video.muted) this.resumeAudioContext();
    if (!this.video.muted && this.isTvVisible) this.loadCurrentVideo();
  }

  updateSoundToggle() {
    const soundEnabled = !this.video.muted;

    if (this.soundToggleEl) {
      this.soundToggleEl.setAttribute('aria-pressed', String(soundEnabled));
      this.soundToggleEl.setAttribute(
        'aria-label',
        soundEnabled ? 'Silenciar televisor' : 'Activar sonido del televisor'
      );
    }
  }

  updateVolumeControls() {
    if (!this.volumeControlEl) return;
    this.volumeControlEl.value = String(Math.round(this.video.volume * 100));
    this.volumeControlEl.disabled = this.reduce;
  }

  setVolume(value) {
    this.video.volume = Math.max(0, Math.min(1, value / 100));

    if (this.video.volume > 0) {
      this.video.muted = false;
      this.resumeAudioContext();
    }
    this.updateSoundToggle();
    this.updateVolumeControls();

    if (!this.video.muted && this.isTvVisible && this.video.paused) this.loadCurrentVideo();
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

  ensureAudioRouting() {
    if (this.stereoPanner) return true;

    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      console.error('Este navegador no admite el balance estéreo del televisor.');
      if (this.balanceControlEl) this.balanceControlEl.disabled = true;
      return false;
    }

    try {
      const context = new AudioContextConstructor();
      if (typeof context.createStereoPanner !== 'function') {
        console.error('Este navegador no admite el balance estéreo del televisor.');
        if (this.balanceControlEl) this.balanceControlEl.disabled = true;
        return false;
      }

      const panner = context.createStereoPanner();
      const source = context.createMediaElementSource(this.video);
      source.connect(panner);
      panner.connect(context.destination);
      this.audioContext = context;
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

  resumeAudioContext() {
    if (!this.audioContext || this.audioContext.state !== 'suspended' || this.audioResumePending) return;
    this.audioResumePending = this.audioContext.resume()
      .catch(error => {
        console.error('No se pudo reanudar el audio del televisor.', error);
      })
      .finally(() => {
        this.audioResumePending = null;
      });
  }

  drawVideo(t) {
    if (this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      this.ctx.drawImage(this.video, 0, 0, this.W, this.H);
    } else {
      this.drawStatic(t);
    }
  }

  changeChannel(dir = 1) {
    if (this.changing) return;
    this.changing = true;
    this.current = getNextChannelIndex(this.current, dir, this.channels.length);
    this.updateOSD();
    if (dir > 0 && this.dialEl) {
      this.nextDialRotation += this.dialStep;
      this.dialEl.style.setProperty('--rotation', `${this.nextDialRotation}deg`);
    } else if (dir < 0 && this.previousEl) {
      this.previousDialRotation -= this.dialStep;
      this.previousEl.style.setProperty('--rotation', `${this.previousDialRotation}deg`);
    }
    if (this.isTvVisible) this.loadCurrentVideo();
    if (this.retroTv) this.retroTv.classList.add('is-changing');

    this.changeTimer = window.setTimeout(() => {
      if (this.retroTv) this.retroTv.classList.remove('is-changing');
      this.changing = false; this.lastSwitch = performance.now();
    }, 220);
  }

  loop(now) {
    this.loopFrame = 0;
    if (!this.isTvVisible) return;
    if (this.reduce && now - this.lastFrame < 500) {
      this.loopFrame = requestAnimationFrame(this.loop.bind(this));
      return;
    }
    this.lastFrame = now;
    this.ctx.fillStyle = '#000'; this.ctx.fillRect(0, 0, this.W, this.H);

    this.drawVideo(now / 1000);

    if (!this.changing && !this.reduce && now - this.lastSwitch > this.channelDuration) {
      this.changeChannel(1);
    }
    this.loopFrame = requestAnimationFrame(this.loop.bind(this));
  }

  initObserver() {
    if (!('IntersectionObserver' in window)) {
      this.isTvVisible = true;
      this.loadCurrentVideo();
      this.loopFrame = requestAnimationFrame(this.loop.bind(this));
      return;
    }

    this.observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          this.isTvVisible = true;
          this.lastFrame = performance.now();
          this.loadCurrentVideo();
          if (!this.loopFrame) this.loopFrame = requestAnimationFrame(this.loop.bind(this));
        } else {
          this.isTvVisible = false;
          this.video.pause();
          if (this.loopFrame) {
            cancelAnimationFrame(this.loopFrame);
            this.loopFrame = 0;
          }
        }
      });
    }, { threshold: 0.1 });

    if (this.retroTv) this.observer.observe(this.retroTv);
  }

  initDOMEvents() {
    if (this.soundToggleEl) {
      this.soundToggleEl.disabled = this.reduce;
      this.soundToggleEl.addEventListener('click', () => this.toggleSound());
    }
    if (this.volumeControlEl) {
      this.volumeControlEl.addEventListener('input', () => this.setVolume(Number(this.volumeControlEl.value)));
    }
    if (this.balanceControlEl) {
      this.balanceControlEl.addEventListener('input', () => this.setBalance(Number(this.balanceControlEl.value)));
    }

    if (this.canvas) {
      this.canvas.setAttribute('tabindex', '0');
      this.canvas.setAttribute('role', 'button');
      this.canvas.addEventListener('click', () => this.changeChannel(1));
      this.canvas.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.changeChannel(1);
        }
      });
    }
    if (this.dialEl) {
      this.dialEl.addEventListener('click', () => this.changeChannel(1));
    }
    if (this.previousEl) this.previousEl.addEventListener('click', () => this.changeChannel(-1));
  }
}
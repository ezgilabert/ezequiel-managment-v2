import { TV_CHANNELS } from '../data/channels.js';
import { getNextChannelIndex } from './channelNavigation.js';
import { RetroTvAudio } from './retroTvAudio.js';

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
    this.observer = null;

    this.noiseCan = document.createElement('canvas');
    this.noiseCan.width = 160;
    this.noiseCan.height = 120;
    this.noiseCtx = this.noiseCan.getContext('2d');
    this.noiseFrames = [];

    this.video = document.createElement('video');
    this.video.muted = false;
    this.video.volume = 0.5;
    this.video.loop = true;
    this.video.playsInline = true;
    this.video.preload = 'none';

    this.channels = TV_CHANNELS;
    this.dialStep = 30;
    this.audio = new RetroTvAudio(this.video, {
      soundToggleEl: this.soundToggleEl,
      volumeControlEl: this.volumeControlEl,
      balanceControlEl: this.balanceControlEl,
      reduce: this.reduce
    });
    this.video.addEventListener('error', () => {
      this.audio.setLoadingNoise(false);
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
    if (this.noiseFrames.length) return;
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
    if (!this.isTvVisible) return;

    const channel = this.channels[this.current];
    if (this.video.getAttribute('src') !== channel.src) {
      this.video.pause();
      this.video.src = channel.src;
      this.audio.setLoadingNoise(true);
      this.video.load();
    }

    if (!this.reduce) {
      this.video.muted = !this.audio.soundEnabled || !this.audio.audioUnlocked;
      const playPromise = this.video.play();
      if (playPromise) {
        playPromise.catch(error => this.handlePlayError(channel, error));
      }
    }
  }

  handlePlayError(channel, error, allowMutedFallback = true) {
    if (error.name === 'AbortError') return;
    if (error.name === 'NotAllowedError') {
      if (
        allowMutedFallback &&
        this.audio.soundEnabled &&
        this.audio.audioUnlocked &&
        this.video.getAttribute('src') === channel.src
      ) {
        this.audio.audioUnlocked = false;
        this.video.muted = true;
        this.audio.setLoadingNoise(this.audio.isLoading);
        const mutedPlayPromise = this.video.play();
        if (mutedPlayPromise) {
          mutedPlayPromise.catch(fallbackError => this.handlePlayError(channel, fallbackError, false));
        }
      }
      return;
    }
    console.error(`No se pudo reproducir el video del canal ${channel.name}.`, error);
  }

  toggleSound() {
    this.audio.toggleSound();
    if (this.audio.soundEnabled && this.isTvVisible) this.loadCurrentVideo();
  }

  setVolume(value) {
    this.audio.setVolume(value);
    if (this.audio.soundEnabled && this.isTvVisible && this.video.paused) this.loadCurrentVideo();
  }

  unlockAudio() {
    this.audio.unlockAudio();
    if (this.audio.soundEnabled && this.isTvVisible && this.video.paused) this.loadCurrentVideo();
  }

  setBalance(value) {
    this.audio.setBalance(value);
  }

  drawVideo(t) {
    if (this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      if (this.video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
        this.audio.setLoadingNoise(false);
      }
      this.ctx.drawImage(this.video, 0, 0, this.W, this.H);
    } else {
      this.audio.setLoadingNoise(!this.video.error);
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

    window.setTimeout(() => {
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
      if (!this.retroTv) return;
      const checkVisibility = () => {
        const bounds = this.retroTv.getBoundingClientRect();
        this.setTvVisible(bounds.bottom > 0 && bounds.top < window.innerHeight);
      };
      window.addEventListener('scroll', checkVisibility, { passive: true });
      window.addEventListener('resize', checkVisibility);
      checkVisibility();
      return;
    }

    this.observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        this.setTvVisible(entry.isIntersecting);
      });
    }, { threshold: 0.1 });

    if (this.retroTv) this.observer.observe(this.retroTv);
  }

  setTvVisible(visible) {
    const isVisible = Boolean(visible);
    if (this.isTvVisible === isVisible) return;

    this.isTvVisible = isVisible;
    this.audio.setTvVisible(isVisible);
    if (isVisible) {
      this.initNoise();
      this.lastFrame = performance.now();
      this.loadCurrentVideo();
      if (!this.loopFrame) this.loopFrame = requestAnimationFrame(this.loop.bind(this));
      return;
    }

    this.video.pause();
    if (this.loopFrame) {
      cancelAnimationFrame(this.loopFrame);
      this.loopFrame = 0;
    }
  }

  initDOMEvents() {
    if (this.retroTv) {
      this.retroTv.addEventListener('pointerdown', () => this.unlockAudio());
      this.retroTv.addEventListener('keydown', () => this.unlockAudio());
    }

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
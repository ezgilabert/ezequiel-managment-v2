export class RetroTv {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d');
    this.W = this.canvas.width;
    this.H = this.canvas.height;

    this.retroTv = document.getElementById('retroTv');
    this.osdEl = document.getElementById('tvChannel');
    this.dialEl = document.getElementById('tvDial');
    this.previousEl = document.getElementById('tvPrevious');
    this.soundToggleEl = document.getElementById('tvSoundToggle');

    this.isTvVisible = false;
    this.current = 0;
    this.nextDialRotation = 0;
    this.previousDialRotation = 0;
    this.changing = false;
    this.lastSwitch = performance.now();
    this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.channelDuration = 9000;
    this.lastFrame = 0;

    this.noiseCan = document.createElement('canvas');
    this.noiseCan.width = 160;
    this.noiseCan.height = 120;
    this.noiseCtx = this.noiseCan.getContext('2d');
    this.noiseFrames = [];

    this.initNoise();

    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.loop = true;
    this.video.playsInline = true;
    this.video.preload = 'auto';

    this.channels = [
      { name: 'CAMPERVAN', src: 'assets/videos/campervan.mp4' },
      { name: 'SPACE', src: 'assets/videos/space.mp4' },
      { name: 'FOAM', src: 'assets/videos/foam.mp4' },
      { name: 'SOCCER LEOPARD', src: 'assets/videos/soccer-leopard.mp4' },
      { name: 'MIRROR MONKEY', src: 'assets/videos/mirror-monkey.mp4' },
      { name: 'SANTA CLAUS', src: 'assets/videos/santa-claus.mp4' },
      { name: 'SHARK', src: 'assets/videos/shark.mp4' },
      { name: 'SHOPPING BULL', src: 'assets/videos/shopping-bull.mp4' },
      { name: 'BEAR CAVE', src: 'assets/videos/bear-cave.mp4' },
      { name: 'BASKETBALL TRAIN', src: 'assets/videos/basketball-train.mp4' },
      { name: 'CAPYBARA NOTE', src: 'assets/videos/capybara-note.mp4' },
      { name: 'MUSICAL RESONANCE', src: 'assets/videos/musical-resonance.mp4' },
      { name: 'AIR DJ', src: 'assets/videos/air-dj.mp4' },
      { name: 'WATER COOKING', src: 'assets/videos/water-cooking.mp4' }
    ];
    this.video.addEventListener('error', () => {
      console.error(`No se pudo cargar el video del canal ${this.channels[this.current].name}.`, this.video.error);
    });

    this.initDOMEvents();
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
    const soundEnabled = !this.video.muted;

    if (this.soundToggleEl) {
      this.soundToggleEl.setAttribute('aria-pressed', String(soundEnabled));
      this.soundToggleEl.setAttribute(
        'aria-label',
        soundEnabled ? 'Silenciar televisor' : 'Activar sonido del televisor'
      );
    }

    if (soundEnabled && this.isTvVisible) this.loadCurrentVideo();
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
    this.current = (this.current + dir + this.channels.length) % this.channels.length;
    this.updateOSD();
    if (dir > 0 && this.dialEl) {
      this.nextDialRotation = (this.nextDialRotation + 30) % 360;
      this.dialEl.style.setProperty('--rotation', `${this.nextDialRotation}deg`);
    } else if (dir < 0 && this.previousEl) {
      this.previousDialRotation = (this.previousDialRotation - 30 + 360) % 360;
      this.previousEl.style.setProperty('--rotation', `${this.previousDialRotation}deg`);
    }
    if (this.isTvVisible) this.loadCurrentVideo();
    if (this.retroTv) this.retroTv.classList.add('is-changing');

    setTimeout(() => {
      if (this.retroTv) this.retroTv.classList.remove('is-changing');
      this.changing = false; this.lastSwitch = performance.now();
    }, 220);
  }

  loop(now) {
    if (!this.isTvVisible) return;
    if (this.reduce && now - this.lastFrame < 500) { requestAnimationFrame(this.loop.bind(this)); return; }
    this.lastFrame = now;
    this.ctx.fillStyle = '#000'; this.ctx.fillRect(0, 0, this.W, this.H);

    this.drawVideo(now / 1000);

    if (!this.changing && !this.reduce && now - this.lastSwitch > this.channelDuration) {
      this.changeChannel(1);
    }
    requestAnimationFrame(this.loop.bind(this));
  }

  initObserver() {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          this.isTvVisible = true;
          this.lastFrame = performance.now();
          this.loadCurrentVideo();
          requestAnimationFrame(this.loop.bind(this));
        } else {
          this.isTvVisible = false;
          this.video.pause();
        }
      });
    }, { threshold: 0.1 });

    if (this.retroTv) observer.observe(this.retroTv);
  }

  initDOMEvents() {
    if (this.soundToggleEl) {
      this.soundToggleEl.disabled = this.reduce;
      this.soundToggleEl.addEventListener('click', () => this.toggleSound());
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
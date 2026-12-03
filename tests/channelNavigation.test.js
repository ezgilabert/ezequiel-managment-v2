import assert from 'node:assert/strict';
import { getNextChannelIndex } from '../js/modules/channelNavigation.js';
import { RetroTv } from '../js/modules/retroTv.js';
import { RetroTvAudio } from '../js/modules/retroTvAudio.js';

assert.equal(getNextChannelIndex(0, -1, 14), 13);
assert.equal(getNextChannelIndex(13, 1, 14), 0);
assert.equal(getNextChannelIndex(4, 1, 14), 5);
assert.equal(getNextChannelIndex(4, -1, 14), 3);

function makeAudio(volume, muted = true) {
  const soundAttributes = new Map();
  const volumeControl = () => ({
    value: '',
    disabled: false,
    setAttribute: (name, value) => soundAttributes.set(name, value)
  });
  const stereoPanner = { pan: { value: 0 } };
  const audio = Object.create(RetroTvAudio.prototype);
  Object.assign(audio, {
    video: { volume, muted, error: null },
    soundToggleEl: { setAttribute: (name, value) => soundAttributes.set(name, value) },
    volumeControlEl: volumeControl(),
    balanceControlEl: volumeControl(),
    stereoPanner,
    audioContext: { state: 'running' },
    balance: 50,
    reduce: false,
    isTvVisible: false,
    soundEnabled: !muted,
    audioUnlocked: !muted,
    isLoading: false,
    interferenceGain: null,
    interferenceLevel: 0
  });
  return { audio, soundAttributes, stereoPanner };
}

const volumeTv = makeAudio(0.5);
volumeTv.audio.setVolume(60);
assert.equal(volumeTv.audio.video.volume, 0.6);
assert.equal(volumeTv.audio.video.muted, false);
assert.equal(volumeTv.soundAttributes.get('aria-pressed'), 'true');
assert.equal(volumeTv.audio.volumeControlEl.value, '60');
volumeTv.audio.setBalance(75);
assert.equal(volumeTv.stereoPanner.pan.value, 0.5);
assert.equal(volumeTv.audio.balanceControlEl.value, '75');
assert.equal(volumeTv.audio.video.volume, 0.6);
volumeTv.audio.setVolume(50);
assert.equal(volumeTv.audio.video.volume, 0.5);

const maxVolumeTv = makeAudio(1, false);
maxVolumeTv.audio.setVolume(100);
assert.equal(maxVolumeTv.audio.video.volume, 1);
maxVolumeTv.audio.setBalance(100);
assert.equal(maxVolumeTv.stereoPanner.pan.value, 1);

const minVolumeTv = makeAudio(0, false);
minVolumeTv.audio.setVolume(0);
assert.equal(minVolumeTv.audio.video.volume, 0);
minVolumeTv.audio.setBalance(0);
assert.equal(minVolumeTv.stereoPanner.pan.value, -1);

const loadingTv = makeAudio(0.5, false);
loadingTv.audio.updateSoundToggle();
assert.equal(loadingTv.soundAttributes.get('aria-pressed'), 'true');
let interferenceLevel = 0;
loadingTv.audio.interferenceGain = {
  gain: {
    cancelScheduledValues() {},
    setTargetAtTime(value) {
      interferenceLevel = value;
    }
  }
};
loadingTv.audio.audioContext = { state: 'running', currentTime: 0 };
loadingTv.audio.isTvVisible = true;
const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;
let startNoise;
globalThis.setTimeout = (callback, delay) => {
  assert.ok(delay > 0);
  startNoise = callback;
  return 1;
};
globalThis.clearTimeout = () => {};
try {
  loadingTv.audio.setLoadingNoise(true);
  assert.equal(interferenceLevel, 0);
  assert.equal(typeof startNoise, 'function');
  startNoise();
  assert.equal(interferenceLevel, 0.11);
  loadingTv.audio.setLoadingNoise(false);
  assert.equal(interferenceLevel, 0);
} finally {
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
}
loadingTv.audio.toggleSound();
assert.equal(loadingTv.audio.soundEnabled, false);
assert.equal(loadingTv.audio.video.muted, true);
assert.equal(interferenceLevel, 0);

const unlockAudio = makeAudio(0.5, false).audio;
unlockAudio.video.muted = true;
unlockAudio.audioUnlocked = false;
unlockAudio.ensureAudioRouting = () => true;
unlockAudio.resumeAudioContext = () => {};
unlockAudio.unlockAudio();
assert.equal(unlockAudio.video.muted, false);
assert.equal(unlockAudio.audioUnlocked, true);

async function testMutedAutoplayFallback() {
  const playError = new Error('Autoplay requires user interaction.');
  playError.name = 'NotAllowedError';
  let playCalls = 0;
  const video = {
    muted: false,
    volume: 0.5,
    src: '',
    getAttribute: () => video.src,
    pause() {},
    load() {},
    play() {
      playCalls++;
      return playCalls === 1 ? Promise.reject(playError) : Promise.resolve();
    }
  };
  const tv = Object.create(RetroTv.prototype);
  Object.assign(tv, {
    channels: [{ src: 'channel.mp4', name: 'TEST' }],
    current: 0,
    video,
    isTvVisible: true,
    reduce: false,
    audio: {
      soundEnabled: true,
      audioUnlocked: true,
      isLoading: false,
      setLoadingNoise(loading) {
        this.isLoading = Boolean(loading);
      }
    }
  });

  tv.loadCurrentVideo();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(playCalls, 2);
  assert.equal(video.muted, true);
  assert.equal(tv.audio.audioUnlocked, false);
}

await testMutedAutoplayFallback();

console.log('Channel navigation tests passed.');

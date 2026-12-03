import assert from 'node:assert/strict';
import { getNextChannelIndex } from '../js/modules/channelNavigation.js';
import { RetroTv } from '../js/modules/retroTv.js';

assert.equal(getNextChannelIndex(0, -1, 14), 13);
assert.equal(getNextChannelIndex(13, 1, 14), 0);
assert.equal(getNextChannelIndex(4, 1, 14), 5);
assert.equal(getNextChannelIndex(4, -1, 14), 3);

function makeTv(volume, muted = true) {
  const soundAttributes = new Map();
  const volumeControl = () => ({
    value: '',
    disabled: false,
    setAttribute: (name, value) => soundAttributes.set(name, value)
  });
  const stereoPanner = { pan: { value: 0 } };
  const tv = Object.create(RetroTv.prototype);
  Object.assign(tv, {
    video: { volume, muted },
    soundToggleEl: { setAttribute: (name, value) => soundAttributes.set(name, value) },
    volumeControlEl: volumeControl(),
    balanceControlEl: volumeControl(),
    stereoPanner,
    audioContext: { state: 'running' },
    balance: 50,
    reduce: false,
    isTvVisible: false
  });
  return { tv, soundAttributes, stereoPanner };
}

const volumeTv = makeTv(0.5);
volumeTv.tv.setVolume(60);
assert.equal(volumeTv.tv.video.volume, 0.6);
assert.equal(volumeTv.tv.video.muted, false);
assert.equal(volumeTv.soundAttributes.get('aria-pressed'), 'true');
assert.equal(volumeTv.tv.volumeControlEl.value, '60');
volumeTv.tv.setBalance(75);
assert.equal(volumeTv.stereoPanner.pan.value, 0.5);
assert.equal(volumeTv.tv.balanceControlEl.value, '75');
assert.equal(volumeTv.tv.video.volume, 0.6);
volumeTv.tv.setVolume(50);
assert.equal(volumeTv.tv.video.volume, 0.5);

const maxVolumeTv = makeTv(1, false);
maxVolumeTv.tv.setVolume(100);
assert.equal(maxVolumeTv.tv.video.volume, 1);
maxVolumeTv.tv.setBalance(100);
assert.equal(maxVolumeTv.stereoPanner.pan.value, 1);

const minVolumeTv = makeTv(0, false);
minVolumeTv.tv.setVolume(0);
assert.equal(minVolumeTv.tv.video.volume, 0);
minVolumeTv.tv.setBalance(0);
assert.equal(minVolumeTv.stereoPanner.pan.value, -1);

console.log('Channel navigation tests passed.');

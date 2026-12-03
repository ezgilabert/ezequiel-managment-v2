import assert from 'node:assert/strict';
import test from 'node:test';
import { RetroTv } from '../js/modules/retroTv.js';
import { RetroTvAudio } from '../js/modules/retroTvAudio.js';

function makeAudio({ volume = 0.5, muted = false, contextState = 'running' } = {}) {
  const soundAttributes = new Map();
  const volumeControl = {
    value: '',
    disabled: false,
    setAttribute: (name, value) => soundAttributes.set(name, value)
  };
  const balanceControl = {
    value: '',
    disabled: false,
    setAttribute: (name, value) => soundAttributes.set(name, value)
  };
  const audio = Object.create(RetroTvAudio.prototype);
  Object.assign(audio, {
    video: { volume, muted, error: null },
    soundToggleEl: { setAttribute: (name, value) => soundAttributes.set(name, value) },
    volumeControlEl: volumeControl,
    balanceControlEl: balanceControl,
    reduce: false,
    soundEnabled: !muted,
    audioUnlocked: !muted,
    isLoading: false,
    isTvVisible: true,
    interferenceGain: null,
    interferenceLevel: 0,
    interferenceStartedAt: 0,
    interferenceStopTimer: 0,
    audioContext: { state: contextState, currentTime: 0 },
    stereoPanner: { pan: { value: 0 } },
    balance: 50
  });
  return { audio, soundAttributes, volumeControl, balanceControl };
}

function attachGain(audio, onTarget) {
  audio.interferenceGain = {
    gain: {
      cancelScheduledValues() {},
      setTargetAtTime: onTarget
    }
  };
}

test('interference stays silent when sound is unavailable or the TV is hidden', () => {
  const cases = [
    ['muted', audio => { audio.video.muted = true; }],
    ['disabled', audio => { audio.soundEnabled = false; }],
    ['locked', audio => { audio.audioUnlocked = false; }],
    ['zero volume', audio => { audio.video.volume = 0; }],
    ['hidden TV', audio => { audio.isTvVisible = false; }],
    ['suspended context', audio => { audio.audioContext.state = 'suspended'; }]
  ];

  for (const [label, configure] of cases) {
    const { audio } = makeAudio();
    let level = 0.11;
    audio.interferenceLevel = level;
    attachGain(audio, value => { level = value; });
    configure(audio);
    audio.setLoadingNoise(true);
    assert.equal(level, 0, `${label} should suppress interference`);
  }
});

test('hiding the TV cancels pending interference startup', () => {
  const { audio } = makeAudio();
  let level = 0;
  attachGain(audio, value => { level = value; });

  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let startNoise;
  let clearedTimer;
  globalThis.setTimeout = (callback, delay) => {
    assert.ok(delay > 0);
    startNoise = callback;
    return 17;
  };
  globalThis.clearTimeout = timer => {
    clearedTimer = timer;
  };

  try {
    audio.setLoadingNoise(true);
    assert.equal(level, 0);
    audio.setTvVisible(false);
    assert.equal(clearedTimer, 17);
    assert.equal(audio.interferenceStartTimer, 0);
    assert.equal(level, 0);
    assert.equal(typeof startNoise, 'function');
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test('short loads stay silent, while sustained loads play interference only until ready', () => {
  const { audio } = makeAudio();
  let level = 0;
  attachGain(audio, value => { level = value; });

  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let startNoise;
  let clearedTimer;
  globalThis.setTimeout = callback => {
    startNoise = callback;
    return 23;
  };
  globalThis.clearTimeout = timer => {
    clearedTimer = timer;
  };

  try {
    audio.setLoadingNoise(true);
    audio.setLoadingNoise(false);
    assert.equal(clearedTimer, 23);
    assert.equal(level, 0);

    audio.setLoadingNoise(true);
    startNoise();
    assert.equal(level, 0.11);
    audio.setLoadingNoise(false);
    assert.equal(level, 0);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test('initializes the noise graph and routes video audio through stereo balance', async () => {
  const originalWindow = globalThis.window;
  const hadWindow = Object.hasOwn(globalThis, 'window');
  const events = new Map();
  const records = { noiseStarted: false, mediaSourceCount: 0 };
  const destination = {};
  const video = {
    volume: 0.5,
    muted: false,
    error: null,
    addEventListener: (name, listener) => events.set(name, listener)
  };
  const panner = {
    pan: { value: 0 },
    connect: target => { records.pannerDestination = target; }
  };
  const context = {
    state: 'suspended',
    sampleRate: 4,
    currentTime: 0,
    destination,
    createBuffer(_channels, length) {
      return { getChannelData: () => new Float32Array(length) };
    },
    createBufferSource() {
      return {
        connect: target => { records.noiseFilter = target; },
        start: () => { records.noiseStarted = true; }
      };
    },
    createBiquadFilter() {
      return {
        type: '',
        frequency: { value: 0 },
        Q: { value: 0 },
        connect: target => { records.filterGain = target; }
      };
    },
    createGain() {
      return {
        gain: {
          value: 0,
          cancelScheduledValues() {},
          setTargetAtTime: value => { records.noiseLevel = value; }
        },
        connect: target => { records.noiseDestination = target; }
      };
    },
    createStereoPanner: () => panner,
    createMediaElementSource(sourceVideo) {
      assert.equal(sourceVideo, video);
      records.mediaSourceCount++;
      return {
        connect: target => { records.mediaPanner = target; }
      };
    },
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
  };

  globalThis.window = {
    AudioContext: function AudioContext() { return context; },
    webkitAudioContext: null
  };

  try {
    const { volumeControl, balanceControl } = makeAudio();
    const initializedAudio = new RetroTvAudio(video, {
      soundToggleEl: { setAttribute() {} },
      volumeControlEl: volumeControl,
      balanceControlEl: balanceControl,
      reduce: false
    });

    assert.equal(video.volume, 0.65);
    assert.equal(volumeControl.value, '65');
    assert.equal(balanceControl.value, '35');
    assert.equal(records.noiseStarted, false);
    assert.deepEqual([...events.keys()].sort(), ['canplay', 'loadstart', 'playing', 'stalled', 'waiting']);
    initializedAudio.setTvVisible(true);
    assert.equal(records.noiseStarted, true);
    assert.equal(initializedAudio.ensureAudioRouting(), true);
    assert.equal(initializedAudio.ensureAudioRouting(), true);
    assert.equal(records.mediaSourceCount, 1);
    assert.equal(records.mediaPanner, panner);
    assert.equal(panner.pan.value, -0.3);

    initializedAudio.setBalance(75);
    assert.equal(panner.pan.value, 0.5);
    const resumePending = initializedAudio.audioResumePending;
    await resumePending;
    assert.equal(context.state, 'running');
    assert.equal(records.pannerDestination, destination);
  } finally {
    if (hadWindow) globalThis.window = originalWindow;
    else delete globalThis.window;
  }
});

test('does not load or play a channel before the TV is visible', () => {
  let loadCalls = 0;
  let playCalls = 0;
  const video = {
    getAttribute: () => null,
    pause() {},
    load() { loadCalls++; },
    play() {
      playCalls++;
      return Promise.resolve();
    }
  };
  const tv = Object.create(RetroTv.prototype);
  Object.assign(tv, {
    isTvVisible: false,
    channels: [{ src: 'channel.mp4', name: 'TEST' }],
    current: 0,
    video,
    audio: { setLoadingNoise() {} },
    reduce: false
  });

  tv.loadCurrentVideo();

  assert.equal(loadCalls, 0);
  assert.equal(playCalls, 0);
});

test('does not retry muted autoplay for an error from a stale channel', () => {
  const error = new Error('Autoplay is not allowed.');
  error.name = 'NotAllowedError';
  let playCalls = 0;
  const video = {
    muted: false,
    getAttribute: () => 'new-channel.mp4',
    play() {
      playCalls++;
      return Promise.resolve();
    }
  };
  const tv = Object.create(RetroTv.prototype);
  Object.assign(tv, {
    video,
    audio: {
      soundEnabled: true,
      audioUnlocked: true,
      isLoading: true,
      setLoadingNoise() {}
    }
  });

  tv.handlePlayError({ src: 'old-channel.mp4' }, error);

  assert.equal(playCalls, 0);
  assert.equal(video.muted, false);
  assert.equal(tv.audio.audioUnlocked, true);
});

test('screen input does not change channels, but the channel knobs do', () => {
  const createControl = () => {
    const listeners = new Map();
    return {
      addEventListener: (type, callback) => listeners.set(type, callback),
      dispatch(type, event) {
        listeners.get(type)?.(event);
      },
      listeners
    };
  };
  const screen = createControl();
  const nextDial = createControl();
  const previousDial = createControl();
  const tv = Object.create(RetroTv.prototype);
  const channelChanges = [];
  Object.assign(tv, {
    retroTv: null,
    soundToggleEl: null,
    volumeControlEl: null,
    balanceControlEl: null,
    canvas: screen,
    dialEl: nextDial,
    previousEl: previousDial
  });
  tv.changeChannel = direction => channelChanges.push(direction);

  tv.initDOMEvents();
  screen.dispatch('click');
  screen.dispatch('keydown', { key: 'Enter' });
  assert.deepEqual(channelChanges, []);

  nextDial.dispatch('click');
  previousDial.dispatch('click');
  assert.deepEqual(channelChanges, [1, -1]);
});

import assert from 'node:assert/strict';
import { getNextChannelIndex } from '../js/modules/channelNavigation.js';

assert.equal(getNextChannelIndex(0, -1, 14), 13);
assert.equal(getNextChannelIndex(13, 1, 14), 0);
assert.equal(getNextChannelIndex(4, 1, 14), 5);
assert.equal(getNextChannelIndex(4, -1, 14), 3);

console.log('Channel navigation tests passed.');

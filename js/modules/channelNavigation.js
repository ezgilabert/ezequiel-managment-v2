export function getNextChannelIndex(currentIndex, direction, channelCount) {
  if (!Number.isInteger(currentIndex) || !Number.isInteger(channelCount) || channelCount <= 0) {
    throw new RangeError('Channel navigation requires a valid index and channel count.');
  }

  return (currentIndex + direction + channelCount) % channelCount;
}

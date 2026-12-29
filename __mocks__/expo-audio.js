// The real one needs a phone. Tests of the sound player bring their own.
const player = {
  addListener: () => ({ remove() {} }),
  setActiveForLockScreen() {},
  clearLockScreenControls() {},
  replace() {},
  play() {},
  pause() {},
  seekTo: async () => {},
  remove() {},
};
module.exports = {
  createAudioPlayer: () => player,
  setAudioModeAsync: async () => {},
};

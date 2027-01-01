import { Image } from 'react-native';
import Sound from 'react-native-sound';

// Preload during the screen fade. The recorder must still work if playback fails.
export function createVoiceCues() {
  let disposed = false;
  let cancel;

  function load(asset) {
    try {
      const { uri } = Image.resolveAssetSource(asset);
      const player = new Sound(uri, '', () => {
        if (disposed) player.release();
      });
      return player;
    } catch {
      return null;
    }
  }

  const on = load(require('../assets/voice_on.wav'));
  const off = load(require('../assets/voice_off.wav'));

  function play(player) {
    if (disposed || !player?.isLoaded()) return;
    cancel?.();
    return new Promise(resolve => {
      // Allow for a cold audio device. A normal play resolves onEnd in ~220 ms.
      const timeout = setTimeout(stop, 800);
      function finish() {
        clearTimeout(timeout);
        if (cancel === stop) cancel = null;
        resolve();
      }
      function stop() {
        player.stop();
        finish();
      }
      cancel = stop;
      try {
        player.play(finish);
      } catch {
        finish();
      }
    });
  }

  return {
    start: () => play(on),
    stop: () => play(off),
    dispose() {
      disposed = true;
      cancel?.();
      on?.release();
      off?.release();
    },
  };
}

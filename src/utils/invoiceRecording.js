import { PermissionsAndroid, Platform } from 'react-native';
import RNFS from 'react-native-fs';
import { createSound } from 'react-native-nitro-sound';

// Pause keeps a single file open for Resume. Finalize only once, even across retries.
export function createRecording(cues, onLevel) {
  const path = RNFS.CachesDirectoryPath + '/invoice-' + Date.now() + '.m4a';
  let sound,
    disposed = false,
    finalized = false,
    pending = null;
  function run(action) {
    if (disposed || pending) return Promise.reject(new Error('Recorder unavailable'));
    pending = Promise.resolve()
      .then(action)
      .finally(() => {
        pending = null;
      });
    return pending;
  }
  return {
    get pending() {
      return !!pending;
    },
    get active() {
      return !finalized;
    },
    get finalized() {
      return finalized;
    },
    record() {
      return run(async () => {
        if (!sound && Platform.OS === 'android') {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          );
          if (granted !== PermissionsAndroid.RESULTS.GRANTED)
            throw Object.assign(new Error('Microphone denied'), { code: 'permission' });
        }
        if (disposed) return;
        // Keep both cues outside the captured audio, including on Resume.
        await cues?.start();
        if (disposed) return;
        if (sound) return sound.resumeRecorder();
        sound = createSound();
        if (onLevel) {
          sound.setSubscriptionDuration(0.08);
          sound.addRecordBackListener(event => {
            if (!disposed) onLevel(event.currentMetering);
          });
          await sound.startRecorder(path, undefined, true);
        } else await sound.startRecorder(path);
      });
    },
    pause() {
      return run(async () => {
        await sound.pauseRecorder();
        if (!disposed) await cues?.stop();
      });
    },
    finalize() {
      return run(async () => {
        if (!finalized) {
          await sound.stopRecorder();
          const info = await RNFS.stat(path);
          if (!Number(info.size)) throw new Error('Empty recording');
          finalized = true;
          if (Number(info.size)>5*1024*1024) throw Object.assign(new Error('Recording exceeds 5 MB. Record a shorter clip.'),{code:'audio_limit'});
        }
        return 'file://' + path;
      });
    },
    async dispose() {
      if (disposed) return;
      disposed = true;
      await pending?.catch(() => {});
      if (sound && onLevel) sound.removeRecordBackListener();
      if (sound && !finalized) await sound.stopRecorder().catch(() => {});
      sound = null;
      await RNFS.unlink(path).catch(() => {});
    },
  };
}

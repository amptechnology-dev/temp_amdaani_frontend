// Keep the native speech module compatible with the app's Android Gradle plugin.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '../node_modules/@react-native-voice/voice/android/build.gradle');
if (fs.existsSync(file)) {
  let source = fs.readFileSync(file, 'utf8');
  source = source.replace(/jcenter\(\)/g, 'mavenCentral()');
  if (!source.includes('namespace "com.wenkesj.voice"')) {
    source = source.replace('android {', 'android {\n    namespace "com.wenkesj.voice"');
  }
  source = source.replace(/implementation "com.android.support:appcompat-v7:\$\{supportVersion\}"/, 'implementation "androidx.appcompat:appcompat:1.7.0"');
  fs.writeFileSync(file, source);
}
const moduleFile = path.join(__dirname, '../node_modules/@react-native-voice/voice/android/src/main/java/com/wenkesj/voice/VoiceModule.java');
if (fs.existsSync(moduleFile)) {
  // Match the name used by the package's JS entry point (NativeModules.Voice).
  const source = fs.readFileSync(moduleFile, 'utf8');
  const patched = source
    .replace('return "RCTVoice";', 'return "Voice";')
    .replaceAll(
      'ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);',
      `ArrayList<String> matches = results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
    if (matches == null) matches = new ArrayList<>();`,
    )
    .replaceAll('      arr.pushString(result);', '      if (result != null) arr.pushString(result);');
  // Supply recognition hints only for the foreground wake listener.
  const marker = '    speech.startListening(intent);';
  const hints = `    if (android.os.Build.VERSION.SDK_INT >= 33 && opts.hasKey("AMDAANI_WAKE") && opts.getBoolean("AMDAANI_WAKE")) {
      intent.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS,
        new ArrayList<>(java.util.Arrays.asList("Amdaani", "Amdaani open Reports")));
    }
`;
  fs.writeFileSync(moduleFile, patched.includes('AMDAANI_WAKE') ? patched : patched.replace(marker, hints + marker));
}

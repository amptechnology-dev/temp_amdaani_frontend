// Enable the invoice's synchronous image-load cleanup in Android PDF output.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '../node_modules/react-native-html-to-pdf/android/src/main/java/android/print/PdfConverter.java');
if (fs.existsSync(file)) {
  const source = fs.readFileSync(file, 'utf8');
  const marker = 'settings.setDefaultTextEncodingName("utf-8");';
  if (!source.includes('settings.setJavaScriptEnabled(true);')) {
    if (!source.includes(marker)) throw new Error('PDF converter changed; review signature processing setup');
    fs.writeFileSync(file, source.replace(marker, marker + '\n        settings.setJavaScriptEnabled(true);'));
  }
}

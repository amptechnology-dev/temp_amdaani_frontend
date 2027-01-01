// Common speech-engine spellings of English billing terms.
const spellings = {
  সানফ্লাওয়ার: 'sunflower',
  সানফ্লাওয়ার্: 'sunflower',
  সানফ্লাওয়ার: 'sunflower',
  सनफ्लावर: 'sunflower',
  सनफ्लॉवर: 'sunflower',
  সানরাইজ: 'sunrise',
  সানরাইজ়: 'sunrise',
  সানরাইস: 'sunrise',
  অয়েল: 'oil',
  ওয়েল: 'oil',
  অয়েল্: 'oil',
  सनराइज: 'sunrise',
  सनराइज़: 'sunrise',
  ऑयल: 'oil',
  ऑइल: 'oil',
  বক্স: 'box',
  बॉक्स: 'box',
  ক্যাশ: 'cash',
  कैश: 'cash',
  পেমেন্ট: 'payment',
  पेमेंट: 'payment',
  জ্যাকেট: 'jacket',
  जैकेट: 'jacket',
  কর: 'koro',
  করুন: 'korun',
  দাম: 'dam',
  টাকা: 'taka',
  পিস: 'piece',
  প্যাকেট: 'packet',
  पैकेट: 'packet',
  किलो: 'kilo',
  কিলো: 'kilo',
  बिल: 'bill',
  বিল: 'bill',
  एक: 'ek',
  एकदम: 'ekdam',
  আছে: 'ache',
  भी: 'bhi',
  है: 'hai',
  हैं: 'hain',
  में: 'mein',
  नहीं: 'nahi',
  जोड़ो: 'jodo',
};
const words = new Map(
  Object.entries(spellings).map(([key, value]) => [key.normalize('NFD'), value]),
);

// Bengali and Devanagari share the same offsets for most letters and signs.
const vowels = {
  5: 'a',
  6: 'a',
  7: 'i',
  8: 'i',
  9: 'u',
  10: 'u',
  11: 'ri',
  13: 'e',
  14: 'e',
  15: 'e',
  16: 'ai',
  17: 'o',
  18: 'o',
  19: 'o',
  20: 'au',
};
const signs = {
  62: 'a',
  63: 'i',
  64: 'i',
  65: 'u',
  66: 'u',
  67: 'ri',
  69: 'e',
  70: 'e',
  71: 'e',
  72: 'ai',
  73: 'o',
  74: 'o',
  75: 'o',
  76: 'au',
  77: '',
};
const consonants = [
  'k',
  'kh',
  'g',
  'gh',
  'ng',
  'ch',
  'chh',
  'j',
  'jh',
  'ny',
  't',
  'th',
  'd',
  'dh',
  'n',
  't',
  'th',
  'd',
  'dh',
  'n',
  'n',
  'p',
  'ph',
  'b',
  'bh',
  'm',
  'y',
  'r',
  'r',
  'l',
  'l',
  'l',
  'v',
  'sh',
  'sh',
  's',
  'h',
];

function romanWord(raw) {
  const known = words.get(raw.normalize('NFD'));
  if (known) return known;
  const bengali = raw.charCodeAt(0) >= 0x980;
  const base = bengali ? 0x980 : 0x900;
  const codes = Array.from(raw.normalize('NFC'), c => c.charCodeAt(0) - base);
  let out = '';
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    if (code >= 102 && code <= 111) {
      out += String(code - 102);
      continue;
    }
    if (code >= 21 && code <= 57) {
      let sound = consonants[code - 21];
      if (codes[i + 1] === 60) {
        sound =
          { 22: 'kh', 28: 'z', 33: bengali ? 'r' : 'd', 34: 'rh', 43: 'f', 47: 'y' }[code] || sound;
        i++;
      }
      const next = codes[i + 1];
      out += sound;
      if (Object.prototype.hasOwnProperty.call(signs, next)) {
        out += signs[next];
        i++;
      } else if (
        next !== undefined &&
        next < 102 &&
        !(bengali && next === 47 && codes[i + 2] === 60)
      ) {
        out += bengali ? 'o' : 'a';
      }
    } else if (code === 1 || code === 2) out += bengali ? 'ng' : 'n';
    else if (code === 3) out += 'h';
    else if (code === 78 && bengali) out += 't';
    else out += vowels[code] || signs[code] || '';
  }
  return out;
}

export function voiceTranscript(text) {
  return text
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[।॥]/g, '.')
    .replace(/[\u0966-\u096f\u09e6-\u09ef]/g, digit => String((digit.charCodeAt(0) & 127) - 102))
    .replace(/(\d)(?=[\u0900-\u09ff])/g, '$1 ')
    .replace(/[\u0900-\u097f]+|[\u0980-\u09ff]+/g, romanWord);
}

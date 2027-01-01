import { format } from 'date-fns';

const suffixCount = 36 ** 4;
const issued = new Set();
let day;

export function generateBatchNumber(date = new Date()) {
  const stamp = format(date, 'yyMMdd');
  if (day !== stamp) {
    day = stamp;
    issued.clear();
  }
  let value = Math.floor(Math.random() * suffixCount);
  while (issued.has(value) && issued.size < suffixCount) {
    value = (value + 1) % suffixCount;
  }
  issued.add(value);
  return 'B' + stamp + '-' + value.toString(36).toUpperCase().padStart(4, '0');
}

import Fuse from 'fuse.js';

// Match whole phrases, never replace a quantity or guess between near ties.
export function productMatcher(records) {
  const names = [...new Set(records.map(p => p.name?.trim()).filter(Boolean))];
  const index = new Fuse(names, { includeScore: true, ignoreLocation: true, threshold: 0.28 });
  return text => {
    const words = /[^\s,;.!?]+/g;
    const tokens = [];
    let token;
    while ((token = words.exec(text))) {
      tokens.push(token);
      if (tokens.length > 32) tokens.shift();
    }
    for (let size = 3; size > 0; size--) {
      for (let i = 0; i + size <= tokens.length; i++) {
        const span = tokens.slice(i, i + size);
        const start = span[0].index;
        const end = span[size - 1].index + span[size - 1][0].length;
        const phrase = text.slice(start, end);
        if (phrase.length < 6 || /[0-9০-৯०-९]/.test(phrase)) continue;
        const [best, other] = index.search(phrase, { limit: 2 });
        if (!best || best.score < 0.001 || (other && other.score - best.score < 0.07)) continue;
        if (
          best.item.split(/\s+/).length !== size ||
          Math.abs(best.item.length - phrase.length) > 3
        )
          continue;
        return { name: best.item, body: text.slice(0, start) + best.item + text.slice(end) };
      }
    }
    return null;
  };
}

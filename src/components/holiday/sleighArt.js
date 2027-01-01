// Original vector artwork. Each sprite uses a local coordinate system, with
// separate pivots for the mitten and hooves so they can move while flying.
const paints = `
<defs>
  <linearGradient id="velvet" x2=".35" y2="1">
    <stop stop-color="#ff6652"/><stop offset=".42" stop-color="#e61c32"/><stop offset="1" stop-color="#910427"/>
  </linearGradient>
  <linearGradient id="gold" x2=".25" y2="1">
    <stop stop-color="#fff6c3"/><stop offset=".32" stop-color="#ffc44e"/><stop offset=".58" stop-color="#bd6418"/><stop offset=".8" stop-color="#ffdb77"/><stop offset="1" stop-color="#ffe6b6"/>
  </linearGradient>
  <linearGradient id="fur" x2=".16" y2="1">
    <stop stop-color="#fff"/><stop offset=".65" stop-color="#fffaf3"/><stop offset="1" stop-color="#ddcde3"/>
  </linearGradient>
  <linearGradient id="coat" x2=".12" y2="1">
    <stop stop-color="#a34722"/><stop offset=".62" stop-color="#df803c"/><stop offset="1" stop-color="#ffbd78"/>
  </linearGradient>
  <linearGradient id="paper" x2="1" y2=".18">
    <stop stop-color="#dce8fa"/><stop offset=".14" stop-color="white"/><stop offset=".68" stop-color="#fffefa"/><stop offset="1" stop-color="#e9edf7"/>
  </linearGradient>
  <radialGradient id="light">
    <stop stop-color="#fff"/><stop offset=".15" stop-color="#fff5bb" stop-opacity=".94"/><stop offset=".52" stop-color="#ffbc48" stop-opacity=".42"/><stop offset="1" stop-color="#ff9e32" stop-opacity="0"/>
  </radialGradient>
</defs>`;

const hat = `
<path fill="url(#velvet)" stroke="#ad1834" stroke-width="1.3" d="M14 52Q16 19 38 11C49 7 69 8 80 5Q102 1 106 36L94 39Q89 27 82 26L93 46Z"/>
<path fill="#8c032a" opacity=".6" d="M78 14Q74 26 61 31L78 26L88 45L92 44L82 25Q88 25 97 35Q87 18 78 14"/>
<path d="M23 37Q32 12 62 13Q35 18 30 35" fill="#ff9580" opacity=".68"/>
<path fill="url(#fur)" stroke="#e3d5df" d="M9 47Q8 41 15 40Q18 35 24 36Q29 30 37 32Q44 28 52 30Q60 26 68 30Q76 28 82 33Q90 32 93 38Q101 38 101 47Q105 63 93 60Q54 39 17 60Q5 64 9 47"/>
<path fill="url(#fur)" stroke="#e1cad8" d="M90 40Q88 34 94 32Q96 26 102 29Q109 26 112 33Q119 36 115 43Q116 50 109 51Q106 57 99 53Q92 55 91 48Q85 45 90 40"/>
<path fill="#fff" d="M14 47Q43 26 78 36Q44 32 14 51"/>
`;

export const stillHat = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 64">${paints}${hat}</svg>`;

const gifts = `
<g transform="rotate(-18 22 28)">
  <path d="M10 17H33V37H10Z" fill="#08786b"/><path d="M8 16H35V21H8Z" fill="#10ba98"/>
  <path d="M20 16V37M21 16C6 11 21 3 21 16C29 1 35 15 21 16" fill="none" stroke="#ffde75" stroke-width="3"/>
</g>
<g transform="rotate(13 42 24)">
  <path fill="#952140" d="M31 16H50V35H31Z"/><path fill="#ff6352" d="M29 12H52V18H29Z"/>
  <path fill="none" stroke="#ffda60" stroke-width="2.7" d="M40 12V35M40 12C30 12 32 -1 40 12C44 1 54 6 40 12"/>
</g>
<path d="M9 36Q29 23 50 28Q65 51 50 64L15 66Q1 55 9 36" fill="#951639"/>
<path d="M9 37Q27 26 49 29" fill="none" stroke="url(#gold)" stroke-width="4"/>
`;

const santa = `
<path d="M47 69Q42 35 71 34Q96 35 94 73" fill="url(#velvet)"/>
<path d="M44 57Q63 67 95 55L94 63Q68 74 44 65" fill="#392038"/>
<rect x="74" y="58" width="11" height="9" rx="1" fill="url(#gold)"/><path d="M77 61H82V64H77Z" fill="#582234"/>
<path d="M53 24Q44 23 49 35Q44 43 54 45Q54 55 65 53Q78 62 87 51Q97 48 92 38Q97 29 87 24" fill="url(#fur)"/>
<ellipse cx="72" cy="29" rx="18" ry="14" fill="#ffbc83"/>
<path d="M52 32Q56 18 56 37Q49 40 52 32" fill="#fff"/>
<path d="M63 28q3 -6 6 0M79 27q3 -6 6 0" stroke="#482035" stroke-width="2" fill="none" stroke-linecap="round"/>
<circle cx="61" cy="32" r="3.5" fill="#f77358"/><circle cx="87" cy="31" r="3" fill="#f77358"/>
<ellipse cx="76" cy="39" rx="5" ry="5.3" fill="#821b38"/>
<path d="M76 33Q70 29 60 38Q67 42 76 36Q84 41 92 36Q83 29 76 33" fill="white"/>
<ellipse cx="75" cy="31" rx="5" ry="3.6" fill="#f57550"/>
<path d="M45 19Q76 -13 88 20Q66 15 55 24Z" fill="url(#velvet)"/>
<path d="M54 22Q66 13 87 20" stroke="url(#fur)" stroke-width="8" fill="none" stroke-linecap="round"/>
<circle cx="46" cy="20" r="6" fill="url(#fur)"/>
<path d="M47 49Q52 43 69 49" fill="none" stroke="#e7223e" stroke-width="11" stroke-linecap="round"/>
<circle cx="66" cy="49" r="6" fill="white"/><circle cx="73" cy="49" r="6" fill="#a20c2f"/>
`;

const sleigh = `
<path d="M43 75L34 91M83 75L92 91M15 84C5 84 8 93 18 93H104Q117 93 117 82Q116 75 111 78" fill="none" stroke="#a74a22" stroke-width="5"/>
<path d="M43 74L34 90M83 74L92 90M15 83C5 83 8 92 18 92H104Q117 92 117 81Q116 74 111 77" fill="none" stroke="#ffe59a" stroke-width="3"/>
<path d="M14 69Q2 70 3 56C6 38 34 38 52 54Q89 83 100 56C109 41 124 56 113 70Q105 83 84 83H39Q21 82 14 69" fill="url(#velvet)" stroke="#ab1835" stroke-width="2"/>
<path d="M15 68C31 54 2 47 4 60C3 37 33 37 53 55Q89 83 101 55Q110 43 116 57M27 79Q97 91 111 71" stroke="url(#gold)" stroke-width="3.6" fill="none" stroke-linecap="round"/>

<path d="M55 69Q80 82 98 68" stroke="#ff935f" fill="none" stroke-width="1.7"/>
`;

const arm = `
<path d="M8 37L25 21" stroke="#ae0a2b" stroke-width="13" stroke-linecap="round"/>
<path d="M7 34L24 18" stroke="#ef2633" stroke-width="9" stroke-linecap="round"/>
<path fill="url(#velvet)" d="M21 17C15 4 24 5 26 10C34 -6 48 9 30 23Z"/>
<path stroke="url(#fur)" stroke-width="7" d="M19 16L30 25" stroke-linecap="round"/>
`;
const antler = `
<path d="M0 0C-3 -19 -20 -4 -23 -23M-15 -13Q-19 -15 -16 -28M-6 -10Q-11 -18 -7 -23" stroke-linecap="round" fill="none" stroke="#763218" stroke-width="5"/>
<path d="M0 -1C-3 -20 -20 -5 -23 -24M-15 -14Q-19 -16 -16 -29M-6 -11Q-11 -19 -7 -24" stroke-linecap="round" fill="none" stroke="#d08749" stroke-width="2"/>
`;

const deer = `
<path d="M20 50Q-1 32 4 49Q6 58 20 58" fill="#ffefd5" stroke="#9c4c27" stroke-width="1.5"/>
<path fill="url(#coat)" stroke="#8c401e" stroke-width="1.5" d="M14 66Q4 48 25 46C47 42 51 56 56 30L73 31C76 69 58 76 28 68Z"/>
<path d="M19 59Q48 69 59 55L68 37L74 37Q73 77 36 70Q21 67 19 59" fill="#ffebc3"/>
<path d="M54 45Q59 51 71 50" fill="none" stroke="#ac1227" stroke-width="6"/>
<circle cx="68" cy="54" r="4" fill="url(#gold)"/>
<circle cx="25" cy="51" r="2" fill="#ffe6b2"/><circle cx="31" cy="54" r="2" fill="#ffe6b2"/><circle cx="38" cy="51" r="1.7" fill="#ffe6b2"/>
`;
const head = `
<g transform="translate(70 29) rotate(16) scale(.8)">${antler}</g>
<g transform="translate(57 29)">${antler}</g>
<path fill="#c16834" d="M57 33Q36 36 36 23Q52 21 57 33"/>
<path fill="#ffb197" d="M54 31Q45 31 40 25Q48 25 54 31"/>
<path fill="url(#coat)" d="M53 36C49 17 71 13 79 27Q94 24 91 34Q83 46 69 45Q55 46 53 36"/>
<path d="M61 42Q68 33 88 29Q97 35 77 44Q69 48 61 42" fill="#fff0ce"/>
<ellipse cx="71" cy="29" rx="3.1" ry="4" fill="#382135"/><circle cx="72" cy="27.5" r="1.15" fill="#fff"/>
<circle cx="64" cy="35" r="3.6" fill="#fa7251"/>
<path d="M77 37q3 3 7 -1" fill="none" stroke="#863626" stroke-width="1.7" stroke-linecap="round"/>
<ellipse cx="90" cy="29" rx="6" ry="5.4" fill="url(#velvet)"/><circle cx="91" cy="27" r="1.6" fill="#fff6ce"/>
`;

const hoof = `
<path d="M2 5C5 -4 15 2 14 7L12 18Q20 30 12 30Q4 25 4 18Z" fill="url(#coat)"/>
<path d="M9 26L16 23Q24 31 14 32Z" fill="#51222a"/>
`;

// End-on silhouettes take over at the two bends, keeping the faces and
// antlers visible while the direction of travel reverses.
const endDeer = `
<path d="M29 57L20 85M44 57L53 85" stroke="#853f26" stroke-linecap="round" stroke-width="7"/>
<ellipse cx="36" cy="52" rx="20" ry="24" fill="url(#coat)"/>
<ellipse cx="36" cy="56" rx="15" ry="16" fill="#ffe6be"/>
<path d="M25 61L29 80M46 61L42 80" stroke="#b35e27" stroke-linecap="round" stroke-width="8"/>
<path d="M18 44Q36 54 54 44" fill="none" stroke="#bb1732" stroke-width="6"/>
<circle cx="36" cy="53" r="5" fill="url(#gold)"/>
`;
const frontHead = `
<g transform="translate(28 30) scale(.9)">${antler}</g>
<g transform="translate(44 30) scale(-.9 .9)">${antler}</g>
<path d="M20 34Q5 31 4 21Q18 17 25 28M52 34Q67 31 68 21Q54 17 47 28" fill="#b35425"/>
<ellipse cx="36" cy="33" rx="20" ry="16" fill="url(#coat)"/>
<ellipse cx="36" cy="41" rx="13" ry="8" fill="#fff0ce"/>
<circle cx="27" cy="32" r="3" fill="#281c2c"/><circle cx="45" cy="32" r="3" fill="#281c2c"/>
<ellipse cx="36" cy="39" rx="6" ry="5" fill="url(#velvet)"/>
`;

const rows = [
  ['Notebook', 2, 80],
  ['Pencil', 3, 10],
  ['Eraser', 1, 10],
];

// Full-size version of the sample stationery bill. Baked into the same
// sheet as the flying paper to keep the type sharp through the reveal.
const sample = `
<path fill="#342360" opacity=".12" d="M5 4H254V274H5Z"/>
<path fill="#fff" stroke="#cddaf1" d="M2 1H250V269H2Z"/>
<path fill="#1664d8" d="M2 1H250V6H2Z"/>
<g font-family="Arial,sans-serif" font-size="13" fill="#162843">
  <text x="14" y="31" font-size="20" fill="#1258bd" font-weight="bold">INVOICE</text>
  <rect x="175" y="14" width="63" height="21" rx="5" fill="#e4efff"/>
  <text x="206" y="29" text-anchor="middle" fill="#1853ac" font-size="12" font-weight="bold">SAMPLE</text>
  <text x="14" y="51" font-size="15" font-weight="bold">City Stationery</text>
  <text x="238" y="51" text-anchor="end">#INV-1024</text>
  <g fill="#526583" font-size="12">
    <text x="14" y="69">Walk-in customer</text>
    <text x="238" y="69" text-anchor="end">17 Dec 2026</text>
  </g>
  <path d="M12 79H240V102H12Z" fill="#e6efff"/>
  <g fill="#1853ac" font-weight="bold" font-size="12">
    <text x="17" y="95">Item</text><text x="116" y="95" text-anchor="end">Qty</text>
    <text x="166" y="95" text-anchor="end">Rate</text><text x="234" y="95" text-anchor="end">Amount</text>
  </g>
  ${rows
    .map(
      ([name, qty, rate], i) => `<g transform="translate(0 ${119 + i * 23})">
    <text x="17" y="0">${name}</text><text x="116" y="0" text-anchor="end">${qty}</text>
    <text x="166" y="0" text-anchor="end">₹${rate}</text><text x="234" y="0" text-anchor="end">₹${
        qty * rate
      }.00</text>
    <path d="M12 7H240" stroke="#d3e1f6"/>
  </g>`,
    )
    .join('')}
  <text x="16" y="190">Tax</text><text x="234" y="190" text-anchor="end">₹0.00</text>
  <path fill="#e8f1ff" d="M12 198H240V227H12Z"/>
  <g font-weight="bold" font-size="16">
    <text x="16" y="218">Total</text>
    <text x="234" y="218" text-anchor="end" fill="#1258bd">₹200.00</text>
  </g>
  <text x="16" y="246" fill="#087851" font-weight="bold">Paid in cash</text>
  <text x="16" y="261" fill="#526583" font-size="11">Balance due  ₹0.00</text>
  <path d="M172 249Q203 217 183 248Q177 261 205 234Q192 253 211 244Q213 252 234 241" stroke="#1657b3" fill="none" stroke-width="1.7"/>
  <path d="M169 253H235" stroke="#aac2e1"/>
</g>`;

function bill(thermal) {
  const bar = thermal ? '#392e36' : '#1c5baf';
  const teeth = 'l4 -3 4 3'.repeat(10);
  return `
  <path fill="#472955" opacity=".14" d="M7 7H87V108H7Z"/>
  <path fill="url(#paper)" stroke="#c2cde0" stroke-width=".9" d="M4 6${
    thermal ? teeth : 'H69L84 20'
  }V105${thermal ? 'l-4 -3 -4 3'.repeat(10) : 'H4'}Z"/>
  ${
    thermal
      ? ''
      : '<path d="M4 5H69V9H4Z" fill="#1865c5"/><path d="M69 6L84 20H69Z" fill="#b6d9ff"/>'
  }
  <g font-family="Arial,sans-serif" font-weight="bold" font-size="6.3" fill="${bar}">
    <text x="10" y="21" font-size="11">${thermal ? 'RECEIPT' : 'INVOICE'}</text>
    <text x="10" y="30">City Stationery</text><text x="78" y="30" text-anchor="end">#1024</text>
    <path fill="${bar}" opacity=".13" d="M9 34H79V44H9Z"/>
    <text x="11" y="41">ITEM</text><text x="44" y="41">QTY</text><text x="62" y="41">AMT</text>
    ${rows
      .map(
        ([name, qty, rate], i) => `<g transform="translate(0 ${
          52 + i * 9
        })" fill="#334260">
      <text x="11" y="0">${name}</text><text x="48" y="0">${qty}</text><text x="77" y="0" text-anchor="end">${
          rate * qty
        }</text>
    </g>`,
      )
      .join('')}
    <path d="M10 74H78" stroke="${bar}" stroke-dasharray="3 1"/>
    <text x="10" y="84" font-size="8">TOTAL</text><text x="78" y="84" text-anchor="end" font-size="8">₹200.00</text>
    ${
      thermal
        ? Array.from(
            { length: 32 },
            (_, i) =>
              `<rect x="${12 + i * 2}" y="89" width="${
                [0.55, 1.6, 1.1, 1.55, 0.7][i % 5]
              }" height="9"/>`,
          ).join('')
        : '<text x="10" y="96" fill="#087858">PAID</text><path d="M48 96Q71 76 55 97Q53 102 69 89L65 96L78 91" fill="none" stroke="#175498"/>'
    }
  </g>`;
}

const star = `<circle cx="24" cy="24" r="24" fill="url(#light)"/>
<path d="M24 1Q26 22 44 24Q26 26 24 47Q22 26 4 24Q22 22 24 1" fill="#fffef2"/>`;

const sprites = {
  hat: [120, 64, hat],
  sleigh: [120, 98, sleigh],
  santa: [100, 74, santa],
  gifts: [60, 70, gifts],
  arm: [42, 45, arm],
  deer: [98, 73, deer],
  head: [98, 46, head],
  frontHead: [72, 50, frontHead],
  hoof: [22, 33, hoof],

  endDeer: [72, 91, endDeer],
  invoice: [90, 110, bill(false)],
  receipt: [90, 110, bill(true)],
  star: [48, 48, star],
  glow: [48, 48, '<circle cx="24" cy="24" r="24" fill="url(#light)"/>'],
};

// One decode, with gutters so rotated sprites never pick up a neighbour.
export const regions = { sample: [0, 1440, 768, 828] };
const atlas = Object.entries(sprites)
  .map(([key, [w, h, art]], i) => {
    const x = (i % 4) * 128 + 4,
      y = Math.floor(i / 4) * 120 + 4;
    regions[key] = [x * 3, y * 3, w * 3, h * 3];
    return `<g transform="translate(${x} ${y})">${art}</g>`;
  })
  .join('');
export const atlasUri =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="2268" viewBox="0 0 512 756">${paints}${atlas}<g transform="translate(0 480)">${sample}</g></svg>`,
  );

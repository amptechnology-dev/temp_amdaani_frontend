import React from 'react';
import { View, Platform } from 'react-native';
import Svg, { Path, Rect, Text as Label } from 'react-native-svg';

const blue = '#1558bc',
  ink = '#172a46',
  gray = '#53647e';
const products = [
  ['Notebook', 2, 80],
  ['Pencil', 3, 10],
  ['Eraser', 1, 10],
];
const total = products.reduce((sum, [, qty, rate]) => sum + qty * rate, 0);
const teeth = Array.from({ length: 16 }, () => 'l4 4 4 -4').join(' ');
const receipt =
  'M228 4 ' +
  teeth +
  ' V198 ' +
  Array.from({ length: 16 }, () => 'l-4 -4 -4 4').join(' ') +
  ' Z';
const bars = '121123112311211312211231121113211321121131112123112113';
let x = 246;
const barcode = Array.from(bars, (digit, i) => {
  const width = Number(digit) * 1.12;
  const d = i % 2 ? '' : 'M' + x + ' 157h' + width + 'v18h-' + width + 'Z';
  x += width;
  return d;
}).join('');
const mono = Platform.OS === 'ios' ? 'Courier' : 'monospace';

export default React.memo(function BillExamples({paper, band = 0, bands = 1}) {
  const thermal = paper === 'thermal';
  const [x0, y0, w, h] = !paper ? [0, 0, 360, 204] : thermal ? [228, 4, 128, 194] : [4, 6, 209, 188];
  // Avoid mounting off-strip SVG text and paths for each paper segment.
  const visible = (top, bottom) =>
    top <= y0 + (band + 1) * h / bands && bottom >= y0 + band * h / bands;
  const box = [x0, y0 + band * h / bands, w, h / bands].join(' ');
  return (
    <View
      accessible
      accessibilityLabel="Sample invoice and thermal receipt for stationery, total 200 rupees"
      style={{ width: '100%', aspectRatio: w * bands / h }}
    >
      <Svg width="100%" height="100%" viewBox={box}>
        {!paper && [5, 3, 1].map(offset => (
          <React.Fragment key={offset}>
            <Rect
              x={4 + offset / 2}
              y={6 + offset}
              width={209}
              height={188}
              fill="#354e76"
              opacity={0.075}
            />
            <Path
              d={receipt}
              translateY={offset}
              fill="#354e76"
              opacity={0.075}
            />
          </React.Fragment>
        ))}
        {!thermal && <>
        <Rect x={4} y={6} width={209} height={188} fill="white" />
        {visible(6, 54) && <>
        <Rect x={4} y={6} width={209} height={4} fill={blue} />
        <Label x={15} y={31} fill={blue} fontSize={16} fontWeight="bold">
          INVOICE
        </Label>
        <Label x={202} y={30} textAnchor="end" fontSize={10} fill={gray}>
          #INV-1024
        </Label>
        <Label x={15} y={49} fontSize={11} fill={ink} fontWeight="bold">
          City Stationery
        </Label>
        <Label x={202} y={49} fontSize={9} textAnchor="end" fill={gray}>
          17 Dec 2026
        </Label>
        </>}
        {visible(59, 82) && <>
        <Rect x={14} y={60} width={189} height={21} fill="#e6effe" />
        {['Item', 'Qty', 'Rate', 'Amount'].map((v, i) => (
          <Label
            key={v}
            x={[19, 110, 148, 198][i]}
            y={74}
            textAnchor={i ? 'end' : 'start'}
            fill={blue}
            fontWeight="bold"
            fontSize={10}
          >
            {v}
          </Label>
        ))}
        </>}
        {products.map(([name, qty, rate], i) => visible(82 + i * 20, 102 + i * 20) && (
          <React.Fragment key={name}>
            {[name, qty, rate, qty * rate].map((v, j) => (
              <Label
                key={j}
                x={[19, 110, 148, 198][j]}
                y={97 + i * 20}
                textAnchor={j ? 'end' : 'start'}
                fill={ink}
                fontSize={11}
              >
                {String(v)}
              </Label>
            ))}
          </React.Fragment>
        ))}
        {visible(145, 193) && <>
        <Path d="M15 147H202" stroke="#b9ccea" />
        <Label x={17} y={165} fontWeight="bold" fill={ink} fontSize={12}>
          Total
        </Label>
        <Label
          x={201}
          y={165}
          textAnchor="end"
          fontWeight="bold"
          fill={blue}
          fontSize={14}
        >
          {'₹' + total + '.00'}
        </Label>
        <Label x={17} y={183} fontSize={9} fill={gray}>
          Paid in cash
        </Label>
        <Path
          d="M151 181q21 -24 6 -4t15 -5q-10 16 1 5t8 0l17 -2"
          stroke={blue}
          fill="none"
        />
        </>}
        </>}
        {(!paper || thermal) && <>
        <Path d={receipt} fill="#fffef9" />
        {visible(6, 46) && <>
        <Label
          x={292}
          y={26}
          textAnchor="middle"
          fontSize={12}
          fontWeight="bold"
          fill="#252525"
        >
          CITY STATIONERY
        </Label>
        <Label
          x={292}
          y={41}
          textAnchor="middle"
          fontFamily={mono}
          fontSize={10}
        >
          RECEIPT #1024
        </Label>
        </>}
        <Path
          d="M237 50H347 M237 112H347 M237 147H347"
          stroke="#414141"
          strokeDasharray="3 2"
        />
        {products.map(([name, qty, rate], i) => visible(53 + i * 18, 71 + i * 18) && (
          <React.Fragment key={name}>
            <Label x={237} y={67 + i * 18} fontFamily={mono} fontSize={10}>
              {qty + 'x ' + name}
            </Label>
            <Label
              x={347}
              y={67 + i * 18}
              textAnchor="end"
              fontSize={10}
              fontFamily={mono}
            >
              {(qty * rate).toFixed(2)}
            </Label>
          </React.Fragment>
        ))}
        {visible(115, 139) && <>
        <Label
          x={237}
          y={134}
          fontWeight="bold"
          fontFamily={mono}
          fontSize={12}
        >
          TOTAL
        </Label>
        <Label x={347} y={134} textAnchor="end" fontWeight="bold" fontSize={12}>
          {'₹' + total + '.00'}
        </Label>
        </>}
        {visible(156, 194) && <>
        <Path d={barcode} fill="#202020" />
        <Label
          x={292}
          y={188}
          textAnchor="middle"
          fontFamily={mono}
          fontSize={9}
        >
          THANK YOU!
        </Label>
      </>}
        </>}
      </Svg>
    </View>
  );
});

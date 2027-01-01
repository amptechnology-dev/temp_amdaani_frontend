import { generateBatchNumber } from '../src/utils/batchNumber';

test('uses the web batch length and local date, even for repeated random values', () => {
  const random = jest.spyOn(Math, 'random').mockReturnValue(0);
  try {
    const date = new Date(2026, 11, 23);
    expect(generateBatchNumber(date)).toBe('B261223-0000');
    expect(generateBatchNumber(date)).toBe('B261223-0001');
    random.mockReturnValue(0.99999999);
    expect(generateBatchNumber(new Date(2027, 0, 3))).toBe('B270103-ZZZZ');
  } finally {
    random.mockRestore();
  }
});

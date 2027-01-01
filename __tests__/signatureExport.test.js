import { signatureExportScript } from '../src/utils/signatureExport';

describe('signature export', () => {
  it.each([[400, 800], [1200, 200], [400, 400]])(
    'fits the entire %s x %s canvas inside the saved image',
    (width, height) => {
      const context = { fillRect: jest.fn(), drawImage: jest.fn() };
      const output = { getContext: () => context, toDataURL: () => 'data:image/png;base64,test' };
      const window = { ReactNativeWebView: { postMessage: jest.fn() } };
      const canvas = { width, height };
      new Function('window', 'document', 'signaturePad', 'canvas', signatureExportScript)(
        window, { createElement: () => output }, { isEmpty: () => false }, canvas,
      );
      window.readSignature();
      const [source, x, y, fittedWidth, fittedHeight] = context.drawImage.mock.calls[0];
      expect(source).toBe(canvas);
      expect(output.width).toBe(600);
      expect(output.height).toBe(200);
      expect(x).toBeGreaterThanOrEqual(8);
      expect(y).toBeGreaterThanOrEqual(8);
      expect(x + fittedWidth).toBeLessThanOrEqual(592);
      expect(y + fittedHeight).toBeLessThanOrEqual(192);
      expect(fittedWidth / fittedHeight).toBeCloseTo(width / height);
      expect(window.ReactNativeWebView.postMessage).toHaveBeenCalledWith('data:image/png;base64,test');
    },
  );
});

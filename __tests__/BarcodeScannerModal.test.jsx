import React from 'react';
import { act, create } from 'react-test-renderer';
import BarcodeScannerModal from '../src/components/BarcodeScannerModal';
import { useCameraPermission } from 'react-native-vision-camera';
import { useBarcodeScannerOutput } from 'react-native-vision-camera-barcode-scanner';
import { AppState } from 'react-native';

jest.mock('react-native-paper', () => ({ Button: 'Button', IconButton: 'IconButton', Text: 'Text' }));
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/IconButton/IconButton', () => 'IconButton');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('react-native-vision-camera', () => ({ Camera: 'Camera', useCameraPermission: jest.fn() }));
jest.mock('react-native-vision-camera-barcode-scanner', () => ({ useBarcodeScannerOutput: jest.fn(() => ({})) }));

beforeEach(() => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  useCameraPermission.mockReturnValue({ hasPermission: true, canRequestPermission: false, requestPermission: jest.fn() });
});

test('emits one nonempty barcode per opening and stops the camera when closed', () => {
  const onScanned = jest.fn();
  const onClose = jest.fn();
  let view;
  act(() => { view = create(<BarcodeScannerModal visible onScanned={onScanned} onClose={onClose} />); });
  const scan = useBarcodeScannerOutput.mock.calls.at(-1)[0].onBarcodeScanned;
  act(() => {
    scan([{ rawValue: '888' }, { rawValue: '123' }]);
    scan([{ rawValue: '999' }]);
    expect(onScanned).not.toHaveBeenCalled();
    scan([{ rawValue: ' 00123 ' }]);
    scan([{ rawValue: '00123' }]);
  });
  expect(onScanned).toHaveBeenCalledTimes(1);
  expect(onScanned).toHaveBeenCalledWith('00123');
  expect(onClose).toHaveBeenCalledTimes(1);
  act(() => view.update(<BarcodeScannerModal visible={false} onScanned={onScanned} onClose={onClose} />));
  expect(view.root.findAllByType('Camera')).toHaveLength(0);
  act(() => view.update(<BarcodeScannerModal visible onScanned={onScanned} onClose={onClose} />));
  const rescan = useBarcodeScannerOutput.mock.calls.at(-1)[0].onBarcodeScanned;
  act(() => { rescan([{rawValue:'00123'}]); rescan([{rawValue:'00123'}]); });
  expect(onScanned).toHaveBeenCalledTimes(2);
  act(() => view.unmount());
});

test('does not mount a camera or request blocked permission', () => {
  const requestPermission = jest.fn();
  useCameraPermission.mockReturnValue({ hasPermission: false, canRequestPermission: false, requestPermission });
  let view;
  act(() => { view = create(<BarcodeScannerModal visible onScanned={jest.fn()} onClose={jest.fn()} />); });
  expect(requestPermission).not.toHaveBeenCalled();
  expect(view.root.findAllByType('Camera')).toHaveLength(0);
  act(() => view.unmount());
});

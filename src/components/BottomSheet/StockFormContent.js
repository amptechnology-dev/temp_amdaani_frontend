import { Platform, UIManager, View, requireNativeComponent } from 'react-native';

const name = 'StockFormContent';

function resolveStockFormContent() {
  if (Platform.OS !== 'android' || !UIManager?.getViewManagerConfig?.(name)) {
    return View;
  }

  try {
    return requireNativeComponent(name);
  } catch (error) {
    // Fast Refresh can retain a registration from an earlier module version.
    // React Native's registry returns the view name as the host component.
    if (error.message === 'Tried to register two views with the same name ' + name) {
      return name;
    }
    throw error;
  }
}

export default resolveStockFormContent();

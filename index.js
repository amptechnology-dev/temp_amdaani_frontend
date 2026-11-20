/**
 * @format
 */

import { AppRegistry } from 'react-native';
import { name as appName } from './app.json';

// Register before loading the screen tree so startup failures retain their cause.
AppRegistry.registerComponent(appName, () => require('./App').default);

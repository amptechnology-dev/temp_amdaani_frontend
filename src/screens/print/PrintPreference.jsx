import { TourTarget } from '../../components/TourTarget';
import React, {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
} from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  NativeEventEmitter,
  NativeModules,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Platform,
  Linking,
} from 'react-native';
import {
  Text,
  Button,
  useTheme,
  Card,
  IconButton,
  Icon,
} from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Printer, ensureBtPermissions } from '../../native/Printer';
import { ensureLocationEnabled } from '../../utils/permissions';
import {
  useNavigation,
  useRoute,
  useFocusEffect,
} from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import Navbar from '../../components/Navbar';
import { SafeAreaView } from 'react-native-safe-area-context';
import CustomAlert from '../../components/CustomAlert';
import { useAuth } from '../../context/AuthContext';

const eventEmitter = new NativeEventEmitter(NativeModules.PrinterModule);

export default function PrintPreference() {
  const { authState } = useAuth();
  const [devices, setDevices] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [mode, setMode] = useState(null);

  const [savedPrinter, setSavedPrinter] = useState(null);
  const [connectedPrinter, setConnectedPrinter] = useState(null);
  const [connectingAddr, setConnectingAddr] = useState(null);
  const [bluetoothOn, setBluetoothOn] = useState(true);
  const [userRefreshing, setUserRefreshing] = useState(false);

  const nav = useNavigation();
  const route = useRoute();
  const theme = useTheme();

  const isMounted = useRef(true);
  const scanTimeoutRef = useRef(null);
  const connectedAddrRef = useRef(null);
  const devicesRef = useRef([]);

  const foundListenerRef = useRef(null);
  const finishListenerRef = useRef(null);
  const btStateListenerRef = useRef(null);

  const isThermalLikeMode = mode === 'thermal';

  useFocusEffect(
    useCallback(() => {
      if (isThermalLikeMode && !scanning) {
        performThermalScan();
      }
    }, [mode]),
  );

  useFocusEffect(
    useCallback(() => {
      const checkConnection = async () => {
        try {
          const isConn = await Printer.isConnected();
          if (!isConn) {
            const ok = await Printer.ensureConnected();
            if (!ok) {
              Toast.show({
                type: 'error',
                text1: 'Printer disconnected',
                text2: 'Please reconnect your printer',
              });
            } else {
              const saved = await AsyncStorage.getItem('selectedPrinter');
              if (saved) {
                const parsed = JSON.parse(saved);
                setConnectedPrinter(parsed);
                Toast.show({ type: 'success', text1: 'Printer reconnected' });
              }
            }
          }
        } catch (e) {
          console.warn('Connection check failed', e);
        }
      };
      checkConnection();
    }, []),
  );

  useEffect(() => {
    devicesRef.current = devices;
  }, [devices]);

  useEffect(() => {
    isMounted.current = true;

    foundListenerRef.current = eventEmitter.addListener('PrinterFound', dev => {
      if (!isMounted.current) return;
      setDevices(prev => {
        if (prev.find(d => d.address === dev.address)) return prev;
        return [...prev, dev];
      });
    });

    finishListenerRef.current = eventEmitter.addListener('ScanFinished', () => {
      if (!isMounted.current) return;
      setScanning(false);
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = null;
      }
      try {
        const api = Platform.Version;
        if (
          Platform.OS === 'android' &&
          api < 33 &&
          devicesRef.current?.length === 0
        ) {
          showAlert({
            title: 'Enable Location',
            message:
              'Turn on device Location to discover nearby Bluetooth printers.',
            type: 'warning',
            actions: [
              { label: 'Cancel', onPress: hideAlert },
              {
                label: 'Open Settings',
                mode: 'contained',
                onPress: async () => {
                  hideAlert();
                  try {
                    await Linking.openSettings();
                  } finally {
                    setTimeout(async () => {
                      const ok2 = await ensureLocationEnabled();
                      if (ok2) performThermalScan();
                    }, 800);
                  }
                },
              },
            ],
          });
        }
      } catch (e) {}
    });

    btStateListenerRef.current = eventEmitter.addListener(
      'BluetoothStateChanged',
      st => {
        if (!isMounted.current) return;
        const on = st?.state === 'ON';
        setBluetoothOn(on);
        if (!on && scanning) {
          setScanning(false);
          if (scanTimeoutRef.current) {
            clearTimeout(scanTimeoutRef.current);
            scanTimeoutRef.current = null;
          }
          Toast.show({
            type: 'error',
            text1: 'Bluetooth turned off — scan stopped',
          });
        }
      },
    );

    (async () => {
      try {
        const available = await Printer.isBluetoothAvailable();
        setBluetoothOn(!!available);
      } catch (e) {
        setBluetoothOn(false);
      }
    })();

    return () => {
      isMounted.current = false;
      foundListenerRef.current?.remove();
      finishListenerRef.current?.remove();
      btStateListenerRef.current?.remove();
      try {
        Printer.cancelScan && Printer.cancelScan();
      } catch {}
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const savedMode = await AsyncStorage.getItem('printMode');
        setMode(savedMode || authState?.user?.store?.settings?.printMode || 'a4');

        const saved = await AsyncStorage.getItem('selectedPrinter');
        if (saved) {
          const parsed = JSON.parse(saved);
          setSavedPrinter(parsed);
          const isConn = await Printer.isConnected();
          if (isConn) {
            setConnectedPrinter(parsed);
            connectedAddrRef.current = parsed.address;
          }
        }
      } catch (e) {}
    })();
  }, []);

  const [customAlert, setCustomAlert] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'info',
    actions: [],
  });

  const showAlert = useCallback(cfg => {
    setCustomAlert({
      visible: true,
      title: cfg.title || '',
      message: cfg.message || '',
      type: cfg.type || 'info',
      actions:
        Array.isArray(cfg.actions) && cfg.actions.length
          ? cfg.actions
          : [
              {
                label: 'OK',
                onPress: () => setCustomAlert(s => ({ ...s, visible: false })),
              },
            ],
    });
  }, []);

  const hideAlert = useCallback(() => {
    setCustomAlert(s => ({ ...s, visible: false }));
  }, []);

  const stopScan = useCallback(() => {
    try {
      Printer.cancelScan && Printer.cancelScan();
    } catch {}
    setScanning(false);
    if (scanTimeoutRef.current) {
      clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = null;
    }
  }, []);

  const performThermalScan = useCallback(async () => {
    if (scanning) return;
    const ok = await ensureBtPermissions();
    if (!ok) {
      Toast.show({ type: 'error', text1: 'Bluetooth permission not granted' });
      return;
    }

    if (Platform.OS === 'android' && Platform.Version < 33) {
      const locOk = await ensureLocationEnabled();
      if (!locOk) {
        showAlert({
          title: 'Enable Location',
          message:
            'Turn on device Location to discover nearby Bluetooth printers.',
          type: 'warning',
          actions: [
            { label: 'Cancel', onPress: hideAlert },
            {
              label: 'Open Settings',
              mode: 'contained',
              onPress: async () => {
                hideAlert();
                try {
                  await Linking.openSettings();
                } finally {
                  setTimeout(async () => {
                    const ok2 = await ensureLocationEnabled();
                    if (ok2) performThermalScan();
                  }, 800);
                }
              },
            },
          ],
        });
        return;
      }
    }

    try {
      const available = await Printer.isBluetoothAvailable();
      if (!available) {
        setBluetoothOn(false);
        showAlert({
          title: 'Bluetooth is off',
          message: 'Please enable Bluetooth to scan for printers.',
          type: 'warning',
          actions: [
            {
              label: 'Enable',
              mode: 'contained',
              onPress: async () => {
                hideAlert();
                try {
                  if (Printer.requestEnable) {
                    await Printer.requestEnable();
                  } else if (Platform.OS === 'android') {
                    Linking.openSettings();
                  }
                } catch {
                  Toast.show({
                    type: 'error',
                    text1: 'Cannot enable Bluetooth from app',
                  });
                }
              },
            },
            { label: 'Cancel', onPress: hideAlert },
          ],
        });
        return;
      }
    } catch (e) {
      setBluetoothOn(false);
      Toast.show({ type: 'error', text1: 'Bluetooth not available' });
      return;
    }

    setDevices([]);
    setScanning(true);

    try {
      try {
        Printer.cancelScan && Printer.cancelScan();
      } catch {}

      const okStart = await Printer.scan();
      if (!okStart) {
        throw new Error('Native scan failed');
      }

      scanTimeoutRef.current = setTimeout(() => {
        if (!isMounted.current) return;
        setScanning(false);
        scanTimeoutRef.current = null;
        try {
          Printer.cancelScan && Printer.cancelScan();
        } catch {}
        try {
          const api = Platform.Version;
          if (
            Platform.OS === 'android' &&
            api < 33 &&
            devicesRef.current?.length === 0
          ) {
            showAlert({
              title: 'No devices found',
              message:
                'No nearby Bluetooth printers were discovered. Make sure device Location is turned on and the app has Location permission.',
              type: 'warning',
              actions: [
                { label: 'Cancel', onPress: hideAlert },
                {
                  label: 'Open Settings',
                  mode: 'contained',
                  onPress: async () => {
                    hideAlert();
                    try {
                      const ok = await ensureLocationEnabled();
                      if (!ok) Linking.openSettings();
                    } catch {
                      Linking.openSettings();
                    }
                  },
                },
              ],
            });
          }
        } catch (e) {}
      }, 12_000);
    } catch (e) {
      setScanning(false);
      Toast.show({ type: 'error', text1: 'Failed to start scan' });
    }
  }, [scanning]);

  const tryConnectWithRetries = useCallback(async (dev, maxRetries = 3) => {
    let attempts = 0;
    setConnectingAddr(dev.address);
    try {
      Printer.cancelScan && Printer.cancelScan();
    } catch {}

    while (attempts < maxRetries) {
      attempts++;
      try {
        const connectPromise = Printer.connect(dev.address);
        const result = await promiseWithTimeout(connectPromise, 12_000);
        if (result === true) {
          setConnectedPrinter(dev);
          connectedAddrRef.current = dev.address;
          await AsyncStorage.setItem('selectedPrinter', JSON.stringify(dev));
          Toast.show({ type: 'success', text1: 'Printer connected' });
          setConnectingAddr(null);
          return true;
        } else {
          throw new Error('Connect failed');
        }
      } catch (e) {
        if (attempts >= maxRetries) {
          Toast.show({ type: 'error', text1: 'Failed to connect to printer' });
          setConnectingAddr(null);
          return false;
        } else {
          await sleep(700 * attempts);
        }
      }
    }
    setConnectingAddr(null);
    return false;
  }, []);

  const connect = useCallback(async dev => {
    try {
      await tryConnectWithRetries(dev, 3);
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Connection error' });
      setConnectingAddr(null);
    }
  }, []);

  const listData = useMemo(() => {
    if (!connectedPrinter) return devices;
    const rest = devices.filter(d => d.address !== connectedPrinter.address);
    return [connectedPrinter, ...rest];
  }, [devices, connectedPrinter]);

  const handleSave = async () => {
    if (!mode) {
      Toast.show({ type: 'error', text1: 'Please select a print mode' });
      return;
    }

    try {
      await AsyncStorage.setItem('printMode', mode);

      if (mode === 'a4' || mode === 'a5') {
        await AsyncStorage.removeItem('selectedPrinter');
        await route.params?.onPrinterSelected?.({ mode }); // ← now awaited
      } else {
        const payload = connectedPrinter
          ? { mode, selectedPrinter: connectedPrinter }
          : { mode };

        if (connectedPrinter) {
          await AsyncStorage.setItem(
            'selectedPrinter',
            JSON.stringify(connectedPrinter),
          );
        }
        await route.params?.onPrinterSelected?.(payload); // ← now awaited
      }
    } catch (e) {
      console.error('Save print preference error:', e);
      Toast.show({ type: 'error', text1: 'Failed to save print preference' });
      return; // don't pop if saving failed — user stays and can retry
    }

    nav.pop();
  };
  const onUserRefresh = useCallback(async () => {
    setUserRefreshing(true);
    await performThermalScan();
    setUserRefreshing(false);
  }, [performThermalScan]);

  const MODES = [
    { label: 'A4', value: 'a4', icon: 'file-document-outline' },
    { label: 'A5', value: 'a5', icon: 'file-minus-outline' },
    { label: 'Thermal', value: 'thermal', icon: 'receipt-outline' },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Navbar title={'Print Preference'} showBackButton />

      {/* ── Segmented mode selector ── */}
      <View style={{ paddingHorizontal: 16, marginBottom: 16 }}>
        <Text
          variant="labelMedium"
          style={{ color: theme.colors.onSurfaceVariant, marginBottom: 8 }}
        >
          Print Format
        </Text>

        <TourTarget hint="Choose the page format to match your printer."
          style={{
            flexDirection: 'row',
            backgroundColor: theme.colors.surfaceVariant,
            borderRadius: 12,
            padding: 4,
            gap: 4,
          }}
        >
          {MODES.map(item => {
            const isActive = mode === item.value;
            return (
              <TouchableOpacity
                key={item.value}
                onPress={() => setMode(item.value)}
                accessibilityLabel={`Select ${item.label}`}
                accessibilityRole="button"
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 10,
                  borderRadius: 9,
                  gap: 4,
                  backgroundColor: isActive
                    ? theme.colors.primaryContainer
                    : 'transparent',
                }}
              >
                <Icon
                  source={item.icon}
                  size={20}
                  color={
                    isActive
                      ? theme.colors.primary
                      : theme.colors.onSurfaceVariant
                  }
                />
                <Text
                  variant="labelSmall"
                  style={{
                    color: isActive
                      ? theme.colors.primary
                      : theme.colors.onSurfaceVariant,
                    fontWeight: isActive ? '700' : '400',
                  }}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </TourTarget>
      </View>

      {/* ── Thermal printer list ── */}
      {isThermalLikeMode && (
        <View style={{ flex: 1, paddingHorizontal: 16 }}>
          <TourTarget hint="Review options for the selected print format."
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <Text variant="titleMedium" style={{ flex: 1 }}>
              Available Thermal Printers
            </Text>

            {scanning ? (
              <ActivityIndicator size="small" />
            ) : (
              <IconButton
                icon="refresh"
                size={22}
                onPress={() => performThermalScan()}
                accessibilityLabel="Rescan printers"
                disabled={scanning}
              />
            )}
          </TourTarget>

          <FlatList
            data={listData}
            extraData={connectingAddr}
            keyExtractor={item => item.address}
            renderItem={({ item }) => {
              const isConnected = connectedPrinter?.address === item.address;
              return (
                <TouchableOpacity
                  onPress={() => {
                    if (isConnected) {
                      showAlert({
                        title: 'Disconnect',
                        message: `Disconnect from ${item.name || 'printer'}?`,
                        type: 'warning',
                        actions: [
                          { label: 'Cancel', onPress: hideAlert },
                          {
                            label: 'Disconnect',
                            mode: 'contained',
                            color: '#ef4444',
                            onPress: async () => {
                              hideAlert();
                              try {
                                await Printer.disconnect();
                                setConnectedPrinter(null);
                                connectedAddrRef.current = null;
                                await AsyncStorage.removeItem(
                                  'selectedPrinter',
                                );
                                Toast.show({
                                  type: 'info',
                                  text1: 'Printer disconnected',
                                });
                              } catch {
                                Toast.show({
                                  type: 'error',
                                  text1: 'Failed to disconnect',
                                });
                              }
                            },
                          },
                        ],
                      });
                      return;
                    }
                    connect(item);
                  }}
                  accessibilityRole="button"
                  key={item.address}
                >
                  <Card
                    style={{
                      marginBottom: 10,
                      borderRadius: 12,
                      borderWidth: isConnected ? 1.5 : 0,
                      borderColor: isConnected
                        ? theme.colors.primary
                        : 'transparent',
                    }}
                  >
                    <Card.Content
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          variant="bodyLarge"
                          style={{
                            fontWeight: isConnected ? '700' : '500',
                            color: theme.colors.onSurface,
                          }}
                        >
                          {item.name || 'Unknown'}
                        </Text>
                        <Text
                          variant="bodySmall"
                          style={{ color: theme.colors.outlineVariant }}
                        >
                          {item.address}
                        </Text>
                      </View>
                      {connectingAddr === item.address ? (
                        <ActivityIndicator size="small" />
                      ) : isConnected ? (
                        <Text
                          style={{
                            color: theme.colors.primary,
                            fontWeight: '700',
                          }}
                        >
                          ✓ Connected
                        </Text>
                      ) : (
                        <Text
                          style={{
                            fontSize: 12,
                            color: theme.colors.secondary,
                          }}
                        >
                          Tap to connect
                        </Text>
                      )}
                    </Card.Content>
                  </Card>
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <Text
                style={{ color: 'gray', textAlign: 'center', marginTop: 20 }}
              >
                {scanning ? 'Searching nearby devices…' : 'No devices found'}
              </Text>
            }
            refreshControl={
              <RefreshControl
                refreshing={userRefreshing}
                onRefresh={onUserRefresh}
              />
            }
          />
        </View>
      )}

      {/* ── Footer save button ── */}
      <TourTarget hint="Save these preferences for future prints." style={{ padding: 16 }}>
        <Button
          mode="contained"
          onPress={handleSave}
          disabled={!mode}
          style={{ borderRadius: 12 }}
          labelStyle={!mode ? { color: theme.colors.onBackground } : undefined}
        >
          Save
        </Button>
      </TourTarget>

      <CustomAlert
        visible={customAlert.visible}
        onDismiss={hideAlert}
        title={customAlert.title}
        message={customAlert.message}
        type={customAlert.type}
        actions={customAlert.actions}
      />
    </SafeAreaView>
  );
}

function sleep(ms) {
  return new Promise(res => setTimeout(res, ms));
}

function promiseWithTimeout(promise, ms) {
  let timer = null;
  return Promise.race([
    promise,
    new Promise((_, rej) => {
      timer = setTimeout(() => rej(new Error('timeout')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

import {managesBatches, settingPatch} from '../../utils/batchStockPolicy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {voicePrintKey} from '../../utils/voiceAutoPrint';
const TourTarget = ({ as: As = View, hint, children, ...props }) => (
  <As {...props}>{children}</As>
);
// src/screens/menu/settings.jsx
import React, { useState, useRef, useEffect } from 'react';
import {
  InteractionManager,
  View,
  FlatList,
  StyleSheet,
  Pressable,
  Dimensions,
  TouchableOpacity,
} from 'react-native';
import {
  List,
  Divider,
  Text,
  useTheme,
  Button,
  Portal,
  TouchableRipple,
  Icon,
  Switch,
  Modal,
  TextInput,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import PremiumBadge from '../../components/PremiumBadge';
import { usePlanAccess } from '../../components/PlanAccess';
import Navbar from '../../components/Navbar';
import { useThemeContext } from '../../context/ThemeContext';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useAppLock } from '../../context/AppLockContext';
import DeviceInfo from 'react-native-device-info';
import { useNavigation } from '@react-navigation/native';
import { useAuth, permissions } from '../../context/AuthContext';
import api from '../../utils/api';
import Toast from 'react-native-toast-message';
import TermsBottomSheet from '../../components/BottomSheet/TermsBottomSheet';

const { width: screenWidth } = Dimensions.get('window');

const Settings = () => {
  const { themeMode, setThemeMode } = useThemeContext();
  const theme = useTheme();
  const { guard, planModal } = usePlanAccess();
  const { isEnabled, enable, disable } = useAppLock();
  const [visible, setVisible] = useState(false);
  const [buttonLayout, setButtonLayout] = useState({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const buttonRef = useRef(null);
  const termsSheetRef = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => setReady(true));
    return () => task.cancel();
  }, []);

  const navigation = useNavigation();
  const appVersion = DeviceInfo.getVersion();
  const {
    authState,
    hasPermission,
    updateAuthState,
  } = useAuth();

  // ── Helpers ──────────────────────────────────────────────────
  const getCurrentEmail = () =>
    authState?.user?.email ||
    authState?.user?.store?.email ||
    authState?.user?.store?.contact?.email ||
    '';

  const getCurrentPhone = () => authState?.user?.phone || '';

  const [pendingSettings, setPendingSettings] = useState(null);
  const saving = useRef(false);
  const store = authState?.user?.store;
  const printKey = voicePrintKey(authState?.user);
  const [printingEnabled, setPrintingEnabled] = useState(null);
  const [savingPrint, setSavingPrint] = useState(false);
  useEffect(() => {
    let active = true;
    setPrintingEnabled(null);
    if (printKey) AsyncStorage.getItem(printKey)
      .then(value => { if (active) setPrintingEnabled(value === 'true'); })
      .catch(() => { if (active) setPrintingEnabled(false); });
    return () => { active = false; };
  }, [printKey]);
  async function togglePrinting(value) {
    if (!printKey || savingPrint) return;
    setSavingPrint(true);
    try {
      await AsyncStorage.setItem(printKey, String(value));
      setPrintingEnabled(value);
    } catch {
      Toast.show({type:'error',text1:'Could not save auto printing preference'});
    } finally {
      setSavingPrint(false);
    }
  }
  const settings = { ...store?.settings, ...pendingSettings };
  const loading = pendingSettings !== null;

  // ── Change Email Modal ───────────────────────────────────────
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);

  const openEmailModal = () => {
    setNewEmail(getCurrentEmail());
    setEmailModalVisible(true);
  };

  const closeEmailModal = () => {
    setEmailModalVisible(false);
    setNewEmail('');
    setEmailLoading(false);
  };

  const handleUpdateEmail = async () => {
    if (!newEmail?.trim()) {
      Toast.show({ type: 'error', text1: 'Email is required' });
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newEmail.trim())) {
      Toast.show({ type: 'error', text1: 'Enter a valid email address' });
      return;
    }
    try {
      setEmailLoading(true);
      const res = await api.post('/auth/phone-change-email/update-email', {
        email: newEmail.trim(),
      });
      if (!res?.success) {
        throw new Error(res?.message || 'Failed to update email');
      }
      // Patch authState locally so the pre-filled value updates immediately
      await updateAuthState({
        ...authState,
        user: { ...authState.user, email: newEmail.trim() },
      });
      Toast.show({ type: 'success', text1: 'Email updated successfully' });
      closeEmailModal();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Update failed',
        text2: error?.message || 'Could not update email',
      });
    } finally {
      setEmailLoading(false);
    }
  };

  // ── Change Phone Modal ───────────────────────────────────────
  const [phoneModalVisible, setPhoneModalVisible] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [phoneLoading, setPhoneLoading] = useState(false);

  const openPhoneModal = () => {
    setNewPhone(getCurrentPhone());
    setPhoneModalVisible(true);
  };

  const closePhoneModal = () => {
    setPhoneModalVisible(false);
    setNewPhone('');
    setPhoneLoading(false);
  };

  const handleUpdatePhone = async () => {
    if (!newPhone?.trim()) {
      Toast.show({ type: 'error', text1: 'Phone number is required' });
      return;
    }
    try {
      setPhoneLoading(true);
      const res = await api.post('/auth/phone-change-phone/update-phone', {
        number: newPhone.trim(),
      });
      if (!res?.success) {
        throw new Error(res?.message || 'Failed to update phone');
      }
      // Patch authState locally so the pre-filled value updates immediately
      await updateAuthState({
        ...authState,
        user: { ...authState.user, phone: newPhone.trim() },
      });
      Toast.show({
        type: 'success',
        text1: 'Phone number updated successfully',
      });
      closePhoneModal();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Update failed',
        text2: error?.message || 'Could not update phone number',
      });
    } finally {
      setPhoneLoading(false);
    }
  };

  // ── Agent Code Modal ─────────────────────────────────────────
  const [agentCodeModalVisible, setAgentCodeModalVisible] = useState(false);
  const [agentCode, setAgentCode] = useState('');
  const [agentCodeLoading, setAgentCodeLoading] = useState(false);

  const openAgentCodeModal = () => {
    setAgentCode('');
    setAgentCodeModalVisible(true);
  };

  const closeAgentCodeModal = () => {
    setAgentCodeModalVisible(false);
    setAgentCode('');
    setAgentCodeLoading(false);
  };

  const handleAssignAgentCode = async () => {
    if (!agentCode?.trim()) {
      Toast.show({ type: 'error', text1: 'Agent code is required' });
      return;
    }
    try {
      setAgentCodeLoading(true);
      const res = await api.patch('/auth/assign-agent-code', {
        agentCode: agentCode.trim(),
      });
      if (!res?.success) {
        throw new Error(res?.message || 'Failed to assign agent code');
      }
      Toast.show({
        type: 'success',
        text1: 'Agent code assigned successfully',
      });
      closeAgentCodeModal();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Assignment failed',
        text2: error?.message || 'Could not assign agent code',
      });
    } finally {
      setAgentCodeLoading(false);
    }
  };

  const openTermsBottomSheet = () => {
    termsSheetRef.current?.expand();
  };

  // ── Stock, PO & MRP Toggles ───────────────────────────────────
  const saveSetting = async (key, value, label) => {
    if (saving.current || !hasPermission(permissions.CAN_MANAGE_SETTINGS)) return;
    const patch = settingPatch(key, value);
    saving.current = true;
    setPendingSettings(patch);
    try {
      const response = await api.put('/store/update-my-store', { settings: patch });
      if (!response?.success) throw new Error(response?.message || 'Please try again');
      const saved = response.data?.settings || {};
      await updateAuthState(current => {
        if (current.user?.store?._id !== store._id) return current;
        const currentStore = current.user.store;
        return {
          ...current,
          user: {
            ...current.user,
            store: {
              ...currentStore,
              settings: { ...currentStore.settings, ...patch, ...saved },
            },
          },
        };
      });
      if (Object.keys(patch).some(k => saved[k] != null && saved[k] !== patch[k])) {
        throw new Error('The store returned different settings. Check the saved values.');
      }
      if (key === 'batchNumberTracking' && value) {
        try {
          const result = await api.post('/batch/bootstrap');
          if (result?.success === false) throw new Error(result.message);
        } catch (error) {
          Toast.show({ type: 'error', text1: 'Batch Number enabled, stock setup failed',
            text2: error?.response?.data?.message || error.message });
          return;
        }
      }
      Toast.show({ type: 'success', text1: label + (value ? ' enabled' : ' disabled') });
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Could not update ' + label,
        text2: error?.response?.data?.message || error.message });
    } finally {
      saving.current = false;
      setPendingSettings(null);
    }
  };

// ── Theme Dropdown ───────────────────────────────────────────
  const themeOptions = {
    system: { label: 'System', icon: 'monitor' },
    light: { label: 'Light', icon: 'white-balance-sunny' },
    dark: { label: 'Dark', icon: 'moon-waning-crescent' },
  };
  const current = themeOptions[themeMode];

  const handleDropdownPress = () => {
    if (buttonRef.current) {
      buttonRef.current.measureInWindow((x, y, width, height) => {
        setButtonLayout({ x, y, width, height });
        setVisible(true);
      });
    }
  };

  const ThemeDropdown = () => {
    if (!visible) return null;
    const dropdownStyle = {
      position: 'absolute',
      top: buttonLayout.y + buttonLayout.height + 8,
      right: 16,
      width: buttonLayout.width + 20,
      zIndex: 1000,
      elevation: 8,
      backgroundColor: theme.colors.surface,
      borderRadius: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: theme.colors.outline,
    };
    return (
      <Portal>
        <Pressable style={styles.overlay} onPress={() => setVisible(false)}>
          <View style={dropdownStyle}>
            {Object.entries(themeOptions).map(([key, opt]) => {
              const isSelected = key === themeMode;
              return (
                <TouchableRipple
                  key={key}
                  onPress={() => {
                    setThemeMode(key);
                    setVisible(false);
                  }}
                  style={[
                    styles.dropdownItem,
                    {
                      backgroundColor: isSelected
                        ? theme.colors.primaryContainer + '30'
                        : 'transparent',
                    },
                  ]}
                  rippleColor={theme.colors.primary + '20'}
                >
                  <View style={styles.dropdownItemContent}>
                    <View style={styles.leftContent}>
                      <MaterialCommunityIcons
                        name={opt.icon}
                        size={20}
                        color={
                          isSelected
                            ? theme.colors.primary
                            : theme.colors.onSurfaceVariant
                        }
                        style={styles.leftIcon}
                      />
                      <Text
                        variant="bodyMedium"
                        style={[
                          styles.dropdownText,
                          {
                            color: isSelected
                              ? theme.colors.primary
                              : theme.colors.onSurface,
                            fontWeight: isSelected ? '600' : '500',
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </View>
                    {isSelected && (
                      <MaterialCommunityIcons
                        name="check-circle"
                        size={20}
                        color={theme.colors.primary}
                        style={styles.checkIcon}
                      />
                    )}
                  </View>
                </TouchableRipple>
              );
            })}
          </View>
        </Pressable>
      </Portal>
    );
  };

  // ── Settings Sections ────────────────────────────────────────
  const settingsSections = [
    ...(hasPermission(permissions.CAN_MANAGE_SETTINGS)
      ? [
          {
            title: 'Business Preferences',
            icon: 'briefcase-outline',
            data: [
              {
                title: 'Stock Management',
                description: managesBatches(settings) ? 'Required while batch tracking is enabled' : 'Enable inventory tracking and stock adjustments',
                icon: 'package-variant',
                premium: true,
                type: 'switch',
                value: settings.stockManagement === true,
                onToggle: value => guard('Stock Management', () => saveSetting('stockManagement', value, 'Stock Management')),
                disabled: loading || (settings.stockManagement && managesBatches(settings)),
              },
              {
                title: 'Purchase Management',
                description: 'Enable purchase order features',
                icon: 'cart-arrow-down',
                premium: true,
                type: 'switch',
                value: settings.purchaseOrderManagement === true,
                onToggle: value => guard('Purchase Management', () => saveSetting('purchaseOrderManagement', value, 'Purchase Management')),
                disabled: loading,
              },
              {
                title: 'MRP Management',
                description: 'Enable material requirement planning features',
                icon: 'clipboard-list-outline',
                type: 'switch',
                value: settings.mrpManagement === true,
                onToggle: value => saveSetting('mrpManagement', value, 'MRP Management'),
                disabled: loading,
              },
              {
                title: 'Net Rate',
                description:
                  'Show Net Rate (per unit, incl. GST, after discount) in sale and purchase invoice',
                icon: 'percent-outline',
                type: 'switch',
                value: settings.showGstPerUnit === true,
                onToggle: value => saveSetting('showGstPerUnit', value, 'Net Rate'),
                disabled: loading,
              },
              {
                title: 'Barcode, Batch & Expiry',
                description: 'Barcode scan, batch number, mfg/expiry date and Expiry Report',
                icon: 'barcode-scan',
                type: 'switch',
                value: settings.batchTracking === true,
                onToggle: value => saveSetting('batchTracking', value, 'Barcode, Batch & Expiry'),
                disabled: loading,
              },
              {
                title: 'Batch Number',
                description:
                  'Auto batch number with optional mfg/expiry date (no barcode)',
                icon: 'layers-outline',
                type: 'switch',
                value: settings.batchNumberTracking === true,
                onToggle: value => saveSetting('batchNumberTracking', value, 'Batch Number'),
                disabled: loading,
              },
            ],
          },
        ]
      : []),
    {
      title: 'App Preferences',
      icon: 'cog-outline',
      data: [
        {
          title: 'Theme Mode',
          description: `Current: ${current.label}`,
          icon: current.icon,
          type: 'dropdown',
        },
        {
          title: 'App Lock',
          description: 'Require biometric/PIN to open the app',
          icon: 'lock-outline',
          type: 'switch',
          value: isEnabled,
          onToggle: () => (isEnabled ? disable() : enable()),
        },
        {
          title: 'Enable Auto Printing',
          description: 'Save and print voice sales without preview using your selected print format.',
          icon: 'printer-outline',
          type: 'switch',
          value: printingEnabled === true,
          disabled: printingEnabled == null || savingPrint,
          onToggle: togglePrinting,
        },
        // {
        //   title: 'Voice Authentication',
        //   description: 'Register or manage your voice',
        //   icon: 'microphone-outline',
        //   type: 'navigate',
        //   onPress: () => navigation.navigate('VoiceAuthentication'),
        // },
        {
          title: 'Notifications',
          description: 'Receive important updates',
          icon: 'bell-outline',
          type: 'switch',
          value: true,
          onToggle: () => {},
        },
      ],
    },
    {
      title: 'Account',
      icon: 'account-edit-outline',
      data: [
        {
          title: 'Change Email',
          description: getCurrentEmail() || 'Update your email address',
          icon: 'email-edit-outline',
          type: 'navigate',
          onPress: openEmailModal,
        },
        {
          title: 'Change Phone Number',
          description: getCurrentPhone() || 'Update your phone number',
          icon: 'phone-edit-outline',
          type: 'navigate',
          onPress: openPhoneModal,
        },
      ],
    },
    {
      title: 'About & Support',
      icon: 'information-outline',
      data: [
        {
          title: 'Help & Support',
          description: 'Get assistance anytime',
          icon: 'help-circle-outline',
          onPress: () => navigation.navigate('Help'),
        },
        {
          title: 'Agent Code',
          icon: 'robot-outline',
          onPress: openAgentCodeModal,
          description: 'Add your Agent ID to connect your account',
        },
        ...(hasPermission(permissions.CAN_MANAGE_SETTINGS)
          ? [{
              title: 'Enable purchase rate for order',
              description: 'Show purchase rate (incl/excl GST and GST %) while selecting order items',
              icon: 'currency-inr',
              type: 'switch',
              value: settings.showPurchaseRateInOrder === true,
              onToggle: value => saveSetting('showPurchaseRateInOrder', value, 'Enable purchase rate for order'),
              disabled: loading,
            }, {
              title: 'Enable purchase rate for sale',
              description: 'Show purchase rate (incl/excl GST and GST %) while selecting sale items',
              icon: 'currency-inr',
              type: 'switch',
              value: settings.showPurchaseRateInSale === true,
              onToggle: value => saveSetting('showPurchaseRateInSale', value, 'Enable purchase rate for sale'),
              disabled: loading,
            }]
          : []),
        {
          title: 'Privacy Policy',
          description: 'View app privacy practices',
          icon: 'shield-account-outline',
          onPress: openTermsBottomSheet,
        },
      ],
    },
  ];

  const renderMenuItem = ({ item, index, section }) => (
    <View pointerEvents={item.disabled ? 'none' : 'auto'}>
      <List.Item
        title={item.title}
        description={item.description}
        left={() => (
          <View style={styles.iconContainer}>
            <MaterialCommunityIcons
              name={item.icon}
              size={24}
              color={theme.colors.primary}
            />
            {item.premium ? <PremiumBadge /> : null}
          </View>
        )}
        right={() => {
          if (item.type === 'dropdown') {
            return (
              <View ref={buttonRef}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={handleDropdownPress}
                  style={[
                    styles.dropdownBtn,
                    {
                      borderColor: visible
                        ? theme.colors.primary
                        : theme.colors.outline,
                      backgroundColor: visible
                        ? theme.colors.primaryContainer + '20'
                        : theme.colors.surface,
                    },
                  ]}
                >
                  <Icon
                    source={current.icon}
                    size={16}
                    color={theme.colors.onSurfaceVariant}
                    style={styles.buttonIcon}
                  />
                  <Text
                    style={[
                      styles.buttonText,
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    {current.label}
                  </Text>
                  <MaterialCommunityIcons
                    name={visible ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={theme.colors.onSurfaceVariant}
                    style={styles.chevronIcon}
                  />
                </TouchableOpacity>
              </View>
            );
          }
          if (item.type === 'switch') {
            return (
              <TourTarget hint="Use this switch to change the setting beside it." style={styles.switchContainer}>
                  <Switch
                    value={item.value}
                    onValueChange={item.onToggle}
                    accessibilityState={{ disabled: !!item.disabled }}
                    color={theme.colors.primary}
                  />
              </TourTarget>
            );
          }
          return (
            <MaterialCommunityIcons
              name="chevron-right"
              size={20}
              color={theme.colors.onSurfaceVariant}
            />
          );
        }}
        onPress={item.onPress}
        titleStyle={[
          styles.itemTitle,
          { color: theme.colors.onSurface },
        ]}
        descriptionStyle={[
          styles.itemDescription,
          { color: theme.colors.onSurfaceVariant },
        ]}
        style={styles.listItem}
      />
      {index < section.data.length - 1 && <Divider style={styles.divider} />}
    </View>
  );

  const renderSectionHeader = ({ section }) => (
    <TourTarget hint="Each heading groups related settings." style={styles.sectionHeaderContainer}>
      <View style={styles.sectionHeaderContent}>
        <MaterialCommunityIcons
          name={section.icon}
          size={18}
          color={theme.colors.primary}
          style={styles.sectionIcon}
        />
        <Text
          variant="titleSmall"
          style={[styles.sectionTitle, { color: theme.colors.primary }]}
        >
          {section.title}
        </Text>
      </View>
    </TourTarget>
  );

  const renderSection = ({ item: section }) => (
    <View style={styles.section}>
      {renderSectionHeader({ section })}
      <TourTarget hint="Tap an option to edit it or use a switch to turn a feature on or off."
        style={[
          styles.sectionContent,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outline + '30',
          },
        ]}
      >
        {section.data.map((item, index) => (
          <React.Fragment key={`${section.title}-${index}`}>
            {renderMenuItem({ item, index, section })}
          </React.Fragment>
        ))}
      </TourTarget>
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {planModal}
      <Navbar title="Settings" />
      <FlatList
        data={settingsSections}
        renderItem={renderSection}
        keyExtractor={(item, index) => `section-${index}`}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        initialNumToRender={4}
        removeClippedSubviews={false}
        ListFooterComponent={() => (
          <View style={styles.footerContainer}>
            <Text
              variant="bodySmall"
              style={[
                styles.versionText,
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              App Version {appVersion}
            </Text>
          </View>
        )}
      />

      <ThemeDropdown />

      {/* ── Change Email Modal ── */}
      <Portal>
        <Modal
          visible={emailModalVisible}
          onDismiss={closeEmailModal}
          contentContainerStyle={[
            styles.modalContainer,
            { backgroundColor: theme.colors.surface },
          ]}
        >
          <Text variant="titleMedium" style={styles.modalTitle}>
            Change Email
          </Text>
          <Text
            variant="bodySmall"
            style={[styles.stepHint, { color: theme.colors.onSurfaceVariant }]}
          >
            Update your email address below
          </Text>
          <TextInput
            label="Email Address"
            mode="outlined"
            value={newEmail}
            onChangeText={setNewEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            style={styles.modalInput}
            disabled={emailLoading}
          />
          <View style={styles.modalActions}>
            <Button
              mode="text"
              onPress={closeEmailModal}
              disabled={emailLoading}
            >
              Cancel
            </Button>
            <Button
              mode="contained"
              loading={emailLoading}
              disabled={emailLoading}
              onPress={handleUpdateEmail}
            >
              Update Email
            </Button>
          </View>
        </Modal>
      </Portal>

      {/* ── Change Phone Modal ── */}
      <Portal>
        <Modal
          visible={phoneModalVisible}
          onDismiss={closePhoneModal}
          contentContainerStyle={[
            styles.modalContainer,
            { backgroundColor: theme.colors.surface },
          ]}
        >
          <Text variant="titleMedium" style={styles.modalTitle}>
            Change Phone Number
          </Text>
          <Text
            variant="bodySmall"
            style={[styles.stepHint, { color: theme.colors.onSurfaceVariant }]}
          >
            Update your phone number below
          </Text>
          <TextInput
            label="Phone Number"
            mode="outlined"
            value={newPhone}
            onChangeText={setNewPhone}
            keyboardType="phone-pad"
            style={styles.modalInput}
            disabled={phoneLoading}
          />
          <View style={styles.modalActions}>
            <Button
              mode="text"
              onPress={closePhoneModal}
              disabled={phoneLoading}
            >
              Cancel
            </Button>
            <Button
              mode="contained"
              loading={phoneLoading}
              disabled={phoneLoading}
              onPress={handleUpdatePhone}
            >
              Update Number
            </Button>
          </View>
        </Modal>
      </Portal>

      {/* ── Agent Code Modal ── */}
      <Portal>
        <Modal
          visible={agentCodeModalVisible}
          onDismiss={closeAgentCodeModal}
          contentContainerStyle={[
            styles.modalContainer,
            { backgroundColor: theme.colors.surface },
          ]}
        >
          <Text variant="titleMedium" style={styles.modalTitle}>
            Add Agent Code
          </Text>
          <Text
            variant="bodySmall"
            style={[styles.stepHint, { color: theme.colors.onSurfaceVariant }]}
          >
            Enter your agent code to connect your account
          </Text>
          <TextInput
            label="Agent Code"
            mode="outlined"
            value={agentCode}
            onChangeText={setAgentCode}
            placeholder="Enter your agent code"
            autoCapitalize="characters"
            style={styles.modalInput}
            disabled={agentCodeLoading}
          />
          <View style={styles.modalActions}>
            <Button
              mode="text"
              onPress={closeAgentCodeModal}
              disabled={agentCodeLoading}
            >
              Cancel
            </Button>
            <Button
              mode="contained"
              loading={agentCodeLoading}
              disabled={agentCodeLoading}
              onPress={handleAssignAgentCode}
            >
              Assign Code
            </Button>
          </View>
        </Modal>
      </Portal>

      {ready && <TermsBottomSheet ref={termsSheetRef} />}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingBottom: 24, paddingTop: 8 },
  section: { marginBottom: 24 },
  sectionHeaderContainer: { marginBottom: 12, marginHorizontal: 20 },
  sectionHeaderContent: { flexDirection: 'row', alignItems: 'center' },
  sectionIcon: { marginRight: 8 },
  sectionTitle: { fontWeight: '600', letterSpacing: 0.5 },
  sectionContent: {
    marginHorizontal: 16,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
  },
  listItem: { paddingVertical: 14, paddingHorizontal: 16 },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  itemTitle: { fontSize: 15, fontWeight: '500' },
  itemDescription: { fontSize: 13, marginTop: 2 },
  divider: { marginLeft: 72, marginRight: 16 },
  switchContainer: {
    minWidth: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerContainer: { alignItems: 'center', paddingTop: 16, paddingBottom: 8 },
  versionText: { textAlign: 'center', opacity: 0.6, marginBottom: 4 },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    minWidth: 140,
    height: 38,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  buttonText: { fontSize: 13, fontWeight: '500', flex: 1, textAlign: 'center' },
  buttonIcon: { marginHorizontal: 4 },
  chevronIcon: { marginLeft: 4 },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
  },
  dropdownItem: { marginHorizontal: 6, marginVertical: 2, borderRadius: 8 },
  dropdownItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
  },
  leftContent: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  leftIcon: { marginRight: 14, width: 20, textAlign: 'center' },
  dropdownText: { fontSize: 14, flex: 1 },
  checkIcon: { marginLeft: 8 },
  // Modal styles
  modalContainer: { marginHorizontal: 18, borderRadius: 14, padding: 16 },
  modalTitle: { fontWeight: '600', marginBottom: 8 },
  modalInput: { marginBottom: 10 },
  modalActions: {
    marginTop: 6,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  stepHint: { marginBottom: 10, fontSize: 13 },
});

export default Settings;

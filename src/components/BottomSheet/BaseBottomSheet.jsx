import React, {
  forwardRef,
  useCallback,
  useMemo,
  useImperativeHandle,
} from 'react';
import { View, StyleSheet, Platform, Keyboard } from 'react-native';
import { useTheme, Text, IconButton } from 'react-native-paper';
import {
  BottomSheetView,
  BottomSheetScrollView,
  BottomSheetFlatList,
  BottomSheetSectionList,
  BottomSheetBackdrop,
  BottomSheetHandle,
  BottomSheetFooter,
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomSheet from '@gorhom/bottom-sheet';

const BaseBottomSheet = forwardRef(
  (
    {
      // Core Props
      snapPoints = ['50%', '85%'],
      initialSnapIndex = 0,

      // Header Props
      title,
      subtitle,
      showHeader = true,
      showCloseButton = true,
      headerComponent,

      showHandle = true,

      // Content Props
      children,
      contentType = 'view',

      // FlatList Props
      data = [],
      renderItem,
      keyExtractor,

      // SectionList Props
      sections = [],
      renderSectionHeader,

      // Footer Props
      footerComponent,
      showFooter = false,

      // Behavior Props
      enablePanDownToClose = true,
      enableDynamicSizing = false,
      enableDismissOnClose = true,
      backdropbehavior = 'close',
      keyboardBehavior = 'interactive',
      keyboardBlurBehavior = 'none',

      enableHandlePanningGesture = true,
      enableContentPanningGesture = false,
      // ✅ FIX: this default ('adjustPan') is now actually applied below —
      // previously it was destructured but ignored because the JSX had a
      // hardcoded "adjustResize" instead of referencing this variable.
      android_keyboardInputMode = 'adjustPan',

      // Style Props
      backgroundStyle,
      handleStyle,
      containerStyle,
      contentContainerStyle,

      // Callback Props
      onDismiss,
      onPresent,
      onChange,
      onAnimate,

      ...restProps
    },
    ref,
  ) => {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const bottomSheetRef = React.useRef(null);

    // ✅ FIX: safeClose no longer has two independent triggers
    // (keyboardDidHide listener + setTimeout) that could both fire and
    // call the close method — that race caused the sheet to briefly
    // collide with the still-animating keyboard-interactive reposition,
    // producing the "shrunk modal" glitch. Now there's a single
    // idempotent `finish()` guarded by a `done` flag, and it calls
    // `close()` (animated) instead of `forceClose()` (instant/abrupt),
    // which composes correctly with gorhom's own keyboard animation.
    const safeClose = useCallback(() => {
      const doClose = () => bottomSheetRef.current?.close?.();

      if (Keyboard.isVisible?.()) {
        try {
          const TextInputState = require('react-native/Libraries/Components/TextInput/TextInputState');
          const currentlyFocused =
            TextInputState.currentlyFocusedInput?.() ??
            TextInputState.currentlyFocusedField?.();
          if (currentlyFocused?.blur) {
            currentlyFocused.blur();
          } else if (typeof currentlyFocused === 'number') {
            // some RN versions return a node tag instead of the instance
            TextInputState.blurTextInput?.(currentlyFocused);
          }
        } catch (e) {
          // TextInputState internals vary across RN versions — safe to ignore
        }

        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          hideSub.remove();
          doClose();
        };

        const hideSub = Keyboard.addListener('keyboardDidHide', finish);
        Keyboard.dismiss();

        // Single fallback — only runs if keyboardDidHide never fires
        // (e.g. keyboard was already closing, or the event is dropped).
        setTimeout(finish, 400);
      } else {
        doClose();
      }
    }, []);

    // Expose methods through ref
    useImperativeHandle(ref, () => ({
      present: () => bottomSheetRef.current?.snapToIndex(0),
      dismiss: () => safeClose(),
      close: () => safeClose(),
      expand: () => bottomSheetRef.current?.expand?.(),
      collapse: () => bottomSheetRef.current?.collapse?.(),
      snapToIndex: index => bottomSheetRef.current?.snapToIndex?.(index),
      snapToPosition: position =>
        bottomSheetRef.current?.snapToPosition?.(position),
      // Kept available for hard resets (e.g. unmount cleanup), but the
      // normal close path above no longer uses this — see comment above.
      forceClose: () => bottomSheetRef.current?.forceClose?.(),
    }));

    // Memoized snap points
    const memoizedSnapPoints = useMemo(() => snapPoints, [snapPoints]);

    // Custom backdrop component
    const renderBackdrop = useCallback(
      props => (
        <BottomSheetBackdrop
          {...props}
          appearsOnIndex={0}
          disappearsOnIndex={-1}
          enableTouchThrough={false}
          opacity={0.5}
          pressBehavior={backdropbehavior}
          style={[props.style, styles.backdrop]}
        />
      ),
      [backdropbehavior],
    );

    // Custom handle component
    const renderHandle = useCallback(
      props => {
        if (!showHandle) return null;
        return (
          <BottomSheetHandle
            {...props}
            style={[
              styles.handle,
              { backgroundColor: theme.colors.surface },
              handleStyle,
            ]}
            indicatorStyle={[
              styles.handleIndicator,
              { backgroundColor: theme.colors.onSurface },
            ]}
          />
        );
      },
      [theme, handleStyle, showHandle],
    );

    // Custom header component
    const renderHeader = useCallback(() => {
      if (!showHeader && !headerComponent) return null;
      if (headerComponent) return headerComponent;

      return (
        <View
          style={[styles.header, { borderBottomColor: theme.colors.outline }]}
        >
          <View style={styles.headerContent}>
            <View style={styles.headerText}>
              {title && (
                <Text
                  variant="headlineSmall"
                  ellipsizeMode="tail"
                  numberOfLines={1}
                  style={[
                    styles.title,
                    {
                      color: theme.colors.onSurface,
                      flexShrink: 1,
                      flexGrow: 1,
                    },
                  ]}
                >
                  {title}
                </Text>
              )}
              {subtitle && (
                <Text
                  variant="bodyMedium"
                  style={[
                    styles.subtitle,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                >
                  {subtitle}
                </Text>
              )}
            </View>
            {showCloseButton && (
              <IconButton
                icon="close"
                size={24}
                onPress={() => safeClose()}
                style={styles.closeButton}
              />
            )}
          </View>
        </View>
      );
    }, [showHeader, headerComponent, title, subtitle, showCloseButton, theme]);

    // Custom footer component
    const renderFooter = useCallback(
      props => {
        if (!showFooter && !footerComponent) return null;
        return (
          <BottomSheetFooter {...props} bottomInset={0}>
            <View
              style={[
                styles.footer,
                {
                  backgroundColor: theme.colors.surface,
                  borderTopColor: theme.colors.outline,
                },
              ]}
            >
              {footerComponent}
            </View>
          </BottomSheetFooter>
        );
      },
      [showFooter, footerComponent, theme, insets.bottom],
    );

    // Render content based on type.
    // Each branch renders the header itself — exactly ONE header per render.
    // The <BottomSheet> return below does NOT call renderHeader() to avoid
    // the double-header bug that existed in the previous version.
    const renderContent = useCallback(() => {
      const baseStyle = [
        styles.content,
        { backgroundColor: theme.colors.surface },
        contentContainerStyle,
      ];

      switch (contentType) {
        // 'scroll' uses BottomSheetScrollView which is REQUIRED for
        // keyboardBehavior="interactive" to lift the sheet above the keyboard.
        // Never wrap this in KeyboardAvoidingView — @gorhom handles it internally.
        case 'scroll':
          return (
            <>
              {renderHeader()}
              <BottomSheetScrollView
                style={baseStyle}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 120 }}
              >
                {children}
              </BottomSheetScrollView>
            </>
          );

        case 'flatlist':
          return (
            <>
              {renderHeader()}
              <BottomSheetFlatList
                data={data}
                renderItem={renderItem}
                keyExtractor={keyExtractor}
                ListFooterComponent={showFooter ? footerComponent : null}
                contentContainerStyle={[
                  { paddingBottom: 24 },
                  contentContainerStyle,
                ]}
                showsVerticalScrollIndicator={true}
                keyboardShouldPersistTaps="handled"
              />
            </>
          );

        case 'sectionlist':
          return (
            <>
              {renderHeader()}
              <BottomSheetSectionList
                sections={sections}
                renderItem={renderItem}
                renderSectionHeader={renderSectionHeader}
                keyExtractor={keyExtractor}
                style={baseStyle}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              />
            </>
          );

        default: // 'view'
          return (
            <BottomSheetView
              style={[
                {
                  flex: 1,
                  borderTopLeftRadius: 24,
                  borderTopRightRadius: 24,
                  overflow: 'hidden',
                  backgroundColor: theme.colors.surface,
                },
                contentContainerStyle,
              ]}
            >
              {renderHeader()}
              {children}
            </BottomSheetView>
          );
      }
    }, [
      contentType,
      children,
      data,
      renderItem,
      keyExtractor,
      sections,
      renderSectionHeader,
      theme,
      contentContainerStyle,
      renderHeader,
      showFooter,
      footerComponent,
    ]);

    // Handle sheet index changes
    const handleSheetChanges = useCallback(
      index => {
        onChange?.(index);
        if (Platform.OS === 'ios' && index >= 0) {
          try {
            const { HapticFeedback } = require('react-native');
            HapticFeedback?.trigger('impactLight');
          } catch (error) {
            // Haptic feedback not available
          }
        }
      },
      [onChange],
    );

    return (
      <BottomSheet
        ref={bottomSheetRef}
        index={initialSnapIndex}
        snapPoints={memoizedSnapPoints}
        enablePanDownToClose={enablePanDownToClose}
        enableDynamicSizing={enableDynamicSizing}
        enableDismissOnClose={enableDismissOnClose}
        enableBlurKeyboardOnGesture={true}
        keyboardBehavior={keyboardBehavior}
        keyboardBlurBehavior={keyboardBlurBehavior}
        // ✅ FIX: was hardcoded to "adjustResize", which silently ignored
        // the android_keyboardInputMode prop/default above and fought with
        // gorhom's own keyboard-interactive handling on Android.
        android_keyboardInputMode={android_keyboardInputMode}
        enableHandlePanningGesture={enableHandlePanningGesture}
        enableContentPanningGesture={enableContentPanningGesture}
        backgroundStyle={[
          styles.background,
          { backgroundColor: theme.colors.surface },
          backgroundStyle,
        ]}
        handleComponent={renderHandle}
        backdropComponent={renderBackdrop}
        footerComponent={renderFooter}
        onChange={handleSheetChanges}
        onDismiss={onDismiss}
        onAnimate={onAnimate}
        style={[styles.container, containerStyle]}
        {...restProps}
      >
        {/* renderContent() owns ALL header rendering for every contentType.
            Do NOT add renderHeader() here — it causes a double header render. */}
        {renderContent()}
      </BottomSheet>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  background: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  handle: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: 'transparent',
  },
  handleIndicator: {
    width: 32,
    height: 4,
    borderRadius: 2,
  },
  header: {
    borderBottomWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontWeight: '600',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
  },
  closeButton: {
    margin: 0,
  },
  content: {
    flex: 1,
    zIndex: 9999,
  },
  footer: {
    borderTopWidth: 1,
  },
});

BaseBottomSheet.displayName = 'BaseBottomSheet';

export default BaseBottomSheet;

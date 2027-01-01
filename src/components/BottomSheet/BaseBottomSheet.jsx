import React, {
  forwardRef,
  useCallback,
  useMemo,
  useImperativeHandle,
  useEffect,
  useState,
} from 'react';
import { View, StyleSheet, Platform, Keyboard, BackHandler, TouchableWithoutFeedback, Pressable } from 'react-native';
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
import KeyboardSheetScroll from './KeyboardSheetScroll';
import BottomSheet from '@gorhom/bottom-sheet';
import { SearchVisibilityContext } from '../../context/SearchVisibilityContext';

const BaseBottomSheet = forwardRef(
  (
    {
      // Core Props
      snapPoints = ['50%', '85%'],
      // FIX: was `0`, meaning "open, snapped to the first snap point."
      // Every sheet built on top of this component is only ever shown on
      // demand via the exposed `.expand()` / `.present()` ref methods
      // (see useBottomSheet + every *BottomSheet component in AddItem.js).
      // Defaulting to an OPEN index meant every sheet — and its full-
      // screen backdrop — was mounted open from the very first frame,
      // before the user ever touched anything. If that backdrop's
      // animated opacity happened to initialize at 0 (which can happen
      // when index is set directly rather than reached via a real
      // animated transition), you get an invisible, full-screen,
      // touch-eating layer with zero visual indication anything is
      // wrong — exactly "screen looks fine, first touch does nothing."
      // -1 is gorhom's actual "closed" index; sheets now start closed by
      // default and only open when explicitly told to.
      initialSnapIndex = -1,
      lazyMount = true,
      unmountOnClose = false,
      exclusiveGroup,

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
      listHeaderComponent,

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
      keepKeyboardOnScroll = false,
      nativeFormScroll = false,
      dismissKeyboardOnOutsideTap = false,

      enableHandlePanningGesture = true,
      enableContentPanningGesture = false,
      // This default ('adjustPan') is now actually applied below —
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
    // true after a close was requested; cleared only by an explicit open call
    const closeRequestedRef = React.useRef(false);

    // Closed sheets must never intercept touches on the screen beneath them.
    const largestSnapIndex = Math.max(0, snapPoints.length - 1);
    const openingIndex = initialSnapIndex < 0 ? -1 : largestSnapIndex;
    const [currentIndex, setCurrentIndex] = useState(openingIndex);
    const [mounted, setMounted] = useState(!lazyMount || initialSnapIndex >= 0);
    const [mountIndex, setMountIndex] = useState(openingIndex);
    const pendingOpen = React.useRef(null);
    const [sheetGeneration, setSheetGeneration] = useState(0);
    const [footerHeight, setFooterHeight] = useState(0);

    const safeClose = useCallback(() => {
      closeRequestedRef.current = true;
      pendingOpen.current = null;
      // forceClose still animates, but prevents keyboard restoration/layout
      // updates from interrupting the transition back to the closed position.
      bottomSheetRef.current?.forceClose?.();
      if (unmountOnClose) {
        setCurrentIndex(-1);
        setMounted(false);
      }
      if (exclusiveGroup?.current?.owner === bottomSheetRef) exclusiveGroup.current = null;
      Keyboard.dismiss();
    }, [unmountOnClose, exclusiveGroup]);

    const openSheet = useCallback((method, value) => {
      if (exclusiveGroup?.current?.owner !== bottomSheetRef) exclusiveGroup?.current?.close();
      if (exclusiveGroup) exclusiveGroup.current = { owner: bottomSheetRef, close: safeClose };
      const remount = !bottomSheetRef.current || (unmountOnClose && closeRequestedRef.current);
      closeRequestedRef.current = false;
      if (remount) {
        setSheetGeneration(value => value + 1);
        setMountIndex(method === 'snapToIndex' ? value : largestSnapIndex);
        pendingOpen.current = { method, value };
        setMounted(true);
      } else {
        bottomSheetRef.current[method]?.(value);
      }
    }, [exclusiveGroup, safeClose, unmountOnClose, largestSnapIndex]);

    useEffect(() => {
      if (!mounted || !pendingOpen.current) return;
      const { method, value } = pendingOpen.current;
      pendingOpen.current = null;
      bottomSheetRef.current?.[method]?.(value);
    }, [mounted, sheetGeneration]);

    // Expose methods through ref
    useImperativeHandle(ref, () => ({
      present: () => {
        openSheet('expand');
      },
      dismiss: () => safeClose(),
      close: () => safeClose(),
      expand: () => {
        openSheet('expand');
      },
      collapse: () => openSheet('snapToIndex', 0),
      snapToIndex: index => {
        if (index >= 0) openSheet('snapToIndex', index);
        else safeClose();
      },
      snapToPosition: position =>
        openSheet('snapToPosition', position),
      forceClose: safeClose,
    }));

    useEffect(() => {
      if (currentIndex < 0) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        safeClose();
        return true;
      });
      return () => subscription.remove();
    }, [currentIndex, safeClose]);

    // FIX: `onChange` only fires once a transition settles, but
    // `onAnimate` fires the instant a transition begins. When a sheet is
    // opening (toIndex > -1) we want the pointerEvents guard to allow
    // touches immediately rather than waiting for the whole open
    // animation to finish, so tapping the sheet content works right away
    // instead of feeling briefly frozen. When closing, we deliberately
    // still wait for the real onChange(-1) in handleSheetChanges above —
    // cutting off touches too early, before the close animation actually
    // settles, would surface as unexpected block state.
    const handleAnimate = useCallback(
      (fromIndex, toIndex, ...rest) => {
        if (toIndex > -1 && closeRequestedRef.current) {
          // sheet is trying to reopen after a close request (keyboard restore)
          requestAnimationFrame(() => bottomSheetRef.current?.forceClose?.());
          return;
        }
        if (toIndex > -1) {
          setCurrentIndex(toIndex);
        }
        onAnimate?.(fromIndex, toIndex, ...rest);
      },
      [onAnimate],
    );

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
          pressBehavior={backdropbehavior === 'close' ? 'none' : backdropbehavior}
          style={[props.style, styles.backdrop]}
        >
          {backdropbehavior === 'close' && (
            <Pressable
              style={StyleSheet.absoluteFillObject}
              onPress={() => {
                if (keepKeyboardOnScroll && Keyboard.isVisible()) Keyboard.dismiss();
                else safeClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Close sheet"
            />
          )}
        </BottomSheetBackdrop>
      ),
      [backdropbehavior, safeClose, keepKeyboardOnScroll],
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
    }, [showHeader, headerComponent, title, subtitle, showCloseButton, theme, safeClose]);

    // Custom footer component
    const renderFooter = useCallback(
      props => {
        if (!showFooter && !footerComponent) return null;
        return (
          <BottomSheetFooter {...props} bottomInset={0}>
            <View
              onLayout={event => setFooterHeight(event.nativeEvent.layout.height)}
              style={[
                styles.footer,
                {
                  paddingBottom: insets.bottom,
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
    // the double-header bug that existed in a previous version.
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
          if (keepKeyboardOnScroll) {
            return (
              <>
                {renderHeader()}
                <KeyboardSheetScroll
                  nativeFormScroll={nativeFormScroll}
                  active={currentIndex >= 0}
                  style={baseStyle}
                  bottomInset={insets.bottom}
                  footerHeight={showFooter || footerComponent ? footerHeight : 0}
                >
                  {children}
                </KeyboardSheetScroll>
              </>
            );
          }
          return (
            <>
              {renderHeader()}
              <BottomSheetScrollView
                nestedScrollEnabled
                style={baseStyle}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerStyle={{
                  paddingBottom: showFooter || footerComponent
                    ? footerHeight + 16
                    : insets.bottom + 16,
                }}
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
                style={{ flex: 1 }}
                nestedScrollEnabled
                keyboardDismissMode="on-drag"
                data={data}
                renderItem={renderItem}
                keyExtractor={keyExtractor}
                ListHeaderComponent={listHeaderComponent}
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
      nativeFormScroll,
      keepKeyboardOnScroll,
      currentIndex,
      children,
      data,
      renderItem,
      keyExtractor,
      listHeaderComponent,
      sections,
      renderSectionHeader,
      theme,
      contentContainerStyle,
      renderHeader,
      showFooter,
      footerComponent,
      footerHeight,
      insets.bottom,
    ]);

    // Handle sheet index changes
    const handleSheetChanges = useCallback(
      index => {
        // FIX: keep the JS-tracked index (used for the pointerEvents
        // guard below) in sync. This must happen for every change, not
        // just on close, so the wrapper opens up touch handling again
        // immediately when a sheet starts expanding.
        if (index >= 0 && closeRequestedRef.current) return;
        setCurrentIndex(index);
        if (index === -1 && unmountOnClose) {
          closeRequestedRef.current = true;
          setMounted(false);
          if (exclusiveGroup?.current?.owner === bottomSheetRef) exclusiveGroup.current = null;
        }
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
      [onChange, unmountOnClose, exclusiveGroup],
    );

    // FIX: pointerEvents is forced from JS state (currentIndex), NOT from
    // Reanimated's internal animated value. "none" while fully closed
    // means this entire subtree — including a backdrop stuck invisible
    // with stale animated pointerEvents — is completely inert and cannot
    // intercept a single touch. "box-none" while open/opening lets touches
    // reach the sheet/backdrop/content normally (and pass through anywhere
    // they don't handle it), matching default behavior. Because this View
    // is position:absolute + inset:0, it takes no layout space, so having
    // several of these as siblings (one per sheet) doesn't disturb the
    // screen's normal flex layout the way a plain `flex:1` wrapper would.
    if (!mounted) return null;
    return (
      <SearchVisibilityContext.Provider value={currentIndex >= 0}>
      <View
        pointerEvents={currentIndex <= -1 ? 'none' : 'box-none'}
        style={StyleSheet.absoluteFillObject}
      >
        <BottomSheet
          key={sheetGeneration}
          ref={bottomSheetRef}
          index={mountIndex}
          snapPoints={memoizedSnapPoints}
          enablePanDownToClose={enablePanDownToClose}
          enableDynamicSizing={enableDynamicSizing}
          enableDismissOnClose={enableDismissOnClose}
          enableBlurKeyboardOnGesture={!keepKeyboardOnScroll}
          keyboardBehavior={keyboardBehavior}
          keyboardBlurBehavior={keyboardBlurBehavior}
          // Was hardcoded to "adjustResize", which silently ignored the
          // android_keyboardInputMode prop/default above and fought with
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
          onAnimate={handleAnimate}
          style={[styles.container, containerStyle]}
          {...restProps}
        >
          {/* renderContent() owns ALL header rendering for every contentType.
              Do NOT add renderHeader() here — it causes a double header render. */}
          {dismissKeyboardOnOutsideTap ? (
            <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
              <View style={{ flex: 1 }} accessible={false}>
                {renderContent()}
              </View>
            </TouchableWithoutFeedback>
          ) : renderContent()}
        </BottomSheet>
      </View>
      </SearchVisibilityContext.Provider>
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

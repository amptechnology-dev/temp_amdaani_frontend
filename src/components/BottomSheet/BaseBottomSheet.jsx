import React, {
  forwardRef,
  useCallback,
  useMemo,
  useImperativeHandle,
  useRef,
  useEffect,
  useState,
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

    // Guards against overlapping close attempts (e.g. user taps the
    // close button twice quickly, or close() is called again while a
    // previous close is still resolving its keyboard teardown).
    const closingRef = useRef(false);

    // FIX: tracks whether this component instance is still mounted so
    // that async callbacks (keyboard listener, fallback timer, blur
    // lookups) never try to touch a torn-down bottom sheet ref. Previously
    // there was no unmount guard at all — if the screen was left (e.g. the
    // user navigated back) while safeClose()'s 250ms fallback timer or its
    // keyboardDidHide listener was still pending, the callback would still
    // fire and call bottomSheetRef.current?.close() on a ref that may be
    // in an inconsistent state, and the keyboard listener itself was never
    // guaranteed to be removed if unmount happened before finish() ran.
    const isMountedRef = useRef(true);

    // FIX: track the pending fallback timer / keyboard subscription so
    // they can always be cleared, both by finish() and on unmount.
    const fallbackTimerRef = useRef(null);
    const hideSubRef = useRef(null);

    // ── FIX: "can't touch anything" freeze ──────────────────────────────
    // Root cause: gorhom's BottomSheetBackdrop drives its pointerEvents
    // off a Reanimated *animated* value tied to the sheet's open/close
    // animation. If that animation is ever interrupted — a fast tap, the
    // app backgrounding mid-close, a dropped frame on a slow device, two
    // sheets transitioning at once — the backdrop's opacity can settle at
    // 0 (invisible) while pointerEvents never gets reset off "auto". The
    // result is an invisible, full-screen, touch-eating layer with no
    // visual sign anything is wrong — exactly "UI looks fine, nothing is
    // tappable." Because this screen mounts many sheets at once, a single
    // stuck one blocks the whole screen.
    //
    // Fix: track the sheet's index in plain React state (updated
    // synchronously from the onChange callback below, NOT from the
    // Reanimated animated value), and use it to force pointerEvents on an
    // outer wrapper View. This is independent of whatever the internal
    // animation is doing, so even if the animated pointerEvents gets
    // stuck "on", this outer layer guarantees a fully-closed sheet (index
    // -1) can never intercept touches.
    const [currentIndex, setCurrentIndex] = useState(initialSnapIndex);

    useEffect(() => {
      isMountedRef.current = true;
      return () => {
        isMountedRef.current = false;
        if (fallbackTimerRef.current) {
          clearTimeout(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        if (hideSubRef.current) {
          hideSubRef.current.remove();
          hideSubRef.current = null;
        }
        closingRef.current = false;
      };
    }, []);

    // ── FIX: safeClose no longer risks a blocking wait on an unreliable
    // Keyboard.isVisible(). Some Android OEM keyboards report stale/incorrect
    // visibility, which previously meant the sheet's close() call could sit
    // idle for up to 400ms waiting on a 'keyboardDidHide' event that might
    // already have fired (or never arrive as expected) — this is what
    // produced the "shrunk modal" / frozen-looking glitch.
    //
    // Now:
    //  - There is a single idempotent `finish()` guarded by both a local
    //    `done` flag and the shared `closingRef`, so overlapping calls
    //    can't double-trigger close().
    //  - The fallback timeout is shortened to 250ms (long enough for the
    //    keyboard-hide animation to complete on virtually all devices,
    //    short enough that a stale isVisible() no longer feels like a freeze).
    //  - close() (animated) is used instead of forceClose() (instant), which
    //    composes correctly with gorhom's own keyboard-interactive animation.
    //  - Every listener/timer is tracked in a ref so it can be torn down
    //    from the unmount effect above, not just from inside finish().
    //  - doClose() (and everything upstream of it) checks isMountedRef
    //    before touching bottomSheetRef, so a late-firing callback after
    //    unmount is a safe no-op instead of a stray call into a dead ref.
    const safeClose = useCallback(() => {
      if (closingRef.current) return;
      closingRef.current = true;

      const doClose = () => {
        if (isMountedRef.current) {
          bottomSheetRef.current?.close?.();
        }
        closingRef.current = false;
      };

      let keyboardWasVisible = false;
      try {
        keyboardWasVisible = !!Keyboard.isVisible?.();
      } catch (e) {
        keyboardWasVisible = false;
      }

      if (!keyboardWasVisible) {
        doClose();
        return;
      }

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
        if (hideSubRef.current) {
          hideSubRef.current.remove();
          hideSubRef.current = null;
        }
        if (fallbackTimerRef.current) {
          clearTimeout(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        doClose();
      };

      hideSubRef.current = Keyboard.addListener('keyboardDidHide', finish);
      Keyboard.dismiss();

      // Shortened fallback — only runs if keyboardDidHide never fires
      // (e.g. keyboard was already closing, or the event is dropped, or
      // isVisible() was stale). 250ms is enough to feel instant rather
      // than like a freeze, while still covering the real animation case.
      fallbackTimerRef.current = setTimeout(finish, 250);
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
      forceClose: () => {
        closingRef.current = false;
        bottomSheetRef.current?.forceClose?.();
      },
    }));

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
        // FIX: keep the JS-tracked index (used for the pointerEvents
        // guard below) in sync. This must happen for every change, not
        // just on close, so the wrapper opens up touch handling again
        // immediately when a sheet starts expanding.
        setCurrentIndex(index);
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
    return (
      <View
        pointerEvents={currentIndex <= -1 ? 'none' : 'box-none'}
        style={StyleSheet.absoluteFillObject}
      >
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
          {renderContent()}
        </BottomSheet>
      </View>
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

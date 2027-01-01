import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StatusBar, TextInput, View } from 'react-native';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';

import StockFormContent from './StockFormContent';

export default function KeyboardSheetScroll({
  active,
  style,
  bottomInset,
  nativeFormScroll = false,
  footerHeight = 0,
  children,
}) {
  const FormScroll = nativeFormScroll ? ScrollView : BottomSheetScrollView;
  const viewport = useRef(null);
  const scroll = useRef(null);
  const offset = useRef(0);
  const [keyboardTop, setKeyboardTop] = useState(null);
  const [overlap, setOverlap] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    if (!active) {
      setKeyboardTop(null);
      return;
    }
    const shown = Keyboard.addListener('keyboardDidShow', event => {
      // Android measureInWindow subtracts the visible window's top inset.
      // Keyboard screenY is relative to the full display.
      const topInset = Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0;
      setKeyboardTop(event.endCoordinates.screenY - topInset);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboardTop(null),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [active]);

  // Measure the unmodified viewport so an Android resize and an overlay
  // keyboard don't both subtract the keyboard height.
  const measure = useCallback(() => {
    const version = ++generation.current;
    if (keyboardTop == null) {
      setOverlap(0);
      return;
    }
    viewport.current?.measureInWindow((x, top, width, height) => {
      if (!viewport.current || version !== generation.current || !height) return;
      const covered = Math.max(0, Math.min(height, top + height - keyboardTop));
      setOverlap(covered);
      const input = TextInput.State.currentlyFocusedInput();
      input?.measureInWindow((left, y, w, h) => {
        if (version !== generation.current || !h) return;
        // The keyboard can cover the fixed footer. Reserve their shared area once.
        const bottom = top + height - Math.max(covered, footerHeight);
        const delta = y < top ? y - top : Math.max(0, y + h - bottom);
        if (Math.abs(delta) >= 1) {
          const target = Math.max(0, offset.current + delta);
          requestAnimationFrame(() => {
            if (version === generation.current && input === TextInput.State.currentlyFocusedInput())
              scroll.current?.scrollTo({ y: target, animated: true });
          });
        }
      });
    });
  }, [keyboardTop, footerHeight]);

  // Combine focus and layout events into one measurement per frame.
  const frame = useRef(null);
  const scheduleMeasure = useCallback(() => {
    generation.current += 1;
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      measure();
    });
  }, [measure]);

  useEffect(() => {
    scheduleMeasure();
    // Measure again after the sheet has finished moving up.
    const timer = setTimeout(scheduleMeasure, 350);
    return () => {
      clearTimeout(timer);
      generation.current += 1;
      if (frame.current != null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [scheduleMeasure]);

  return (
    <View
      style={styles.viewport}
      collapsable={false}
      ref={viewport}
      onLayout={scheduleMeasure}
      onFocus={scheduleMeasure}
    >
      <FormScroll
        ref={scroll}
        style={[
          style,
          { marginBottom: Math.max(overlap, footerHeight) },
        ]}
        contentContainerStyle={{
          paddingBottom: keyboardTop != null ? 0 : footerHeight ? 24 : bottomInset + 16,
        }}
        keyboardDismissMode="none"
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        onScrollBeginDrag={() => {
          generation.current += 1;
          if (frame.current != null) cancelAnimationFrame(frame.current);
          frame.current = null;
        }}
        onScroll={event => {
          offset.current = event.nativeEvent.contentOffset.y;
        }}
      >
        <StockFormContent collapsable={false}>{children}</StockFormContent>
      </FormScroll>
    </View>
  );
}

const styles = {
  viewport: { flex: 1 },
};

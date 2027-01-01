import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth, permissions } from '../context/AuthContext';
import { Targets } from './TourTarget';

const ActiveTab = React.createContext(null);
const launchId = String(Date.now());
const Session = React.createContext(null);

const TOUR_KEY = '@amdaani/startup-tour-shown';

// Claim once per installation, before showing even the skippable loading overlay.
async function claimTour() {
  try {
    if (await AsyncStorage.getItem(TOUR_KEY)) return false;
    await AsyncStorage.setItem(TOUR_KEY, '1');
    return true;
  } catch {
    // Avoid replaying the tour if the installation marker cannot be checked.
    return false;
  }
}

export function StartupTourProvider({ children }) {
  const session = useRef({ expected: 'Dashboard', started: false }).current;
  return <Session.Provider value={session}>{children}</Session.Provider>;
}
const labels = {
  Dashboard: 'Dashboard',
  Item: 'Items',
  Invoice: 'Invoices',
  Menu: 'Menu',
  Purchase: 'Purchase',
  NewSale: 'Sales',
};

export function tourPages({
  hasPermission,
  isPurchaseOrderEnabled,
  planStatus,
}) {
  const pages = ['Dashboard', 'Item', 'Invoice', 'Menu'];
  if (
    isPurchaseOrderEnabled &&
    planStatus === 'active' &&
    hasPermission(permissions.CAN_CREATE_PURCHASES)
  )
    pages.push('Purchase');
  if (hasPermission(permissions.CAN_CREATE_INVOICES)) pages.push('NewSale');
  return pages;
}

function TabScope({ name, navigation, children }) {
  const setTab = useContext(ActiveTab);
  const targets = useRef(new Map()).current;
  const focused = useIsFocused();
  useEffect(() => {
    if (focused && setTab) {
      setTab({ name, targets, navigation });
      return () =>
        setTab(current => (current?.targets === targets ? null : current));
    }
  }, [focused, name, navigation, setTab, targets]);
  return (
    <Targets.Provider value={focused ? targets : null}>
      {children}
    </Targets.Provider>
  );
}

export function tabTourLayout({ route, navigation, children }) {
  return (
    <TabScope name={route.name} navigation={navigation}>
      {children}
    </TabScope>
  );
}

export function visibleSteps(rectangles, frame) {
  const seen = new Set();
  return rectangles
    .flatMap(({ hint, x, y, w, h }) => {
      const left = Math.max(2, x - frame.x - 4);
      const top = Math.max(2, y - frame.y - 4);
      const right = Math.min(frame.w - 2, x - frame.x + w + 4);
      const bottom = Math.min(frame.h - 2, y - frame.y + h + 4);
      if (
        !(
          w > 0 &&
          h > 0 &&
          right - left >= w * 0.6 &&
          bottom - top >= Math.min(h * 0.6, 100)
        )
      )
        return [];
      return [{ hint, left, top, right, bottom }];
    })
    .sort((a, b) => a.top - b.top || a.left - b.left)
    .filter(({ hint }) => {
      if (seen.has(hint)) return false;
      seen.add(hint);
      return true;
    });
}

function measure(node, hint) {
  return new Promise(resolve => {
    if (!node?.measureInWindow) return resolve(null);
    const timer = setTimeout(() => resolve(null), 300);
    node.measureInWindow((x, y, w, h) => {
      clearTimeout(timer);
      resolve({ x, y, w, h, hint });
    });
  });
}

function Guide({ steps, frame, close, page, pages, nextPage, advance }) {
  const [index, setIndex] = useState(0);
  const { top, bottom, left, right, hint } = steps[index];
  const insets = useSafeAreaInsets();
  // Anchor to an edge of the target. For large previews, point inside it.
  const above = top - insets.top > frame.h - bottom - insets.bottom;
  const edge = above ? 'bottom' : 'top';
  const limit = frame.h - (above ? insets.top : insets.bottom) - 8;
  const offset = Math.max(
    0,
    Math.min(above ? frame.h - top : bottom, limit - 210),
  );
  const cardHeight = Math.max(110, limit - offset - 42);
  const fingerX = Math.min(frame.w - 44, Math.max(4, (left + right) / 2 - 20));
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);
  return (
    <View
      style={styles.layer}
      accessibilityViewIsModal
      onStartShouldSetResponder={() => true}
    >
      <View
        style={[styles.shade, { top: 0, height: top, left: 0, right: 0 }]}
      />
      <View
        style={[styles.shade, { top: bottom, bottom: 0, left: 0, right: 0 }]}
      />
      <View
        style={[
          styles.shade,
          { top, height: bottom - top, left: 0, width: left },
        ]}
      />
      <View
        style={[
          styles.shade,
          { top, height: bottom - top, left: right, right: 0 },
        ]}
      />
      <View
        style={[
          styles.ring,
          { top, left, width: right - left, height: bottom - top },
        ]}
      />
      <Text
        accessible={false}
        allowFontScaling={false}
        style={[styles.hand, { left: fingerX, [edge]: offset - 3 }]}
      >
        {above ? '👇' : '👆'}
      </Text>
      <View
        style={[
          styles.card,
          {
            maxHeight: cardHeight,
            [edge]: offset + 42,
          },
        ]}
      >
        <ScrollView key={index} style={{ flexShrink: 1 }}>
          <View style={styles.progressRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.count}>
                {'Page ' + (pages.indexOf(page) + 1) + ' of ' + pages.length}
              </Text>
              <Text style={styles.pageName}>
                {labels[page]} · Tip {index + 1} of {steps.length}
              </Text>
            </View>
            {nextPage && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={'Continue to ' + labels[nextPage]}
                onPress={advance}
                style={styles.shortcut}
              >
                <Text style={styles.link}>{labels[nextPage] + ' →'}</Text>
              </Pressable>
            )}
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.hint}>
            {hint}
          </Text>
        </ScrollView>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={close}
            style={styles.action}
          >
            <Text style={styles.link}>Skip tour</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          {index > 0 && (
            <Pressable
              accessibilityRole="button"
              style={styles.action}
              onPress={() => setIndex(index - 1)}
            >
              <Text style={styles.link}>Back</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            style={[styles.action, styles.primary]}
            onPress={
              index + 1 === steps.length ? advance : () => setIndex(index + 1)
            }
          >
            <Text style={styles.white}>
              {index + 1 === steps.length && !nextPage ? 'Done' : 'Next'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function TourScreen({ name, navigation, children }) {
  const session = useContext(Session);
  const pages = tourPages(useAuth());
  const [tab, setTab] = useState(null);
  const targets = useRef(new Map()).current;
  const root = useRef(null);
  const focused = useIsFocused();
  const [guide, setGuide] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [size, setSize] = useState({ height: 0, width: 0 });

  const main = name === 'MainTabs';
  const page = main ? tab?.name : name;
  const nextPage = pages[pages.indexOf(page) + 1];
  const finish = () => {
    setWaiting(false);
    session.expected = null;
    setGuide(null);
    if (!main) navigation.popTo('MainTabs', { screen: 'Dashboard' });
    else if (page !== 'Dashboard') tab.navigation.navigate('Dashboard');
  };
  function advance() {
    if (session.expected !== page) return;
    if (!nextPage || !pages.includes(page)) return finish();
    session.started = true;
    session.expected = nextPage;
    setGuide(null);
    if (nextPage === 'Purchase' || nextPage === 'NewSale') {
      const params = { startupTour: launchId };
      if (main) navigation.push(nextPage, params);
      else navigation.replace(nextPage, params);
    } else {
      tab.navigation.navigate(nextPage);
    }
  }

  // A delayed page can finish loading after plan or permission changes.
  const advanceRef = useRef(advance);
  useEffect(() => {
    advanceRef.current = advance;
  });

  useEffect(() => {
    if (!focused && session.started && session.expected === 'Dashboard') {
      session.expected = null;
    }
  }, [focused, session]);

  useEffect(() => {
    setWaiting(false);
    setGuide(null);
    if (!session.expected || !focused || !page) return;
    if (page !== session.expected) {
      // A restored screen or a transient startup focus change must not
      // consume the tour before the dashboard is actually visible.
      if (main && session.started) session.expected = null;
      return;
    }
    if (!size.width || !size.height) return;
    let cancelled = false;
    let attempts = 0;
    let timer;
    async function attempt() {
      const content = [...(main ? tab.targets : targets)];
      const entries = page === 'Dashboard' ? [...content, ...targets] : content;
      const [frame, ...boxes] = await Promise.all([
        measure(root.current),
        ...entries.map(([ref, hint]) => measure(ref.current, hint)),
      ]);
      if (cancelled || session.expected !== page) return;
      const steps = frame ? visibleSteps(boxes.filter(Boolean), frame) : [];
      const dashboardReady =
        page !== 'Dashboard' ||
        (frame &&
          visibleSteps(boxes.slice(0, content.length).filter(Boolean), frame)
            .length > 0);
      if (steps.length && (dashboardReady || attempts >= 20)) {
        session.started = true;
        setWaiting(false);
        setGuide({ frame, steps });
      } else if (++attempts < (page === 'Dashboard' ? 40 : 12)) {
        timer = setTimeout(attempt, 500);
      } else {
        setWaiting(false);
        advanceRef.current();
      }
    }
    async function begin() {
      if (page === 'Dashboard') {
        // Share the pending read/write across layout and focus changes.
        session.claim = session.claim || claimTour();
        const allowed = await session.claim;
        if (cancelled || session.expected !== page) return;
        if (!allowed) {
          session.expected = null;
          return;
        }
      }
      setWaiting(true);
      timer = setTimeout(attempt, 650);
    }
    begin();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    focused,
    main,
    navigation,
    page,
    tab,
    targets,
    size.height,
    size.width,
    session,
  ]);

  return (
    <Targets.Provider value={targets}>
      <View
        style={{ flex: 1 }}
        ref={root}
        collapsable={false}
        onLayout={e => setSize(e.nativeEvent.layout)}
      >
        <View
          style={{ flex: 1 }}
          pointerEvents={waiting || guide ? 'none' : 'auto'}
          importantForAccessibility={
            waiting || guide ? 'no-hide-descendants' : 'auto'
          }
          accessibilityElementsHidden={waiting || !!guide}
        >
          <ActiveTab.Provider value={setTab}>{children}</ActiveTab.Provider>
        </View>
        {focused && waiting && page && (
          <View style={[styles.layer, styles.waiting]}>
            <Text style={styles.white}>Loading {labels[page]}…</Text>
            <Pressable
              accessibilityRole="button"
              style={styles.action}
              onPress={finish}
            >
              <Text style={styles.white}>Skip tour</Text>
            </Pressable>
          </View>
        )}
        {focused && guide && (
          <Guide
            {...guide}
            page={page}
            pages={pages}
            nextPage={nextPage}
            advance={advance}
            close={finish}
          />
        )}
      </View>
    </Targets.Provider>
  );
}

export function tourLayout({ route, navigation, children }) {
  const editor =
    ['Purchase', 'NewSale'].includes(route.name) &&
    route.params?.startupTour === launchId;
  if (route.name !== 'MainTabs' && !editor) return children;
  return (
    <TourScreen name={route.name} navigation={navigation}>
      {children}
    </TourScreen>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFillObject, zIndex: 9999, elevation: 30 },
  waiting: {
    backgroundColor: 'rgba(6,18,38,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shade: { position: 'absolute', backgroundColor: 'rgba(6,18,38,0.72)' },
  ring: {
    position: 'absolute',
    borderWidth: 3,
    borderRadius: 10,
    borderColor: '#5eead4',
  },
  hand: {
    position: 'absolute',
    fontSize: 34,
    lineHeight: 43,
    width: 44,
    textAlign: 'center',
  },
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 18,
    padding: 16,
    backgroundColor: 'white',
  },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pageName: { fontWeight: '700', fontSize: 14, color: '#102338', marginTop: 2 },
  shortcut: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#e6f6f4',
  },
  count: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#0f766e',
  },
  hint: { fontSize: 16, lineHeight: 23, color: '#102338', marginVertical: 8 },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  action: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primary: { backgroundColor: '#0f766e', borderRadius: 12 },
  white: { color: 'white', fontWeight: '700', fontSize: 14 },
  link: { color: '#155e75', fontWeight: '700' },
});

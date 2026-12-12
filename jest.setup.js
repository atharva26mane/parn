/* global jest */
// Test stand-ins for native parts. Reanimated 4's own mock needs native worklets, so tests use
// this small stand-in: values change at once and animations finish straight away.
require('react-native-gesture-handler/jestSetup');

jest.mock('react-native-reanimated', () => {
  const { View, Text, ScrollView } = require('react-native');
  const done = (v, _cfg, cb) => { if (cb) cb(true); return v; };
  const shared = (v) => { const s = { value: v, get: () => s.value, set: (n) => { s.value = typeof n === 'function' ? n(s.value) : n; } }; return s; };
  const layout = { duration: () => layout, delay: () => layout, springify: () => layout };
  return {
    __esModule: true,
    default: { View, Text, ScrollView, createAnimatedComponent: (c) => c },
    createAnimatedComponent: (c) => c,
    useSharedValue: shared,
    useAnimatedStyle: () => ({}),
    useAnimatedProps: () => ({}),
    useDerivedValue: (fn) => ({ value: fn() }),
    withTiming: done,
    withSpring: done,
    withDelay: (_d, v) => v,
    withSequence: (...v) => v[v.length - 1],
    withRepeat: (v) => v,
    cancelAnimation: () => undefined,
    runOnJS: (fn) => fn,
    interpolate: (v) => v,
    interpolateColor: (_v, _i, out) => out[0],
    Extrapolation: { CLAMP: 'clamp' },
    Easing: { bezier: () => (t) => t, linear: (t) => t, out: (f) => f, inOut: (f) => f, cubic: (t) => t },
    useReducedMotion: () => false,
    useEvent: (fn) => fn,
    useHandler: () => ({ context: {}, doDependenciesDiffer: false, useWeb: false }),
    useAnimatedReaction: () => undefined,
    useAnimatedRef: () => ({ current: null }),
    makeMutable: shared,
    measure: () => null,
    isWorkletFunction: () => false,
    FadeIn: layout, FadeOut: layout, FadeInDown: layout, FadeOutDown: layout, FadeInUp: layout, FadeOutUp: layout,
    LinearTransition: layout,
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

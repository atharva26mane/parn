import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { AppToaster } from './toast';

/** Wrap the app once, inside the theme provider and above the navigator. */
export function UiProviders({ children }: { children: ReactNode }) {
  return <GestureHandlerRootView style={{ flex: 1 }}><BottomSheetModalProvider>{children}<AppToaster /></BottomSheetModalProvider></GestureHandlerRootView>;
}

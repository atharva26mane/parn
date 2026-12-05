import { toast, Toaster } from 'sonner-native';
import { useTheme } from '../../theme';

export type ToastKind = 'success' | 'info' | 'warning' | 'error';
/** Bottom toast, 3 seconds. Keep text short and human. Pass already-translated strings. */
export function showToast(kind: ToastKind, message: string, action?: { label: string; onPress: () => void }) {
  const opts = { duration: 3000, ...(action ? { action: { label: action.label, onClick: action.onPress } } : {}) };
  if (kind === 'success') toast.success(message, opts);
  else if (kind === 'warning') toast.warning(message, opts);
  else if (kind === 'error') toast.error(message, opts);
  else toast(message, opts);
}
export function AppToaster() {
  const { colors, radius } = useTheme();
  return <Toaster position="bottom-center" offset={90} visibleToasts={2} toastOptions={{ style: { backgroundColor: colors.text, borderRadius: radius.md, borderWidth: 0 }, titleStyle: { color: colors.background }, }} />;
}

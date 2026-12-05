import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetView, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { useTheme } from '../../theme';

type Props = { visible: boolean; onClose: () => void; children: ReactNode; accessibilityLabel: string };
/** Draggable bottom sheet (28 radius, grab handle). Needs <UiProviders> at the app root. */
export function BottomSheet({ visible, onClose, children, accessibilityLabel }: Props) {
  const { colors, radius } = useTheme();
  const ref = useRef<BottomSheetModal>(null);
  useEffect(() => { if (visible) ref.current?.present(); else ref.current?.dismiss(); }, [visible]);
  const backdrop = useCallback((p: BottomSheetBackdropProps) => <BottomSheetBackdrop {...p} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />, []);
  return (
    <BottomSheetModal ref={ref} enableDynamicSizing onDismiss={onClose} backdropComponent={backdrop} accessibilityLabel={accessibilityLabel} backgroundStyle={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet }} handleIndicatorStyle={{ backgroundColor: colors.border, width: 40 }}>
      <BottomSheetView style={{ paddingHorizontal: 22, paddingBottom: 28 }}>{children}</BottomSheetView>
    </BottomSheetModal>
  );
}

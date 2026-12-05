import { Pressable, View } from 'react-native';
import { Icon, type IconName } from '../../icons';
import { useTheme } from '../../theme';

const FACES: IconName[] = ['faceBad', 'faceLow', 'faceOk', 'faceGood', 'faceGreat'];
type Props = { value: number | null; onChange: (index: number) => void; labels: [string, string, string, string, string] };
/** Five faces, left = worst. `value` is 0-4. Every face has a text label for screen readers. */
export function FacesRow({ value, onChange, labels }: Props) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {FACES.map((face, i) => {
        const selected = value === i;
        return (
          <Pressable key={face + i} accessibilityRole="radio" accessibilityLabel={labels[i]} accessibilityState={{ selected }} onPress={() => onChange(i)} style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.primarySoft : 'transparent', borderWidth: selected ? 2 : 0, borderColor: colors.primary }}>
            <Icon name={face} size={selected ? 36 : 30} color={selected ? colors.primary : colors.muted} filled={selected} />
          </Pressable>
        );
      })}
    </View>
  );
}
/** Stored 0-10 as whole numbers (the database holds integers): faces map to 0, 2, 5, 8, 10. */
const SCORES = [0, 2, 5, 8, 10] as const;
export const faceToScore = (index: number): number => SCORES[Math.max(0, Math.min(4, index))];
export const scoreToFace = (score: number): number => Math.max(0, Math.min(4, Math.round(score / 2.5)));

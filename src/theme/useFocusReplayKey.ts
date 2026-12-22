import { useContext, useEffect, useRef, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';

/**
 * A number that goes up each time this screen comes back into focus (not on its first focus).
 * Use it in the `key` of the cards that play a page enter, so the rise replays on every visit like
 * Daily Log Next's hx-anim (tabs stay mounted, so `entering` alone plays only once).
 * Outside a navigator it stays 0.
 */
export function useFocusReplayKey(): number {
  const navigation = useContext(NavigationContext);
  const [key, setKey] = useState(0);
  const seen = useRef(false);
  useEffect(() => {
    if (!navigation) return;
    seen.current = navigation.isFocused();
    return navigation.addListener('focus', () => {
      if (!seen.current) { seen.current = true; return; }
      setKey((k) => k + 1);
    });
  }, [navigation]);
  return key;
}

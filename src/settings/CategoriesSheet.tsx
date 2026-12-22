// Settings > Categories, as in Daily Log Next's categories sheet: rename any category, hide the ones you do not use
// (water is always on), delete your own, and add your own with a name, words and a colour. Kept on this phone.
import { useState } from 'react';
import { Alert as RNAlert, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, Button, Glyph, IconButton, Icons, KitText, SettingsGroup, Switch, Tappable, TextField, useToast } from '../components/kit';
import { haptic } from '../lib/haptics';
import { categoryColor, type Category } from '../logic/categories';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { addCat, CAT_NAME_MAX, CUSTOM_COLORS, deleteCat, renameCat, setCatHidden, useCategories } from './categories';

type Props = { visible: boolean; userId: string; onClose: () => void };

/** A category's name: your own, or the built-in one in your language (as Add entry shows it). */
const catName = (t: (k: string) => string, c: Category) => c.name ?? t(`categories.${c.id}.name`);

export function CategoriesSheet({ visible, userId, onClose }: Props) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('settingsPage.cats.title')} testID="cats-sheet" toasts>
      {visible ? <Body userId={userId} /> : null}
    </BottomSheet>
  );
}

function Body({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const cats = useCategories(userId);
  const [name, setName] = useState('');
  const [words, setWords] = useState('');
  const [pick, setPick] = useState(CUSTOM_COLORS[0]);
  const list = cats.state.categories;

  function add() {
    const r = addCat(cats.prefs, name, words, pick, list.map((c) => catName(t, c)));
    if (!r.ok) {
      haptic.warn();
      toast({ message: t(`settingsPage.cats.${r.reason}`), kind: 'warning' });
      return;
    }
    haptic.success();
    setName('');
    setWords('');
    void cats.save(r.prefs);
    toast({ message: t('settingsPage.cats.added', { name: r.name }), kind: 'success' });
  }

  function remove(c: Category) {
    const shown = catName(t, c);
    RNAlert.alert(t('settingsPage.cats.deleteTitle', { name: shown }), t('settingsPage.cats.deleteText'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settingsPage.cats.delete'), style: 'destructive', onPress: () => void cats.save(deleteCat(cats.prefs, c.id)) },
    ]);
  }

  return (
    <View style={styles.body}>
      <KitText size="label" tone="text2">{t('settingsPage.cats.intro')}</KitText>
      <SettingsGroup testID="cats-list" lineInset="text" style={styles.flush}>
        {list.map((c) => (
          <CatRow key={`${c.id}:${c.name ?? ''}`} c={c} color={categoryColor(cats.state, c.id)} onRename={(v) => void cats.save(renameCat(cats.prefs, c.id, v))} onShow={(on) => void cats.save(setCatHidden(cats.prefs, c.id, on))} onDelete={() => remove(c)} />
        ))}
      </SettingsGroup>
      <View style={styles.add}>
        <KitText size="label" role="bodyBold" tone="text2" header style={styles.h3}>{t('settingsPage.cats.addTitle')}</KitText>
        <TextField label={t('settingsPage.cats.name')} value={name} onChangeText={setName} placeholder={t('settingsPage.cats.namePlaceholder')} maxLength={CAT_NAME_MAX} testID="cat-new-name" />
        <TextField label={t('settingsPage.cats.words')} value={words} onChangeText={setWords} placeholder={t('settingsPage.cats.wordsPlaceholder')} testID="cat-new-words" />
        <Swatches value={pick} onChange={setPick} />
        <Button full icon={Icons.Plus} label={t('settingsPage.cats.add')} onPress={add} testID="cat-add" />
      </View>
    </View>
  );
}

function CatRow({ c, color, onRename, onShow, onDelete }: { c: Category; color: string; onRename: (v: string) => void; onShow: (on: boolean) => void; onDelete: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const shown = catName(t, c);
  const [draft, setDraft] = useState(c.name ?? '');
  const [focused, setFocused] = useState(false);
  const done = () => { if (draft.trim() !== (c.name ?? '')) onRename(draft); };
  return (
    <View style={styles.row} testID={`cat-${c.id}`}>
      <View style={[styles.dot, { backgroundColor: color, borderRadius: radius.pill }]} />
      <TextInput
        testID={`cat-name-${c.id}`}
        accessibilityLabel={t('settingsPage.cats.nameOf', { name: shown })}
        value={draft}
        onChangeText={setDraft}
        placeholder={catName(t, { ...c, name: null })}
        placeholderTextColor={colors.text3}
        maxLength={CAT_NAME_MAX}
        autoComplete="off"
        returnKeyType="done"
        onSubmitEditing={done}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); done(); }}
        style={[theme.text('body'), styles.input, c.hidden ? styles.off : null, { color: colors.text, backgroundColor: focused ? colors.surface : 'transparent', paddingLeft: focused ? 12 : 0, borderColor: focused ? colors.accent : 'transparent', borderRadius: radius.input, minHeight: size.control }]}
      />
      {c.custom ? <IconButton icon={Icons.Trash} variant="plain" hapticKind="warn" label={t('settingsPage.cats.deleteOne', { name: shown })} onPress={onDelete} testID={`cat-delete-${c.id}`} /> : null}
      {c.id === 'water' ? (
        <KitText size="caption" tone="text3">{t('settingsPage.cats.alwaysOn')}</KitText>
      ) : (
        <Switch label={t('settingsPage.cats.show', { name: shown })} value={!c.hidden} onChange={onShow} testID={`cat-show-${c.id}`} />
      )}
    </View>
  );
}

/** The colour choice: a round swatch for each colour; the picked one has a tick, so it is not shown by colour alone. */
function Swatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={t('settingsPage.cats.colour')}>
      {CUSTOM_COLORS.map((c, i) => {
        const on = c === value;
        return (
          <Tappable key={c} role="radio" state={{ checked: on }} label={t('settingsPage.cats.colourN', { n: i + 1 })} hapticKind="tick" onPress={() => onChange(c)} style={[styles.swatch, { backgroundColor: c, borderRadius: radius.pill, borderColor: on ? colors.text : 'transparent' }]} testID={`cat-colour-${i}`}>
            {on ? <View style={[styles.tick, { backgroundColor: colors.surface, borderRadius: radius.pill }]}><Glyph name="check" size={14} color={colors.text} /></View> : null}
          </Tappable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingBottom: 8 },
  // Daily Log Next's .r4-cat: 56 tall, 12 between parts, a 16 px colour dot, a full-width line between rows.
  row: { minHeight: size.rowMin, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16 },
  flush: { marginBottom: 0 },
  h3: { marginHorizontal: 16 },
  // Daily Log Next dims only a hidden category's name (0.55), not its switch.
  off: { opacity: 0.55 },
  dot: { width: 16, height: 16 },
  input: { flex: 1, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  add: { gap: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tick: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: size.tap, height: size.tap, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
});

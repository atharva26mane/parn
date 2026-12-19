// The + sheet's Quick tiles (Daily Log Next features/add/QuickTiles, PR 36): the tiles the user picked, in their
// order; the rest under a "More" row. Edit picks the tiles and their order (kept on the phone, per user).
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getDb } from '../db';
import { Button, Icons, IconButton, KitText, Switch, Tappable, TileGrid, type Tile } from '../components/kit';
import { useTheme } from '../theme';
import { size } from '../theme/tokens';
import { isDefaultPlus, loadPlusLayout, movePlusTile, plusLayout, plusSplit, savePlusLayout, showPlusTile, type PlusLayout, type PlusTileId } from './tiles';

export function QuickTiles({ userId, tiles }: { userId: string; tiles: Partial<Record<PlusTileId, Tile>> }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [layout, setLayout] = useState<PlusLayout>(() => plusLayout(null));
  const [editing, setEditing] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    let live = true;
    void getDb().then((db) => loadPlusLayout(db, userId)).then((l) => { if (live) setLayout(l); }).catch(() => undefined);
    return () => { live = false; };
  }, [userId]);

  const save = (l: PlusLayout) => {
    setLayout(l);
    void getDb().then((db) => savePlusLayout(db, userId, l)).catch(() => undefined);
  };

  // Tiles with nothing to open here (for example To-do outside the app's tabs) are left out.
  const has = (id: PlusTileId) => !!tiles[id];
  const order = layout.order.filter(has);
  const { grid, more } = plusSplit({ order, shown: layout.shown.filter(has) });
  const pick = (ids: PlusTileId[]) => ids.map((id) => tiles[id] as Tile);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <KitText size="label" role="bodyBold" tone="text2" header>{t('add.quick')}</KitText>
        <Button small variant="ghost" icon={editing ? Icons.Check : Icons.PencilSimple} label={t(editing ? 'add.tiles.done' : 'add.tiles.edit')} onPress={() => setEditing(!editing)} testID="add-tiles-edit" />
      </View>
      {editing ? (
        <View style={styles.wrap} testID="add-tiles-list">
          <KitText size="label" tone="text2">{t('add.tiles.hint')}</KitText>
          {order.map((id, i) => {
            const label = (tiles[id] as Tile).label;
            const IconC = (tiles[id] as Tile).icon;
            return (
              <View key={id} style={[styles.row, { borderColor: colors.line, borderRadius: radius.card }]} testID={`add-tiles-row-${id}`}>
                <IconC size={size.iconSm} color={colors[(tiles[id] as Tile).color ?? 'accent']} />
                <KitText role="bodySemi" style={styles.grow}>{label}</KitText>
                <IconButton variant="plain" icon={Icons.ArrowUp} label={t('add.tiles.up', { name: label })} disabled={i === 0} onPress={() => save(movePlusTile(layout, id, -1))} testID={`add-tiles-up-${id}`} />
                <IconButton variant="plain" icon={Icons.ArrowDown} label={t('add.tiles.down', { name: label })} disabled={i === order.length - 1} onPress={() => save(movePlusTile(layout, id, 1))} testID={`add-tiles-down-${id}`} />
                <Switch label={t('add.tiles.show', { name: label })} value={layout.shown.includes(id)} onChange={(on) => save(showPlusTile(layout, id, on))} testID={`add-tiles-show-${id}`} />
              </View>
            );
          })}
          <View style={styles.start}>
            <Button small variant="ghost" icon={Icons.Undo} label={t('add.tiles.reset')} disabled={isDefaultPlus(layout)} onPress={() => save(plusLayout(null))} testID="add-tiles-reset" />
          </View>
        </View>
      ) : (
        <>
          {grid.length ? <TileGrid tiles={pick(grid)} /> : null}
          {more.length ? (
            <Tappable
              label={t('add.tiles.more')}
              state={{ expanded: moreOpen }}
              onPress={() => setMoreOpen(!moreOpen)}
              style={[styles.row, { borderColor: colors.line, borderRadius: radius.card }]}
              testID="add-tiles-more"
            >
              <KitText role="bodySemi">{t('add.tiles.more')}</KitText>
              <KitText size="label" tone="text2" numberOfLines={1} style={styles.grow}>{pick(more).map((x) => x.label).join(', ')}</KitText>
              <Icons.CaretDown size={size.iconSm} color={colors.text3} />
            </Tappable>
          ) : null}
          {moreOpen && more.length ? <TileGrid tiles={pick(more)} /> : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  grow: { flex: 1 },
  start: { alignItems: 'flex-start' },
});

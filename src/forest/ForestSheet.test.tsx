import { fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import '../i18n';
import { ToastProvider } from '../components/kit';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { runBadges, savedBadges } from './badges';
import { ForestSheet } from './ForestSheet';
import { sceneXml } from './scene';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
let mockDb: Db;
jest.mock('../db', () => ({ getDb: async () => mockDb }));

const U = 'u1';
const TODAY = '2026-12-18';
const at = (key: string) => new Date(`${key}T15:00:00+05:30`).toISOString();
async function water(db: Db, key: string, ml: number) {
  await db.run("INSERT INTO water_logs (id, user_id, drink_type, amount_ml, logged_at, created_at, updated_at) VALUES (?, ?, 'water', ?, ?, 't', 't')", [`w-${key}`, U, ml, at(key)]);
}

beforeEach(async () => {
  mockDb = await createTestDb();
});

describe('badges', () => {
  it('earns First Log and a 7-day streak from Parn records, and says so only once', async () => {
    for (let d = 12; d <= 18; d++) await water(mockDb, `2026-12-${d}`, 2600);
    const now = new Date(at(TODAY));
    const first = await runBadges(mockDb, U, now);
    expect(Object.keys(first.badges).sort()).toEqual(['first', 'streak7']);
    expect(first.earned).toEqual(['streak7']);
    const again = await runBadges(mockDb, U, now);
    expect(again.earned).toEqual([]);
    expect((await savedBadges(mockDb, U)).streak7?.on).toBe(TODAY);
  });
});

describe('your forest', () => {
  it('shows trees, streaks and badges, and tells about a day you tap', async () => {
    await water(mockDb, '2026-12-16', 2600);
    await water(mockDb, '2026-12-17', 1600);
    await render(
      <GestureHandlerRootView>
        <MotionProvider enabled={false}>
          <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>
            <ToastProvider><ForestSheet visible onClose={jest.fn()} userId={U} today={TODAY} /></ToastProvider>
          </ThemeProvider>
        </MotionProvider>
      </GestureHandlerRootView>,
    );
    expect(await screen.findByTestId('forest-scene')).toBeTruthy();
    expect(screen.getByText('tree')).toBeTruthy();
    expect(screen.getByTestId('forest-badge-first-on')).toBeTruthy();
    expect(screen.getByTestId('forest-badge-streak7')).toBeTruthy();
    // As in Daily Log Next: the hint alone on the card; screen readers also hear that it is not earned yet.
    expect(screen.getByText('7 goal days in a row')).toBeTruthy();
    expect(screen.getByLabelText('7-Day Streak: Not earned yet. 7 goal days in a row')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('forest-day-2026-12-16'));
    expect(screen.getByText(/2,600 ml\. Goal reached, a tree grew\./)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('forest-day-2026-12-17'));
    expect(screen.getByText(/1,600 ml\. Close, a young tree\./)).toBeTruthy();
    expect(screen.queryByTestId('forest-day-2026-12-19')).toBeNull();
  });

  it('rings the day you picked in the picture', () => {
    const cells = [{ key: '2026-12-18', kind: { k: 'tree' as const, ml: 2600 }, x: 100, y: 200, scale: 1, label: '', seed: 0.3 }];
    expect(sceneXml(cells, '2026-12-18')).toContain('<ellipse');
    expect(sceneXml(cells, '2026-12-17')).not.toContain('<ellipse');
  });
});

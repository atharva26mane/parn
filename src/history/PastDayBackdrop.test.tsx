import { render, screen } from '@testing-library/react-native';
import { PastDayBackdrop, pageEnd, pageMinHeight, sceneGap, treeSize } from './PastDayBackdrop';

/** The backdrop is hidden from screen readers, so tests look at hidden parts too. */
const H = { includeHiddenElements: true };
const base = { width: 400, treeBottom: 700, ground: '#ffffff', animate: true } as const;

describe('past-day backdrop (Daily Log Next past-day page)', () => {
  it('draws the Forest sky and tree, with the weather layers when the weather sky is on', async () => {
    await render(<PastDayBackdrop {...base} name="forest" kind="rain" />);
    expect(screen.getByTestId('past-backdrop-forest', H)).toBeTruthy();
    expect(screen.getByTestId('past-tree', H)).toBeTruthy();
    expect(screen.getByTestId('wx-rain', H)).toBeTruthy();
  });

  it('shows the storm flash only while things move, fog as a veil, and nothing for a clear sky', async () => {
    const { rerender } = await render(<PastDayBackdrop {...base} name="forest" kind="storm" />);
    expect(screen.getByTestId('wx-flash', H)).toBeTruthy();
    await rerender(<PastDayBackdrop {...base} name="forest" kind="storm" animate={false} />);
    expect(screen.queryByTestId('wx-flash', H)).toBeNull();
    await rerender(<PastDayBackdrop {...base} name="forest" kind="fog" />);
    expect(screen.getAllByTestId('wx-fog', H).length).toBeGreaterThan(0);
    await rerender(<PastDayBackdrop {...base} name="forest" kind="clear" />);
    expect(screen.queryByTestId('wx-clear', H)).toBeNull();
    await rerender(<PastDayBackdrop {...base} name="forest" kind={null} />);
    expect(screen.queryByTestId('wx-rain', H)).toBeNull();
  });

  it('draws the Himalaya and Volcano pictures', async () => {
    const { rerender } = await render(<PastDayBackdrop {...base} name="himalaya" kind={null} />);
    expect(screen.getByTestId('past-backdrop-himalaya', H)).toBeTruthy();
    await rerender(<PastDayBackdrop {...base} name="volcano" kind={null} animate={false} />);
    expect(screen.getByTestId('past-backdrop-volcano', H)).toBeTruthy();
  });

  it('sizes the page so the whole picture shows (DLN min-height and theme-end)', () => {
    expect(treeSize(400)).toEqual({ w: 400, h: 535 });
    expect(treeSize(800).w).toBe(600);
    expect(sceneGap('forest', 400)).toBe(535);
    expect(sceneGap('himalaya', 400)).toBe(370);
    expect(sceneGap('volcano', 400)).toBe(330);
    expect(pageMinHeight('forest', 400)).toBe(0);
    expect(pageMinHeight('volcano', 400)).toBe(2331);
    expect(pageMinHeight('himalaya', 400)).toBe(1725);
    expect(pageEnd('forest', 400)).toBe(0);
    expect(pageEnd('volcano', 400)).toBe(407);
  });
});

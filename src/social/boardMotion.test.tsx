import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { BoardSkeleton, PodRise, RowIn, useCountUp } from './boardMotion';

function Count({ n }: { n: number }) {
  return <Text>{String(useCountUp(n))}</Text>;
}
const wrap = (on: boolean, node: React.ReactNode) => (
  <MotionProvider enabled={on}>
    <ThemeProvider theme={buildTheme({ name: 'forest', dark: false })}>{node}</ThemeProvider>
  </MotionProvider>
);

it('shows the end frame at once without motion', async () => {
  await render(wrap(false, <><Count n={451} /><BoardSkeleton testID="sk" /><RowIn index={3}><Text>row</Text></RowIn><PodRise place={2} height={60}><Text>2</Text></PodRise></>));
  expect(screen.getByText('451')).toBeTruthy();
  expect(screen.getByTestId('sk', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('row')).toBeTruthy();
});

it('draws with motion on too', async () => {
  await render(wrap(true, <><BoardSkeleton testID="sk" /><RowIn index={20}><Text>row</Text></RowIn><PodRise place={1} height={80}><Text>1</Text></PodRise></>));
  expect(screen.getByTestId('sk', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('row')).toBeTruthy();
});

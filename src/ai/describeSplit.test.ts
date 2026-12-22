import type { TFunction } from 'i18next';
import { splitFromTo } from './describe';

const tOf = (tpl: string) => ((_: string, o: { from: string; to: string }) => tpl.replace('{{from}}', o.from).replace('{{to}}', o.to)) as unknown as TFunction;

test('cuts a "from … to …" line into its parts', () => {
  expect(splitFromTo(tOf('Wake-up {{from}} to {{to}}'), 'k', '07:00', '06:30')).toEqual({ before: 'Wake-up ', from: '07:00', to: '06:30', after: '' });
  expect(splitFromTo(tOf('{{from}} ml to {{to}} ml'), 'k', '2000', '2500')).toEqual({ before: '', from: '2000', to: '2500', after: ' ml' });
});

test('gives up when the words put the new value first', () => {
  expect(splitFromTo(tOf('{{to}} (was {{from}})'), 'k', 'a', 'b')).toBeUndefined();
});

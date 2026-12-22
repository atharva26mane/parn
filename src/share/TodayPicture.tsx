// Draws the "Share today" picture (Daily Log Next features/share/drawToday.ts) as an SVG, 1080 x 1350, in the
// current theme: the date, a water ring, three tiles (to-dos, sleep, streak), a row of trees and the app name.
// The same SVG is the preview and, through toDataURL, the PNG that is shared.
import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { Palette } from '../theme/palettes';
import { useTheme } from '../theme/core';
import type { FontRole } from '../theme/tokens';
import { fitSize, groupMl, TODAY_H, TODAY_W, type TodayCard } from './todayCard';
import { dateYear, weekdayLong } from '../history/format';

const W = TODAY_W;
const H = TODAY_H;
const M = 90;
const TREES: [number, number][] = [[90, 150], [170, 110], [250, 170], [820, 130], [900, 180], [985, 120]];

export const TodayPicture = forwardRef<Svg, { card: TodayCard; colors: Palette; width: number }>(function TodayPicture({ card, colors, width }, ref) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  // The app's own font, as DLN draws the picture in the page's font. A custom font carries its weight in its file,
  // so the weight is only set when the phone's own font is used (Hindi and Marathi).
  const font = (role: FontRole, weight: '500' | '600' | '700' | '800') => {
    const family = theme.text('body', role).fontFamily;
    return family ? { fontFamily: family } : { fontWeight: weight };
  };
  const who = card.name ? t('share.who', { name: card.name }) : t('share.myDay');
  const weekday = weekdayLong(i18n.language, card.key);
  const date = dateYear(i18n.language, card.key);
  const water = t('share.ml', { ml: groupMl(card.waterMl) });
  const goal = t('share.of', { ml: groupMl(card.goalMl) });
  const sleep = card.sleep == null ? t('share.noSleep') : t('share.hours', { h: Math.floor(card.sleep), m: String(Math.round((card.sleep % 1) * 60)).padStart(2, '0') });
  const tiles: [string, string][] = [
    [card.todosTotal ? t('share.todos', { done: card.todosDone, total: card.todosTotal }) : t('share.none'), t('share.todosSub')],
    [sleep, t('share.sleepSub')],
    [String(card.streak), t('share.streakSub', { count: card.streak })],
  ];
  const cx = W / 2;
  const cy = 560;
  const R = 200;
  const lw = 42;
  const len = 2 * Math.PI * R;
  const arc = card.pct > 0 ? Math.max(0.02, card.pct) * len : 0;
  const base = H - 150;
  const tw = (W - 2 * M - 2 * 24) / 3;
  const top = 840;

  return (
    <Svg ref={ref} width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} accessibilityLabel={t('share.alt')}>
      <Defs>
        <LinearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.bg} />
          <Stop offset="1" stopColor={colors.surface2} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill="url(#bg)" />
      <Path d={`M0 ${base + 40} Q${W * 0.3} ${base - 30} ${W * 0.55} ${base + 20} Q${W * 0.8} ${base + 60} ${W} ${base - 10} L${W} ${H} L0 ${H} Z`} fill={colors.accentSoft} />
      <G opacity={0.85}>
        {TREES.map(([x, h]) => (
          <G key={x}>
            <Path d={`M${x} ${base + 30 - h} L${x + h * 0.32} ${base + 30} L${x - h * 0.32} ${base + 30} Z`} fill={colors.accent} />
            <Rect x={x - 5} y={base + 30} width={10} height={22} fill={colors.accent} />
          </G>
        ))}
      </G>

      <SvgText x={M} y={150} fill={colors.text2} fontSize={fitSize(who, W - 2 * M, 40)} {...font('bodySemi', '600')}>{who}</SvgText>
      <SvgText x={M} y={240} fill={colors.text} fontSize={fitSize(weekday, W - 2 * M, 96)} {...font('display', '800')}>{weekday}</SvgText>
      <SvgText x={M} y={300} fill={colors.text2} fontSize={fitSize(date, W - 2 * M, 44)} {...font('bodyMedium', '500')}>{date}</SvgText>

      <Circle cx={cx} cy={cy} r={R} stroke={colors.line} strokeWidth={lw} fill="none" />
      {arc > 0 ? (
        <Circle cx={cx} cy={cy} r={R} stroke={colors.catWater} strokeWidth={lw} fill="none" strokeLinecap="round" strokeDasharray={`${arc} ${len}`} transform={`rotate(-90 ${cx} ${cy})`} />
      ) : null}
      <SvgText x={cx} y={cy - 74} fill={colors.text2} fontSize={fitSize(t('share.water'), R * 1.2, 34)} {...font('bodySemi', '600')} textAnchor="middle">{t('share.water')}</SvgText>
      <SvgText x={cx} y={cy + 18} fill={colors.text} fontSize={fitSize(water, R * 1.5, 80)} {...font('display', '800')} textAnchor="middle">{water}</SvgText>
      <SvgText x={cx} y={cy + 76} fill={colors.text2} fontSize={fitSize(goal, R * 1.4, 38)} {...font('bodyMedium', '500')} textAnchor="middle">{goal}</SvgText>

      {tiles.map(([big, small], i) => {
        const x = M + i * (tw + 24);
        return (
          <G key={small}>
            <Rect x={x} y={top} width={tw} height={190} rx={36} fill={colors.surface} />
            <SvgText x={x + tw / 2} y={top + 98} fill={colors.text} fontSize={fitSize(big, tw - 36, 58)} {...font('display', '800')} textAnchor="middle">{big}</SvgText>
            <SvgText x={x + tw / 2} y={top + 148} fill={colors.text2} fontSize={fitSize(small, tw - 36, 30)} {...font('bodyMedium', '500')} textAnchor="middle">{small}</SvgText>
          </G>
        );
      })}

      <SvgText x={W / 2} y={H - 56} fill={colors.text2} fontSize={32} {...font('bodyBold', '700')} textAnchor="middle">{t('app.name')}</SvgText>
    </Svg>
  );
});

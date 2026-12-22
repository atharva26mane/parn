// The step views of DLN's questionnaire (features/onboarding/index.tsx `StepView`), plus Parn's own
// language, privacy and notification steps, in DLN's onboarding look.
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { KitText } from '../../components/kit/KitText';
import { Switch } from '../../components/kit/Switch';
import { Tappable } from '../../components/kit/Tappable';
import { Glyph, type IconName } from '../../components/kit/icons';
import { LANGUAGES, type LanguageCode } from '../../i18n';
import { size } from '../../theme/tokens';
import {
  ACTIVITY,
  BODY_RANGES,
  catOn,
  EXTRA_MAX,
  GOALS,
  moveGoal,
  NAME_MAX,
  planCats,
  planView,
  planWater,
  toggleGoal,
  type OnbAnswers,
  type ParnStep,
} from '../../dln/onboarding';
import { ONB_SIZE } from '../../dln/onboarding/look';
import { OnbCard, OnbChip, OnbInput, OnbRow, OnbSlider, RankList, RoundButton, StepHead, useLook } from './parts';

export type TimeKey = 'wake' | 'breakfast' | 'lunch' | 'dinner' | 'bed';
type Upd = (f: (P: OnbAnswers) => OnbAnswers) => void;

export type StepProps = {
  id: ParnStep;
  P: OnbAnswers;
  upd: Upd;
  language: LanguageCode;
  onLanguage: (code: LanguageCode) => void;
  onPickTime: (k: TimeKey) => void;
  aiOn: boolean;
  aiBusy: boolean;
  aiNote: 'done' | 'failed' | null;
  onAskAi: () => void;
};

const PRIVACY: [string, IconName][] = [
  ['stored', 'check-circle'],
  ['synced', 'cloud'],
  ['body', 'lock'],
  ['ai', 'sparkle'],
  ['delete', 'trash'],
  ['medical', 'info'],
];

export function StepView({ id, P, upd, language, onLanguage, onPickTime, aiOn, aiBusy, aiNote, onAskAi }: StepProps) {
  const { t } = useTranslation();
  const look = useLook();
  if (id === 'language')
    return (
      <>
        <StepHead title={t('onboarding.language.title')} sub={t('onboarding.language.description')} />
        <View style={styles.chips}>
          {LANGUAGES.map((l) => (
            <OnbChip key={l.code} testID={`onb-lang-${l.code}`} radio on={language === l.code} icon="globe" title={l.label} onPress={() => onLanguage(l.code)} />
          ))}
        </View>
      </>
    );
  if (id === 'welcome')
    return (
      <>
        <StepHead title={t('onboarding.welcome.title')} sub={t('onboarding.welcome.description')} />
        <OnbInput
          testID="onb-name"
          accessibilityLabel={t('onboarding.welcome.nameLabel')}
          placeholder={t('onboarding.welcome.namePlaceholder')}
          maxLength={NAME_MAX}
          autoComplete="off"
          autoCapitalize="words"
          defaultValue={P.name}
          onChangeText={(v) => upd((p) => ({ ...p, name: v.trim() }))}
        />
      </>
    );
  if (id === 'privacy')
    return (
      <>
        <StepHead title={t('onboarding.privacy.title')} sub={t('onboarding.privacy.description')} />
        <OnbCard>
          {PRIVACY.map(([k, icon]) => (
            <View key={k} style={styles.line}>
              <Glyph name={icon} size={size.iconMd} color={look.accent} />
              <KitText style={styles.grow}>{t(`onboarding.privacy.${k}`)}</KitText>
            </View>
          ))}
        </OnbCard>
      </>
    );
  if (id === 'goals')
    return (
      <>
        <StepHead title={t('onboarding.goals.title')} sub={t('onboarding.goals.description')} />
        <View style={styles.chips}>
          {GOALS.map((g) => (
            <OnbChip key={g[0]} testID={`onb-goal-${g[0]}`} on={P.goals.indexOf(g[0]) >= 0} icon={g[1]} title={t(`onboarding.goals.${g[0]}.title`)} sub={t(`onboarding.goals.${g[0]}.sub`)} onPress={() => upd((p) => ({ ...p, goals: toggleGoal(p.goals, g[0]) }))} />
          ))}
        </View>
      </>
    );
  if (id === 'rank')
    return (
      <>
        <StepHead title={t('onboarding.rank.title')} sub={t('onboarding.rank.description')} />
        <RankList
          items={P.goals.map((g) => ({ id: g, label: GOALS.some((x) => x[0] === g) ? t(`onboarding.goals.${g}.title`) : g }))}
          onMove={(a, b) => upd((p) => ({ ...p, goals: moveGoal(p.goals, a, b) }))}
          itemLabel={(n, goal) => t('onboarding.rank.item', { n, goal })}
          gripLabel={t('onboarding.rank.grip')}
          upLabel={t('onboarding.rank.moveUp')}
          downLabel={t('onboarding.rank.moveDown')}
        />
      </>
    );
  if (id === 'body') {
    const set = (k: 'age' | 'height' | 'weight') => (v: number) => upd((p) => ({ ...p, [k]: v, touched: { ...p.touched, [k]: 1 } }));
    const rows: ['age' | 'height' | 'weight', string][] = [
      ['age', t('onboarding.body.yrs')],
      ['height', t('onboarding.body.cm')],
      ['weight', t('onboarding.body.kg')],
    ];
    return (
      <>
        <StepHead title={t('onboarding.body.title')} sub={t('onboarding.body.description')} />
        <View style={styles.cards}>
          {rows.map(([k, unit]) => (
            <OnbCard key={k} title={t(`onboarding.body.${k}`)}>
              <OnbSlider testID={`onb-${k}`} label={t(`onboarding.body.${k}`)} unit={unit} value={P[k]} min={BODY_RANGES[k][0]} max={BODY_RANGES[k][1]} onChange={set(k)} />
            </OnbCard>
          ))}
        </View>
      </>
    );
  }
  if (id === 'activity')
    return (
      <>
        <StepHead title={t('onboarding.activity.title')} sub={t('onboarding.activity.description')} />
        <View style={styles.chips}>
          {ACTIVITY.map((a) => (
            <OnbChip key={a[0]} testID={`onb-act-${a[0]}`} radio on={P.activity === a[0]} icon={a[1]} title={t(`onboarding.activity.${a[0]}.title`)} sub={t(`onboarding.activity.${a[0]}.sub`)} onPress={() => upd((p) => ({ ...p, activity: a[0] }))} />
          ))}
        </View>
      </>
    );
  if (id === 'rhythm') {
    const keys: TimeKey[] = ['wake', 'breakfast', 'lunch', 'dinner', 'bed'];
    return (
      <>
        <StepHead title={t('onboarding.rhythm.title')} sub={t('onboarding.rhythm.description')} />
        <View style={styles.chips}>
          {keys.map((k) => {
            const label = t(`onboarding.rhythm.${k}`);
            return (
              <Tappable key={k} testID={`onb-time-${k}`} label={t('onboarding.rhythm.change', { label, time: P[k] })} onPress={() => onPickTime(k)} pressScale={0.985} style={[styles.time, { backgroundColor: look.field, borderColor: look.cardLine, borderRadius: ONB_SIZE.radiusField }]}>
                <KitText role="bodySemi" style={styles.grow}>{label}</KitText>
                <KitText size="subhead" role="bodyBold" tabular>{P[k]}</KitText>
              </Tappable>
            );
          })}
        </View>
      </>
    );
  }
  if (id === 'notify')
    return (
      <>
        <StepHead title={t('onboarding.notifications.title')} sub={t('onboarding.notifications.description')} />
        <View style={styles.bell} accessible={false} importantForAccessibility="no-hide-descendants">
          <Glyph name="bell" size={ONB_SIZE.primary * 2} color={look.accent} weight="fill" />
        </View>
      </>
    );
  if (id === 'extra')
    return (
      <>
        <StepHead title={t('onboarding.extra.title')} sub={aiOn ? t('onboarding.extra.ai') : t('onboarding.extra.noAi')} />
        <OnbInput testID="onb-extra" multiline accessibilityLabel={t('onboarding.extra.label')} maxLength={EXTRA_MAX} placeholder={t('onboarding.extra.placeholder')} defaultValue={P.extra} onChangeText={(v) => upd((p) => ({ ...p, extra: v.trim() }))} />
      </>
    );
  // plan
  const v = planView(P);
  const cats = planCats(P);
  return (
    <>
      <StepHead title={P.name ? t('onboarding.plan.titleName', { name: P.name }) : t('onboarding.plan.title')} sub={t('onboarding.plan.description')} />
      <View style={styles.cards}>
        <OnbCard title={t('onboarding.plan.water')}>
          <OnbRow>
            <KitText role="bodySemi" style={styles.grow}>{t(`onboarding.plan.${v.waterNote}`)}</KitText>
            <View style={styles.stepper}>
              <RoundButton testID="onb-water-less" icon="minus" label={t('onboarding.plan.less')} disabled={v.water <= 500} onPress={() => upd((p) => ({ ...p, water: planWater(planView(p).water - 250) }))} />
              <View testID="onb-water" accessible accessibilityLiveRegion="polite" accessibilityLabel={t('onboarding.plan.ml', { ml: v.water })}>
                <KitText size="subhead" role="bodyBold" tabular>{t('onboarding.plan.ml', { ml: v.water })}</KitText>
              </View>
              <RoundButton testID="onb-water-more" icon="plus" label={t('onboarding.plan.more')} disabled={v.water >= 6000} onPress={() => upd((p) => ({ ...p, water: planWater(planView(p).water + 250) }))} />
            </View>
          </OnbRow>
        </OnbCard>
        {aiOn ? (
          <OnbCard title={t('onboarding.ai.title')}>
            <KitText tone="text2">{t('onboarding.ai.body')}</KitText>
            {aiBusy ? (
              <View accessibilityLiveRegion="polite" style={styles.spin}>
                <KitText tone="text2" align="center">{t('onboarding.ai.building')}</KitText>
              </View>
            ) : (
              <Tappable testID="onb-ask-ai" label={t('onboarding.ai.button')} onPress={onAskAi} pressScale={0.985} style={[styles.aiButton, { borderColor: look.accent, borderRadius: ONB_SIZE.radiusField }]}>
                <Glyph name="sparkle" size={size.iconMd} color={look.accent} />
                <KitText role="bodyBold" style={{ color: look.accent }}>{t('onboarding.ai.button')}</KitText>
              </Tappable>
            )}
            {aiNote ? (
              <View accessibilityLiveRegion="polite">
                <KitText size="label" tone="text2">{t(`onboarding.ai.${aiNote}`)}</KitText>
              </View>
            ) : null}
          </OnbCard>
        ) : null}
        <OnbCard title={v.catsHead === 'picked' ? t('onboarding.plan.picked') : t('onboarding.plan.see')}>
          {cats.map((c) => (
            <OnbRow key={c}>
              <KitText role="bodySemi" style={styles.grow}>{t(`categories.${c}.name`)}</KitText>
              {c === 'water' ? (
                <View style={[styles.tag, { backgroundColor: look.bgBottom, borderRadius: ONB_SIZE.radiusField }]}>
                  <KitText size="caption" role="bodySemi" tone="text2">{t('onboarding.plan.alwaysOn')}</KitText>
                </View>
              ) : (
                <Switch testID={`onb-cat-${c}`} label={t(`categories.${c}.name`)} value={catOn(P, c)} onChange={(on) => upd((p) => ({ ...p, show: { ...(p.show || {}), [c]: on } }))} />
              )}
            </OnbRow>
          ))}
        </OnbCard>
        <OnbCard title={t('onboarding.plan.meals')}>
          <OnbRow>
            {(['breakfast', 'lunch', 'dinner'] as const).map((m) => (
              <KitText key={m} role="bodySemi">{t('onboarding.plan.mealAt', { meal: t(`onboarding.rhythm.${m}`), time: P[m] })}</KitText>
            ))}
          </OnbRow>
        </OnbCard>
      </View>
      <KitText size="label" tone="text2" style={styles.note}>{t('onboarding.plan.note')}</KitText>
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  chips: { gap: 12 },
  cards: { gap: 12 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 8 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: ONB_SIZE.input, paddingHorizontal: 16, borderWidth: ONB_SIZE.border },
  bell: { alignItems: 'center', paddingVertical: 24 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: { paddingHorizontal: 8, paddingVertical: 4 },
  spin: { paddingVertical: 24 },
  aiButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: size.control, marginTop: 8, borderWidth: ONB_SIZE.border },
  note: { marginTop: 12, marginHorizontal: 4 },
});

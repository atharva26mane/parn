// Every browser storage key the old app uses. Same names, same JSON shapes (see DATA.md section 1).
// Do not rename: a user's data and settings live under these names.
export const KEYS = {
  data: 'daily_log_data_v1',
  settings: 'daily_log_settings_v1',
  theme: 'daily_log_theme_v1',
  auth: 'daily_log_auth_v1',
  uid: 'daily_log_uid_v1',
  sync: 'daily_log_sync_v1',
  badges: 'daily_log_badges_v1',
  lock: 'daily_log_lock_v1',
  morning: 'daily_log_morning_v1',
  haptics: 'daily_log_haptics_v1',
  sound: 'daily_log_sound_v1',
  weather: 'daily_log_wx_v1',
  textSize: 'daily_log_ts_v1',
  copyBtn: 'daily_log_copybtn_v1',
  goalFx: 'daily_log_goal_fx_v1',
  lbCache: 'daily_log_lb_cache_v1',
  lbMe: 'daily_log_lb_me_v1',
  pendingJoin: 'daily_log_pending_join_v1',
  push: 'daily_log_push_v1',
  remSugSkip: 'daily_log_remsug_skip_v1',
  snGroup: 'daily_log_sn_group_v1',
  snSeen: 'daily_log_sn_seen_v1',
  tipPour: 'daily_log_tip_pour',
  /** the design kit's own saved choices ({ mode: 'light' | 'dark' | 'device' }) */
  dsPrefs: 'daily_log_ds_v1',
  aiDebug: 'daily_log_ai_debug',
  apkSnooze: 'dl_apk_snooze',
  ckSnooze: 'dl_ck_snooze',
  opens: 'dl_opens',
  wp2CiSkip: 'dl_wp2_ci_skip',
  /** test only: '1' lets the morning welcome pop up by itself under browser automation */
  welcomeTest: 'dl_welcome_test',
  /** sessionStorage, not localStorage */
  launchGo: 'dl_launch_go',
} as const;

/** Old personal AI keys. The old app deletes them at every start; so do we. Never read. */
export const LEGACY_AI_KEYS = [
  'daily_log_groq_key_v1',
  'daily_log_gemini_key_v1',
  'daily_log_cloud_ai_v1',
  'daily_log_gemini_model_v1',
] as const;

/** One flag per week: `dl_wk_hide_<mondayKey>` hides the weekly summary card. */
export const weekHideKey = (mondayKey: string) => `dl_wk_hide_${mondayKey}`;

/** IndexedDB safety copy. */
export const MIRROR_DB = 'daily_log_mirror';
export const MIRROR_STORE = 'kv';

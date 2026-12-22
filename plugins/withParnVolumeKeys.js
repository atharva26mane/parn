const { withMainActivity, WarningAggregator } = require('expo/config-plugins');

// A call-like alert buzzing while Parn is open: volume up or down stops the buzz and the alert stays, like an incoming
// call (Daily Log Next's MainActivity). The alert screen and other apps are handled in modules/parn-alarm (CallBuzz).
// No new package or permission: this only adds dispatchKeyEvent to the generated MainActivity.

const MARK = '// parn-volume-keys';

const KOTLIN = `
  ${MARK}: volume up or down stops a call-like alert's buzz while Parn is open (the alert stays).
  override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
    if (expo.modules.parnalarm.CallBuzz.onKey(this, event)) return true
    return super.dispatchKeyEvent(event)
  }
`;

const JAVA = `
  ${MARK}: volume up or down stops a call-like alert's buzz while Parn is open (the alert stays).
  @Override
  public boolean dispatchKeyEvent(android.view.KeyEvent event) {
    if (expo.modules.parnalarm.CallBuzz.onKey(this, event)) return true;
    return super.dispatchKeyEvent(event);
  }
`;

/** Adds the key hook right after the class line. Returns the source unchanged if it is there already or the class is not found. */
function addVolumeHook(src, language) {
  if (src.includes(MARK)) return src;
  const java = language === 'java';
  const re = java ? /public\s+class\s+MainActivity\s+extends\s+ReactActivity\s*\{/ : /class\s+MainActivity\s*:\s*ReactActivity\(\)\s*\{/;
  const m = re.exec(src);
  if (!m) return null;
  const at = m.index + m[0].length;
  return src.slice(0, at) + '\n' + (java ? JAVA : KOTLIN) + src.slice(at);
}

function withParnVolumeKeys(config) {
  return withMainActivity(config, (next) => {
    const out = addVolumeHook(next.modResults.contents, next.modResults.language);
    if (out === null) {
      WarningAggregator.addWarningAndroid('withParnVolumeKeys', 'MainActivity class not found; volume keys will not stop a call-like alert while Parn is open.');
    } else {
      next.modResults.contents = out;
    }
    return next;
  });
}

module.exports = withParnVolumeKeys;
module.exports.addVolumeHook = addVolumeHook;
module.exports.MARK = MARK;

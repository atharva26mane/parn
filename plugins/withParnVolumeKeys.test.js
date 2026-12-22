/* global describe, it, expect */
const { addVolumeHook, MARK } = require('./withParnVolumeKeys');

const kotlin = `package com.daily.parn

import android.os.Bundle
import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }
}
`;

const java = `package com.daily.parn;

import com.facebook.react.ReactActivity;

public class MainActivity extends ReactActivity {
  @Override
  protected String getMainComponentName() { return "main"; }
}
`;

describe('withParnVolumeKeys', () => {
  it('adds the volume key hook inside the Kotlin MainActivity', () => {
    const out = addVolumeHook(kotlin, 'kt');
    expect(out).toContain(MARK);
    expect(out).toContain('override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean');
    expect(out).toContain('expo.modules.parnalarm.CallBuzz.onKey(this, event)');
    // Inside the class, before onCreate, and the rest is kept.
    expect(out.indexOf(MARK)).toBeGreaterThan(out.indexOf('class MainActivity'));
    expect(out.indexOf(MARK)).toBeLessThan(out.indexOf('override fun onCreate'));
    expect(out).toContain('super.onCreate(null)');
  });

  it('adds it to a Java MainActivity too', () => {
    const out = addVolumeHook(java, 'java');
    expect(out).toContain('public boolean dispatchKeyEvent(android.view.KeyEvent event)');
    expect(out).toContain('CallBuzz.onKey(this, event)) return true;');
    expect(out).toContain('getMainComponentName');
  });

  it('adds it only once', () => {
    const once = addVolumeHook(kotlin, 'kt');
    expect(addVolumeHook(once, 'kt')).toBe(once);
    expect(once.split(MARK).length).toBe(2);
  });

  it('leaves an unknown file alone', () => {
    expect(addVolumeHook('class Other {}', 'kt')).toBeNull();
  });
});

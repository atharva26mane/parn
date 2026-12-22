import { offlineStep } from './OfflineBar';

describe('offline bar (DLN #offline-bar)', () => {
  it('shows when the phone goes offline, says Back online only if it was showing', () => {
    const hidden = { show: false, msg: 'off' as const };
    expect(offlineStep(hidden, true)).toEqual({ show: false, msg: 'off', hideLater: false });
    const off = offlineStep(hidden, false);
    expect(off).toEqual({ show: true, msg: 'off', hideLater: false });
    expect(offlineStep(off, true)).toEqual({ show: true, msg: 'back', hideLater: true });
  });
});

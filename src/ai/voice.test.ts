import { joinVoice, startVoice, voiceLang } from './voice';

it('speaks the app language and adds the words after what was typed', () => {
  expect(voiceLang('hi')).toBe('hi-IN');
  expect(voiceLang('mr')).toBe('mr-IN');
  expect(voiceLang('en')).toBe('en-IN');
  expect(joinVoice('had ', ' 2 glasses')).toBe('had 2 glasses');
  expect(joinVoice('', 'water')).toBe('water');
});

it('says when the phone has no speech recognition', async () => {
  const h = { onText: jest.fn(), onEnd: jest.fn(), onError: jest.fn() };
  expect(await startVoice('en', h, async () => null)).toBe('unavailable');
  const none = { isRecognitionAvailable: () => false, requestPermissionsAsync: async () => ({ granted: true }), start: jest.fn(), stop: jest.fn(), abort: jest.fn(), addListener: () => ({ remove: () => undefined }) };
  expect(await startVoice('en', h, async () => none)).toBe('unavailable');
  expect(none.start).not.toHaveBeenCalled();
});

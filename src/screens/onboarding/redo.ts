// Settings, My plan, "Redo questions" asks the app to open the questionnaire again (DLN: ui.open('onboarding', 'redo')).
// App.tsx listens and shows OnboardingScreen in redo mode over the tabs, the same place first-run onboarding shows.
type Listener = () => void;
const listeners = new Set<Listener>();

export function onOnboardingRedo(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Opens the questionnaire in redo mode: starts at goals, with the saved answers, and skips language and privacy. */
export function openOnboardingRedo(): void {
  listeners.forEach((fn) => fn());
}

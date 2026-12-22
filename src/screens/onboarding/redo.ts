// Settings, My plan, "Redo questions" asks the app to open the questionnaire again (DLN: ui.open('onboarding', 'redo')).
// App.tsx listens and shows OnboardingScreen in redo mode over the tabs, the same place first-run onboarding shows.
type Listener = () => void;
const listeners = new Set<Listener>();
let open = false;

export function onOnboardingRedo(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Opens the questionnaire in redo mode: starts at goals, with the saved answers, and skips language and privacy. */
export function openOnboardingRedo(): void {
  open = true;
  listeners.forEach((fn) => fn());
}

/** App.tsx calls this when the redo questionnaire closes. */
export function onboardingRedoClosed(): void {
  open = false;
}

/** True while the redo questionnaire is over the tabs: screens under it leave Android back to it. */
export function isOnboardingRedoOpen(): boolean {
  return open;
}

/** A pending widget link is rejected only after startup has resolved its auth/setup state. */
export function rejectPendingWidgetLink(authResolved: boolean, signedIn: boolean, onboarded: boolean): boolean {
  return authResolved && (!signedIn || !onboarded);
}

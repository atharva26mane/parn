// Web build (screenshots only): no notifications on the web.
export type AlertTarget = 'water' | 'todo' | 'reminders' | 'meds' | 'home';
export function alertTarget(_data: unknown): AlertTarget {
  return 'home';
}
export function useReminders(_userId: string, _language: string, _onTap: (target: AlertTarget) => void): void {}

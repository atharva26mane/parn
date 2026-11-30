/** Technical sync errors go to the log only. Screens show the amber "Waiting" dot instead of raw text. */
export function reportSyncError(error: string): void {
  console.warn(`[sync] ${error}`);
}

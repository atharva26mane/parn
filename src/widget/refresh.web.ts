// Web build (screenshots only): there is no home screen widget to refresh.
export async function redrawWidgets(): Promise<void> {}
export async function refreshWidget(_userId: string, _now?: Date, _theme?: string): Promise<void> {}
export async function clearWidget(): Promise<void> {}

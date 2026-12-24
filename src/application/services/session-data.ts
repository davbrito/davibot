export interface SessionData {
  hiRequestId: number | null;
}

export function createInitialSessionData(): SessionData {
  return { hiRequestId: null };
}

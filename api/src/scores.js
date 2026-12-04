export const MAX_SCORE = 120000;

/**
 * @param {{get: () => Promise<number>, max: (score: number) => Promise<number>}} store
 */
export function createScoreService(store) {
  /** @param {string} method @param {unknown} payload */
  return async (method, payload) => {
    if (method === 'GET') return { status: 200, body: { best: await store.get() } };
    if (method !== 'POST') return { status: 405, body: { error: 'Use GET or POST.' } };
    if (typeof payload !== 'object' || payload === null || !('score' in payload) ||
        typeof payload.score !== 'number' || !Number.isInteger(payload.score) ||
        payload.score < 0 || payload.score > MAX_SCORE || payload.score % 50 !== 0) {
      return { status: 400, body: { error: 'Score must be a multiple of 50 between 0 and 120000.' } };
    }
    return { status: 200, body: { best: await store.max(payload.score) } };
  };
}

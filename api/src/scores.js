export const MAX_SCORE = 120000;
export const LEADERBOARD_LIMIT = 10;
export const MAX_NAME_LENGTH = 20;

/** @typedef {{id: string, name: string, score: number}} LeaderboardEntry */
/** @typedef {{best: number, leaderboard: LeaderboardEntry[]}} ScoreBoard */
/** @typedef {{id: string, name: string}} Submission */
/** @typedef {{board: ScoreBoard, qualified: boolean, changed: boolean, conflict: boolean}} ScoreUpdate */

/** @param {unknown} score */
function validScore(score) {
  return typeof score === 'number' && Number.isInteger(score) &&
    score >= 0 && score <= MAX_SCORE && score % 50 === 0;
}

/** @param {unknown} value */
function playerName(value) {
  if (typeof value !== 'string') return undefined;
  const name = value.normalize('NFC').trim();
  return name.length > 0 && name.length <= MAX_NAME_LENGTH && !/[\u0000-\u001f\u007f-\u009f]/.test(name)
    ? name : undefined;
}

/** @param {unknown} value */
function validId(value) {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
}

/** @param {unknown} value @returns {ScoreBoard} */
export function parseScoreBoard(value) {
  if (typeof value !== 'object' || value === null || !('best' in value) || !validScore(value.best)) {
    throw new Error('Stored orchard record is invalid.');
  }
  let entries = 'leaderboard' in value ? value.leaderboard : undefined;
  if (typeof entries === 'string') entries = JSON.parse(entries);
  if (entries === undefined) entries = [];
  if (!Array.isArray(entries) || entries.length > LEADERBOARD_LIMIT) {
    throw new Error('Stored leaderboard is invalid.');
  }
  const ids = new Set();
  let previous = value.best;
  const leaderboard = entries.map((entry) => {
    if (typeof entry !== 'object' || entry === null || !validId(entry.id) ||
        playerName(entry.name) !== entry.name || !validScore(entry.score) ||
        entry.score === 0 || entry.score > previous || ids.has(entry.id)) {
      throw new Error('Stored leaderboard entry is invalid.');
    }
    ids.add(entry.id);
    previous = entry.score;
    return { id: entry.id, name: entry.name, score: entry.score };
  });
  return { best: value.best, leaderboard };
}

/** @param {ScoreBoard} board @param {number} score @param {Submission | undefined} submission @returns {ScoreUpdate} */
export function updateScoreBoard(board, score, submission) {
  const existing = submission && board.leaderboard.find((entry) => entry.id === submission.id);
  if (existing && (existing.name !== submission.name || existing.score !== score)) {
    return { board, qualified: false, changed: false, conflict: true };
  }
  const qualified = Boolean(existing) || (score > 0 &&
    (board.leaderboard.length < LEADERBOARD_LIMIT || score > board.leaderboard[board.leaderboard.length - 1].score));
  const best = Math.max(board.best, score);
  const leaderboard = submission && qualified && !existing
    ? [...board.leaderboard, { ...submission, score }]
      .sort((a, b) => b.score - a.score)
      .slice(0, LEADERBOARD_LIMIT)
    : board.leaderboard;
  return { board: { best, leaderboard }, qualified, changed: best !== board.best || leaderboard !== board.leaderboard, conflict: false };
}

/** @param {ScoreBoard} board */
function publicBoard(board) {
  return { best: board.best, leaderboard: board.leaderboard.map(({ name, score }) => ({ name, score })) };
}

/**
 * @param {{get: () => Promise<ScoreBoard>, record: (score: number, submission?: Submission) => Promise<ScoreUpdate>}} store
 */
export function createScoreService(store) {
  /** @param {string} method @param {unknown} payload */
  return async (method, payload) => {
    if (method === 'GET') return { status: 200, body: publicBoard(await store.get()) };
    if (method !== 'POST') return { status: 405, body: { error: 'Use GET or POST.' } };
    if (typeof payload !== 'object' || payload === null || !('score' in payload) || !validScore(payload.score)) {
      return { status: 400, body: { error: 'Score must be a multiple of 50 between 0 and 120000.' } };
    }
    /** @type {Submission | undefined} */
    let submission;
    if ('name' in payload || 'submissionId' in payload) {
      const name = 'name' in payload ? playerName(payload.name) : undefined;
      const id = 'submissionId' in payload ? payload.submissionId : undefined;
      if (!name || !validId(id)) {
        return { status: 400, body: { error: 'Provide a name of 1–20 characters and a valid submission ID.' } };
      }
      submission = { name, id };
    }
    const result = await store.record(payload.score, submission);
    if (result.conflict) return { status: 409, body: { error: 'Submission ID is already in use.' } };
    return { status: 200, body: { ...publicBoard(result.board), qualified: result.qualified } };
  };
}

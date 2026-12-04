import { parseScoreBoard, updateScoreBoard } from './scores.js';

export class TableRecordStore {
  /** @param {import('@azure/data-tables').TableClient} client */
  constructor(client) {
    this.client = client;
  }

  async get() {
    try {
      const record = await this.client.getEntity('orchard', 'best');
      return parseScoreBoard({ best: record.score, leaderboard: record.leaderboard });
    } catch (error) {
      if (status(error) === 404) return { best: 0, leaderboard: [] };
      throw error;
    }
  }

  /** @param {number} score @param {import('./scores.js').Submission} [submission] */
  async record(score, submission) {
    // One conditional write preserves both the record and all concurrent leaderboard entries.
    for (let attempt = 0; attempt < 16; attempt++) {
      let record;
      try {
        record = await this.client.getEntity('orchard', 'best');
      } catch (error) {
        if (status(error) !== 404) throw error;
      }
      const board = record
        ? parseScoreBoard({ best: record.score, leaderboard: record.leaderboard })
        : { best: 0, leaderboard: [] };
      const result = updateScoreBoard(board, score, submission);
      if (!result.changed) return result;
      const entity = {
        partitionKey: 'orchard',
        rowKey: 'best',
        score: result.board.best,
        leaderboard: JSON.stringify(result.board.leaderboard),
      };
      try {
        if (record) {
          await this.client.updateEntity(entity, 'Replace', { etag: record.etag });
        } else {
          await this.client.createEntity(entity);
        }
        return result;
      } catch (error) {
        if (status(error) !== 409 && status(error) !== 412) throw error;
      }
    }
    throw new Error('Record is busy; please retry.');
  }
}

/** @param {unknown} error */
function status(error) {
  return typeof error === 'object' && error !== null && 'statusCode' in error ? error.statusCode : undefined;
}

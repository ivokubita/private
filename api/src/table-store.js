export class TableRecordStore {
  /** @param {import('@azure/data-tables').TableClient} client */
  constructor(client) {
    this.client = client;
  }

  async get() {
    try {
      const record = await this.client.getEntity('orchard', 'best');
      if (typeof record.score !== 'number' || !Number.isFinite(record.score)) {
        throw new Error('Stored orchard record is invalid.');
      }
      return record.score;
    } catch (error) {
      if (status(error) === 404) return 0;
      throw error;
    }
  }

  /** @param {number} score */
  async max(score) {
    // ETags ensure a concurrent lower score can never overwrite a higher record.
    for (let attempt = 0; attempt < 8; attempt++) {
      let record;
      try {
        record = await this.client.getEntity('orchard', 'best');
      } catch (error) {
        if (status(error) !== 404) throw error;
      }
      if (record && (typeof record.score !== 'number' || !Number.isFinite(record.score))) {
        throw new Error('Stored orchard record is invalid.');
      }
      if (record && Number(record.score) >= score) return Number(record.score);
      const entity = { partitionKey: 'orchard', rowKey: 'best', score };
      try {
        if (record) {
          await this.client.updateEntity(entity, 'Replace', { etag: record.etag });
        } else {
          await this.client.createEntity(entity);
        }
        return score;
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

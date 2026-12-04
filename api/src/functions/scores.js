import { app } from '@azure/functions';
import { TableClient } from '@azure/data-tables';
import { createScoreService } from '../scores.js';
import { TableRecordStore } from '../table-store.js';

app.http('scores', {
  methods: ['GET', 'POST'],
  authLevel: 'anonymous',
  route: 'scores',
  handler: async (request, context) => {
    const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
    if (request.method === 'POST' && Number(request.headers.get('content-length')) > 1024) {
      return { status: 413, headers, jsonBody: { error: 'Request is too large.' } };
    }
    let payload;
    if (request.method === 'POST') {
      try {
        const body = await request.text();
        if (body.length > 1024) return { status: 413, headers, jsonBody: { error: 'Request is too large.' } };
        payload = JSON.parse(body);
      } catch {
        return { status: 400, headers, jsonBody: { error: 'Invalid JSON.' } };
      }
    }
    try {
      const connection = process.env.ORCHARD_STORAGE_CONNECTION_STRING;
      if (!connection) throw new Error('ORCHARD_STORAGE_CONNECTION_STRING is not configured.');
      const client = TableClient.fromConnectionString(connection, 'orchardrecords', {
        retryOptions: { maxRetries: 2, retryDelayInMs: 200, maxRetryDelayInMs: 1000 },
      });
      const result = await createScoreService(new TableRecordStore(client))(request.method, payload);
      return { status: result.status, headers, jsonBody: result.body };
    } catch (error) {
      context.error('Orchard record storage failed.', error instanceof Error ? error.message : 'Unknown storage error');
      return { status: 503, headers, jsonBody: { error: 'Record storage is temporarily unavailable. Please retry.' } };
    }
  },
});

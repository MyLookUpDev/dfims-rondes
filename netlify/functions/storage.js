/**
 * Netlify Serverless Function — MongoDB Storage API
 * Endpoint: /.netlify/functions/storage
 *
 * GET  ?site=M7N           → returns all {key, value} pairs for the site
 * POST body:{key,value,site} → upsert a key/value for the site
 * DELETE ?key=...&site=M7N → delete a key for the site
 */

const { MongoClient } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME     = process.env.MONGODB_DB || 'dfims';
const COLLECTION  = 'storage';

// Connection cache (reused between warm Lambda invocations)
let _client = null;
let _db     = null;

async function getDB() {
  if (_db) return _db;
  if (!MONGODB_URI) throw new Error('MONGODB_URI environment variable is not set');
  _client = new MongoClient(MONGODB_URI, {
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 10000,
  });
  await _client.connect();
  _db = _client.db(DB_NAME);
  // Ensure unique index on {site, key}
  await _db.collection(COLLECTION).createIndex(
    { site: 1, key: 1 },
    { unique: true, background: true }
  );
  return _db;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Content-Type': 'application/json',
};

exports.handler = async (event) => {
  // Handle preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  try {
    const db  = await getDB();
    const col = db.collection(COLLECTION);
    const qs  = event.queryStringParameters || {};

    // ── GET: return key(s) for a site ─────────────────────────────────────────
    if (event.httpMethod === 'GET') {
      const site = qs.site;
      if (!site) return respond(400, { error: 'site parameter required' });

      if (qs.key) {
        // Single-key fetch
        const doc = await col.findOne({ site, key: qs.key }, { projection: { _id: 0, key: 1, value: 1 } });
        return respond(200, doc ? [doc] : []);
      }

      // All keys for site
      const docs = await col.find({ site }, { projection: { _id: 0, key: 1, value: 1 } }).toArray();
      return respond(200, docs);
    }

    // ── POST: upsert key/value ───────────────────────────────────────────────
    if (event.httpMethod === 'POST') {
      let body;
      try { body = JSON.parse(event.body || '{}'); } catch(e) { return respond(400, { error: 'Invalid JSON body' }); }

      const { key, value, site } = body;
      if (!key || !site) return respond(400, { error: 'key and site are required' });

      await col.updateOne(
        { site, key },
        { $set: { value, updatedAt: new Date() }, $setOnInsert: { site, key } },
        { upsert: true }
      );
      return respond(200, { ok: true });
    }

    // ── DELETE: remove a key ─────────────────────────────────────────────────
    if (event.httpMethod === 'DELETE') {
      const { key, site } = qs;
      if (!key || !site) return respond(400, { error: 'key and site are required' });

      await col.deleteOne({ site, key });
      return respond(200, { ok: true });
    }

    return respond(405, { error: 'Method not allowed' });

  } catch (err) {
    console.error('[storage fn] Error:', err);
    return respond(500, { error: err.message || 'Internal server error' });
  }
};

function respond(statusCode, body) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body),
  };
}

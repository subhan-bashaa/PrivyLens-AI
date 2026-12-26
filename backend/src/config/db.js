import dns from 'dns';
import pg from 'pg';
import env from './env.js';
import logger from '../utils/logger.js';

// Resilient DNS resolution for cloud database endpoints (e.g. Neon on AWS)
// Automatically falls back to Google Public DNS-over-HTTPS if local/ISP DNS fails to resolve CNAMEs
const origLookup = dns.lookup;
dns.lookup = function (hostname, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  origLookup(hostname, options, async (err, address, family) => {
    if (!err && address) return callback(null, address, family);
    if (!hostname || typeof hostname !== 'string' || !hostname.includes('.')) {
      return callback(err);
    }
    try {
      // 1. Try Google DoH
      const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=A`, { signal: AbortSignal.timeout(4000) });
      const data = await res.json();
      const aRecords = data.Answer ? data.Answer.filter((a) => a.type === 1) : [];
      if (aRecords.length > 0) {
        if (options && options.all) {
          return callback(null, aRecords.map((r) => ({ address: r.data, family: 4 })));
        }
        return callback(null, aRecords[0].data, 4);
      }
    } catch {}

    try {
      // 2. Try Cloudflare DoH
      const cfRes = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=A`, {
        headers: { accept: 'application/dns-json' },
        signal: AbortSignal.timeout(4000),
      });
      const cfData = await cfRes.json();
      const aRecords = cfData.Answer ? cfData.Answer.filter((a) => a.type === 1) : [];
      if (aRecords.length > 0) {
        if (options && options.all) {
          return callback(null, aRecords.map((r) => ({ address: r.data, family: 4 })));
        }
        return callback(null, aRecords[0].data, 4);
      }
    } catch {}

    return callback(err || new Error(`DoH resolution found no A records for ${hostname}`));
  });
};

const { Pool } = pg;

// Neon PostgreSQL requires SSL connections in production / cloud
const isSslRequired = env.databaseUrl.includes('neon.tech') || env.nodeEnv === 'production';

const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: isSslRequired ? { rejectUnauthorized: false } : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
});

pool.on('connect', () => {
  logger.info('Connected to PostgreSQL (Neon) Database');
});

pool.on('error', (err) => {
  logger.error(`Unexpected PostgreSQL client error: ${err.message}`);
});

export async function testDbConnection() {
  try {
    const res = await pool.query('SELECT NOW() as current_time');
    logger.info(`PostgreSQL health check OK. Server time: ${res.rows[0].current_time}`);
    return true;
  } catch (err) {
    logger.error(`PostgreSQL connection failed: ${err.message}`);
    return false;
  }
}

export default pool;

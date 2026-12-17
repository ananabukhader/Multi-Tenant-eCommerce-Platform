// Shared MySQL access. All SQL must use ? placeholders.
// We use pool.query (client-side escaping) instead of execute because prepared
// statements in mysql2 reject numeric LIMIT ? params on MySQL 8.
import mysql from 'mysql2/promise';
import { config } from '../config.js';

export const pool = mysql.createPool({
  ...config.mysql,
  waitForConnections: true,
  // Course DATETIME columns hold local server time (system_time_zone EEST). 'local' reads them in the
  // Node process time zone — keep your laptop and MySQL on the same zone (both Asia/Hebron).
  timezone: 'local',
  dateStrings: false,
  decimalNumbers: false, // DECIMAL comes back as string → no float rounding on money
});

/** Run one parameterized statement. Returns rows (SELECT) or a result header (INSERT/UPDATE). */
export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/**
 * Run fn inside one InnoDB transaction. fn receives { query } bound to the same connection.
 * Throw anything inside fn → ROLLBACK. Return value of fn is returned after COMMIT.
 */
export async function withTransaction(fn, { isolationLevel } = {}) {
  const maxRetries = 3;

  for (let retry = 0; ; retry++) {
    const conn = await pool.getConnection();
    let phase = 'setup';
    let retryError;
    let reusable = true;

    try {
      if (isolationLevel) await conn.query(`SET TRANSACTION ISOLATION LEVEL ${isolationLevel}`);
      await conn.beginTransaction();
      phase = 'work';

      const tx = {
        conn,
        query: async (sql, params = []) => (await conn.query(sql, params))[0],
      };
      const result = await fn(tx);

      phase = 'commit';
      await conn.commit();
      return result;
    } catch (err) {
      const canRetry = phase === 'work' && retry < maxRetries &&
        (err?.errno === 1213 || err?.errno === 1205);

      try {
        await conn.rollback();
      } catch {
        reusable = false;
        conn.destroy();
      }

      if (!canRetry || !reusable) throw err;
      retryError = err;
    } finally {
      if (reusable) conn.release();
    }

    const baseDelayMs = 20 * (2 ** retry);
    const delayMs = baseDelayMs + Math.floor(Math.random() * baseDelayMs);
    console.warn('[db] retrying transaction', {
      errno: retryError.errno,
      retry: retry + 1,
      delayMs,
    });
    await new Promise(resolve => setTimeout(resolve, delayMs));
  }
}

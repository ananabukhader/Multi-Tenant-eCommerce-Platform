// From repo root: (cd server && node ../scripts/concurrency/deadlock-demo.mjs)
import { pool } from '../../server/src/core/db.js';

const connections = [];

async function lock(connection, session, id) {
  console.log(`${session} requests product ${id}`);
  const [rows] = await connection.query(
    'SELECT id FROM products WHERE id = ? FOR UPDATE', [id],
  );
  if (rows.length !== 1) throw new Error(`Product ${id} not found`);
  console.log(`${session} locked product ${id}`);
}

try {
  const [[database]] = await pool.query('SELECT DATABASE() AS name');
  if (database.name !== 'shopdb') throw new Error('Expected the demo shopdb');

  for (let i = 0; i < 2; i++) {
    connections.push(await pool.getConnection());
  }
  const [a, b] = connections;

  for (const connection of connections) {
    await connection.query('SET SESSION innodb_lock_wait_timeout = 5');
    await connection.beginTransaction();
  }

  await lock(a, 'A', 1);
  await lock(b, 'B', 2);
  const results = await Promise.allSettled([lock(a, 'A', 2), lock(b, 'B', 1)]);
  const failures = results.flatMap((result, index) => {
    if (result.status === 'fulfilled') return [];
    const { errno, code, message } = result.reason;
    return [{ session: index === 0 ? 'A' : 'B', errno, code, message }];
  });

  if (failures.length !== 1 || failures[0].errno !== 1213) {
    console.error(failures);
    throw new Error('Expected exactly one MySQL deadlock victim');
  }
  console.log(failures[0]);
  console.log('PASS: reproduced ER_LOCK_DEADLOCK (1213)');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled(connections.map(connection => connection.rollback()));
  connections.forEach(connection => connection.release());
  await pool.end();
}

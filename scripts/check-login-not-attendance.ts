import dotenv from 'dotenv';
import { connectDb, closeDb, getDb } from '../server/db.ts';

dotenv.config();

async function main() {
  await connectDb();
  const start = new Date('2026-12-30T00:00:00+05:30');
  const n = await getDb().collection('login_log').countDocuments({
    loginAt: { $gte: start },
    punchId: { $exists: false }
  });
  console.log(`loginOnlyRowsToday=${n}`);
  await closeDb();
}

main().catch(async (err) => {
  console.error(err);
  await closeDb().catch(() => {});
  process.exit(1);
});

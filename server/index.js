import 'dotenv/config';
import { createDatabase } from './db.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 3001);

async function start() {
  const db = await createDatabase();
  const app = createApp(db);

  app.listen(PORT, () => {
    console.log(
      `ScanAttend RFID API running on http://localhost:${PORT} (DB driver: ${db.driver})`
    );
  });
}

start().catch((err) => {
  console.error('Failed to start ScanAttend server:', err);
  process.exit(1);
});

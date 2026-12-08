import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, '../database/schema.sql');

async function seedMySql() {
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const conn = await mysql.createConnection({
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD ?? '',
    multipleStatements: true,
  });

  try {
    await conn.query(sql);
    console.log('MySQL database "scanattend_sscrm" created and seeded successfully.');
  } finally {
    await conn.end();
  }
}

seedMySql().catch((err) => {
  console.error('Failed to seed MySQL database:', err.message);
  process.exit(1);
});

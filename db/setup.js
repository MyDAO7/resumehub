// Creates the tables. Run with: npm run db:setup
import { createStore } from '../server/store.js';
try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch {}
const store = createStore(process.env.DATABASE_URL, { ssl: process.env.DATABASE_SSL === 'true' });
try {
  await store.migrate();
  console.log('Database is ready.');
} catch (e) {
  console.error('Database setup failed:', e.message);
  process.exitCode = 1;
} finally {
  await store.close();
}

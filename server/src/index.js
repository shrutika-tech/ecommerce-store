import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { createApp } from './app.js';

async function start() {
  await connectDB();
  console.log('Connected to MongoDB');

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`KILO API listening on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});

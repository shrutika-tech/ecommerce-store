import mongoose from 'mongoose';
import { assertDbConfig, env } from './env.js';

export async function connectDB(uriOverride) {
  const uri = uriOverride || env.mongodbUri;
  if (!uri) {
    assertDbConfig();
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
}

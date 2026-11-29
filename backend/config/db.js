import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

// Use public DNS servers so the Atlas (mongodb+srv) address can be looked up.
dns.setServers(['8.8.8.8', '1.1.1.1']);

export async function connectDB() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}
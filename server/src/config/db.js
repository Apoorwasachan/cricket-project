import mongoose from "mongoose";
import { env } from "./env.js";

/**
 * Connects to MongoDB using credentials strictly from .env
 * and keeps schema indexes in sync.
 */
export async function connectDB() {
  mongoose.set("strictQuery", true);

  await mongoose.connect(env.mongo.uri, {
    dbName: env.mongo.dbName,
  });

  console.log(`MongoDB connected (db: ${env.mongo.dbName})`);
}

/**
 * Cleanly closes the MongoDB connection on shutdown.
 */
export async function disconnectDB() {
  await mongoose.disconnect();
  console.log("MongoDB disconnected");
}

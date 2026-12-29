import mongoose from 'mongoose';

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export async function connectDB() {
  const mongoUri = process.env.MONGODB_URI?.trim();

  if (!mongoUri) {
    console.warn(
      'Warning: MONGODB_URI is not set. Starting server without a MongoDB connection; /api/health will still work, but database routes will return 503.'
    );
    return false;
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('MongoDB connected');
    return true;
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    throw error;
  }
}

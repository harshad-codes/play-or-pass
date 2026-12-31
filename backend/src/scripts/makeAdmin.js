import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User, { EMAIL_REGEX } from '../models/User.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env if present, then fall back to backend/.env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

async function makeAdmin() {
  const rawEmail = process.argv[2];
  const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';

  if (!email || !EMAIL_REGEX.test(email)) {
    console.error(
      'Usage: npm --prefix backend run make:admin -- user@example.com'
    );
    console.error('Error: Please provide a valid user email address.');
    process.exit(1);
  }

  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    console.error(
      'Error: MONGODB_URI is required to run makeAdmin. Set it in your .env file and try again.'
    );
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    const user = await User.findOne({ email }).select('name email role');

    if (!user) {
      console.error(`Error: No user found with email ${email}.`);
      process.exitCode = 1;
      return;
    }

    user.role = 'admin';
    await user.save();

    console.log(
      `Promoted user to admin: name="${user.name}", email="${user.email}", role="${user.role}".`
    );
  } catch (error) {
    console.error('Failed to promote user:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

makeAdmin();

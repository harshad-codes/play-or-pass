import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Ground from '../models/Ground.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env if present, then fall back to backend/.env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

// Clearly labelled demo records only. No live status data is seeded.
const DEMO_GROUNDS = [
  {
    name: '[DEMO] Marina Beach South Open Patch',
    area: 'Triplicane',
    city: 'Chennai',
    location: {
      type: 'Point',
      coordinates: [80.2819, 13.0475],
    },
    accessType: 'public',
    surfaceType: 'mud',
    pitchType: 'mud',
    description:
      'DEMO RECORD: Sample open sandy ground entry near Marina Beach for development and testing only.',
    photos: [],
    status: 'approved',
    isDemo: true,
  },
  {
    name: '[DEMO] Adyar Community Ground',
    area: 'Adyar',
    city: 'Chennai',
    location: {
      type: 'Point',
      coordinates: [80.2565, 13.0067],
    },
    accessType: 'public',
    surfaceType: 'mixed',
    pitchType: 'mat',
    description:
      'DEMO RECORD: Sample neighbourhood ground entry in Adyar for development and testing only.',
    photos: [],
    status: 'approved',
    isDemo: true,
  },
  {
    name: '[DEMO] Guindy College Open Field',
    area: 'Guindy',
    city: 'Chennai',
    location: {
      type: 'Point',
      coordinates: [80.2359, 13.0108],
    },
    accessType: 'college',
    surfaceType: 'grass',
    pitchType: 'concrete',
    description:
      'DEMO RECORD: Sample college ground entry in Guindy for development and testing only.',
    photos: [],
    status: 'approved',
    isDemo: true,
  },
];

async function seedGrounds() {
  const mongoUri = process.env.MONGODB_URI?.trim();

  if (!mongoUri) {
    console.error(
      'Error: MONGODB_URI is required to run seedGrounds. Set it in your .env file and try again.'
    );
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    await Ground.createIndexes();

    for (const demoGround of DEMO_GROUNDS) {
      await Ground.findOneAndUpdate(
        { name: demoGround.name, isDemo: true },
        { $set: demoGround },
        { upsert: true, new: true, runValidators: true }
      );
    }

    console.log(`Seeded ${DEMO_GROUNDS.length} demo grounds (isDemo: true, status: approved).`);
  } catch (error) {
    console.error('Failed to seed grounds:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedGrounds();

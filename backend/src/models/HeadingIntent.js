import mongoose from 'mongoose';

export const ALLOWED_ARRIVAL_MINUTES = [5, 15, 30, 45, 60, 90, 120];
export const HEADING_GRACE_MINUTES = 30;
export const HEADING_GRACE_MS = HEADING_GRACE_MINUTES * 60 * 1000;

/**
 * Active state is computed rather than stored as a mutable "expired" enum:
 * an intent is active when cancelledAt is null and expiresAt > now.
 */
const headingIntentSchema = new mongoose.Schema(
  {
    ground: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ground',
      required: [true, 'ground is required'],
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'user is required'],
    },
    expectedArrivalAt: {
      type: Date,
      required: [true, 'expectedArrivalAt is required'],
    },
    expiresAt: {
      type: Date,
      required: [true, 'expiresAt is required'],
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

headingIntentSchema.index({ ground: 1, expiresAt: -1 });
headingIntentSchema.index(
  { user: 1, ground: 1 },
  {
    unique: true,
    partialFilterExpression: { cancelledAt: null },
  }
);

const HeadingIntent = mongoose.model('HeadingIntent', headingIntentSchema);

export default HeadingIntent;

import mongoose from 'mongoose';

export const CONDITION_TYPES = [
  'playable',
  'wet',
  'waterlogged',
  'lights-off',
  'unsafe',
];

export const CROWD_TYPES = ['empty', 'few', 'busy', 'full'];

export const MAX_NOTE_LENGTH = 160;
export const CONDITION_EXPIRY_MINUTES = 180; // 3 hours
export const CROWD_EXPIRY_MINUTES = 45; // 45 minutes
export const CONDITION_EXPIRY_MS = CONDITION_EXPIRY_MINUTES * 60 * 1000;
export const CROWD_EXPIRY_MS = CROWD_EXPIRY_MINUTES * 60 * 1000;

const statusReportSchema = new mongoose.Schema(
  {
    ground: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ground',
      required: [true, 'ground is required'],
      index: true,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'reportedBy is required'],
    },
    condition: {
      type: String,
      enum: {
        values: CONDITION_TYPES,
        message: `condition must be one of: ${CONDITION_TYPES.join(', ')}`,
      },
      required: [true, 'condition is required'],
    },
    crowd: {
      type: String,
      enum: {
        values: CROWD_TYPES,
        message: `crowd must be one of: ${CROWD_TYPES.join(', ')}`,
      },
      required: [true, 'crowd is required'],
    },
    note: {
      type: String,
      trim: true,
      maxlength: [
        MAX_NOTE_LENGTH,
        `note must be at most ${MAX_NOTE_LENGTH} characters`,
      ],
      default: '',
    },
    conditionExpiresAt: {
      type: Date,
      required: [true, 'conditionExpiresAt is required'],
    },
    crowdExpiresAt: {
      type: Date,
      required: [true, 'crowdExpiresAt is required'],
    },
  },
  {
    timestamps: true,
  }
);

statusReportSchema.index({ ground: 1, createdAt: -1 });
statusReportSchema.index({ ground: 1, conditionExpiresAt: -1 });
statusReportSchema.index({ ground: 1, crowdExpiresAt: -1 });

const StatusReport = mongoose.model('StatusReport', statusReportSchema);

export default StatusReport;

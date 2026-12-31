import mongoose from 'mongoose';

export const ACCESS_TYPES = [
  'public',
  'college',
  'permission-needed',
  'restricted',
];

export const SURFACE_TYPES = [
  'mud',
  'grass',
  'concrete',
  'turf',
  'mixed',
  'unknown',
];

export const PITCH_TYPES = [
  'concrete',
  'mat',
  'mud',
  'turf',
  'none',
  'unknown',
];

export const GROUND_STATUSES = ['pending', 'approved', 'rejected'];

export function isValidCoordinates(coordinates) {
  return (
    Array.isArray(coordinates) &&
    coordinates.length === 2 &&
    coordinates.every((value) => typeof value === 'number' && Number.isFinite(value)) &&
    coordinates[0] >= -180 &&
    coordinates[0] <= 180 &&
    coordinates[1] >= -90 &&
    coordinates[1] <= 90
  );
}

export function isValidHttpUrl(value) {
  if (typeof value !== 'string') {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const groundSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Ground name is required'],
      trim: true,
    },
    area: {
      type: String,
      required: [true, 'Area is required'],
      trim: true,
    },
    city: {
      type: String,
      default: 'Chennai',
      trim: true,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: [true, 'Location coordinates [longitude, latitude] are required'],
        validate: {
          validator: isValidCoordinates,
          message:
            'Coordinates must be [longitude, latitude] with longitude in [-180, 180] and latitude in [-90, 90]',
        },
      },
    },
    accessType: {
      type: String,
      enum: {
        values: ACCESS_TYPES,
        message: `accessType must be one of: ${ACCESS_TYPES.join(', ')}`,
      },
      required: [true, 'accessType is required'],
    },
    surfaceType: {
      type: String,
      enum: {
        values: SURFACE_TYPES,
        message: `surfaceType must be one of: ${SURFACE_TYPES.join(', ')}`,
      },
      default: 'unknown',
    },
    pitchType: {
      type: String,
      enum: {
        values: PITCH_TYPES,
        message: `pitchType must be one of: ${PITCH_TYPES.join(', ')}`,
      },
      default: 'unknown',
    },
    description: {
      type: String,
      trim: true,
    },
    photos: {
      type: [String],
      default: [],
      validate: {
        validator: (urls) => Array.isArray(urls) && urls.every(isValidHttpUrl),
        message: 'photos must be an array of valid http/https URL strings',
      },
    },
    status: {
      type: String,
      enum: {
        values: GROUND_STATUSES,
        message: `status must be one of: ${GROUND_STATUSES.join(', ')}`,
      },
      default: 'pending',
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: [200, 'rejectionReason must be at most 200 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

groundSchema.index({ location: '2dsphere' });
groundSchema.index({ status: 1, createdAt: -1 });

const Ground = mongoose.model('Ground', groundSchema);

export default Ground;

import mongoose from 'mongoose';

export const PRESET_TYPES = [
  'tennis-ball',
  'leather-ball',
  'small-sided',
  'custom',
];

export const MAX_BOUNDARY_NAME_LENGTH = 60;
export const MAX_BOUNDARY_DESCRIPTION_LENGTH = 300;
export const MAX_LANDMARKS = 8;
export const MAX_LANDMARK_LENGTH = 80;
export const MIN_POLYGON_POINTS = 3;
export const MAX_POLYGON_POINTS = 20;

export function isValidPolygonPoint(point) {
  return (
    Boolean(point) &&
    typeof point === 'object' &&
    !Array.isArray(point) &&
    typeof point.x === 'number' &&
    typeof point.y === 'number' &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    point.x >= 0 &&
    point.x <= 100 &&
    point.y >= 0 &&
    point.y <= 100
  );
}

export function isValidPolygonPoints(points) {
  if (!Array.isArray(points)) {
    return false;
  }
  if (points.length === 0) {
    return true;
  }
  if (
    points.length < MIN_POLYGON_POINTS ||
    points.length > MAX_POLYGON_POINTS
  ) {
    return false;
  }
  return points.every(isValidPolygonPoint);
}

const polygonPointSchema = new mongoose.Schema(
  {
    x: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    y: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
  },
  { _id: false }
);

/**
 * polygonPoints are normalized 0-100 coordinates traced manually on a simple
 * ground canvas. They are NOT GPS/map coordinates and are not to scale.
 */
const boundaryPresetSchema = new mongoose.Schema(
  {
    ground: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ground',
      required: [true, 'ground is required'],
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'createdBy is required'],
    },
    name: {
      type: String,
      required: [true, 'Boundary name is required'],
      trim: true,
      maxlength: [
        MAX_BOUNDARY_NAME_LENGTH,
        `name must be at most ${MAX_BOUNDARY_NAME_LENGTH} characters`,
      ],
    },
    presetType: {
      type: String,
      enum: {
        values: PRESET_TYPES,
        message: `presetType must be one of: ${PRESET_TYPES.join(', ')}`,
      },
      required: [true, 'presetType is required'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [
        MAX_BOUNDARY_DESCRIPTION_LENGTH,
        `description must be at most ${MAX_BOUNDARY_DESCRIPTION_LENGTH} characters`,
      ],
      default: '',
    },
    landmarks: {
      type: [String],
      default: [],
      validate: {
        validator(items) {
          return (
            Array.isArray(items) &&
            items.length <= MAX_LANDMARKS &&
            items.every(
              (item) =>
                typeof item === 'string' &&
                item.trim().length > 0 &&
                item.trim().length <= MAX_LANDMARK_LENGTH
            )
          );
        },
        message: `landmarks must contain at most ${MAX_LANDMARKS} non-empty items, each up to ${MAX_LANDMARK_LENGTH} characters`,
      },
    },
    polygonPoints: {
      type: [polygonPointSchema],
      default: [],
      validate: {
        validator: isValidPolygonPoints,
        message: `polygonPoints must be empty or have ${MIN_POLYGON_POINTS} to ${MAX_POLYGON_POINTS} points with x and y in [0, 100]`,
      },
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    lastUsedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

boundaryPresetSchema.index({ ground: 1, lastUsedAt: -1 });
boundaryPresetSchema.index({ ground: 1, createdAt: -1 });

const BoundaryPreset = mongoose.model('BoundaryPreset', boundaryPresetSchema);

export default BoundaryPreset;

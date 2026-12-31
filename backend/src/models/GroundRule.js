import mongoose from 'mongoose';

export const RULE_CATEGORIES = [
  'boundary',
  'dismissal',
  'bowling',
  'batting',
  'fielding',
  'equipment',
  'other',
];

export const RULE_TAGS = [
  'tree-is-four',
  'wall-is-six',
  'road-is-out',
  'one-bounce-out',
  'last-man-stands',
  'common-player',
  'no-lb',
  'wide-rules',
  'other',
];

export const MAX_RULE_TEXT_LENGTH = 160;

const groundRuleSchema = new mongoose.Schema(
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
    category: {
      type: String,
      enum: {
        values: RULE_CATEGORIES,
        message: `category must be one of: ${RULE_CATEGORIES.join(', ')}`,
      },
      required: [true, 'category is required'],
    },
    tag: {
      type: String,
      default: null,
      validate: {
        validator(value) {
          return value === null || RULE_TAGS.includes(value);
        },
        message: `tag must be one of: ${RULE_TAGS.join(', ')}`,
      },
    },
    text: {
      type: String,
      required: [true, 'Rule text is required'],
      trim: true,
      maxlength: [
        MAX_RULE_TEXT_LENGTH,
        `text must be at most ${MAX_RULE_TEXT_LENGTH} characters`,
      ],
    },
  },
  {
    timestamps: true,
  }
);

groundRuleSchema.index({ ground: 1, createdAt: -1 });

const GroundRule = mongoose.model('GroundRule', groundRuleSchema);

export default GroundRule;

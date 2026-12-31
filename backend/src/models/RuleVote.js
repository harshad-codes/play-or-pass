import mongoose from 'mongoose';

export const RULE_VOTE_TYPES = ['confirm', 'dispute'];

const ruleVoteSchema = new mongoose.Schema(
  {
    rule: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GroundRule',
      required: [true, 'rule is required'],
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'user is required'],
    },
    type: {
      type: String,
      enum: {
        values: RULE_VOTE_TYPES,
        message: `type must be one of: ${RULE_VOTE_TYPES.join(', ')}`,
      },
      required: [true, 'type is required'],
    },
  },
  {
    timestamps: true,
  }
);

ruleVoteSchema.index({ rule: 1, user: 1 }, { unique: true });

const RuleVote = mongoose.model('RuleVote', ruleVoteSchema);

export default RuleVote;

import mongoose from 'mongoose';

export const CONFIRMATION_TYPES = ['confirm', 'dispute'];

const confirmationSchema = new mongoose.Schema(
  {
    report: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StatusReport',
      required: [true, 'report is required'],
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
        values: CONFIRMATION_TYPES,
        message: `type must be one of: ${CONFIRMATION_TYPES.join(', ')}`,
      },
      required: [true, 'type is required'],
    },
  },
  {
    timestamps: true,
  }
);

confirmationSchema.index({ report: 1, user: 1 }, { unique: true });

const Confirmation = mongoose.model('Confirmation', confirmationSchema);

export default Confirmation;

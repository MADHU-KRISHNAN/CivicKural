const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Report',
      default: null,
    },
    reportCode: {
      type: String,
      default: null,
    },
    type: {
      type: String,
      enum: [
        'ASSIGNED',
        'SLA_BREACH_L1',
        'SLA_BREACH_L2',
        'MANUAL_ESCALATION',
        'PROOF_SUBMITTED',
        'RESOLUTION_VERIFIED',
        'RESOLUTION_REJECTED',
        'HOTSPOT_ALERT',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    escalationLevel: {
      type: Number,
      default: 0,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
    emailStatus: {
      type: String,
      enum: ['skipped', 'sent', 'failed'],
      default: 'skipped',
    },
    dedupeKey: {
      type: String,
      unique: true,
      sparse: true,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ reportId: 1, type: 1 });

notificationSchema.methods.toJSON = function () {
  const obj = this.toObject();
  obj.id = obj._id.toString();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('Notification', notificationSchema);

const mongoose = require('mongoose');

const hotspotClusterSchema = new mongoose.Schema(
  {
    clusterId: {
      type: String,
      required: true,
    },
    windowDays: {
      type: Number,
      enum: [7, 30, 90],
      default: 30,
    },
    epsMeters: {
      type: Number,
      default: 150,
    },
    minSamples: {
      type: Number,
      default: 3,
    },
    category: {
      type: String,
      required: true,
    },
    tier2: {
      type: String,
      default: 'Municipal Operations',
    },
    centroid: {
      latitude: { type: Number, required: true },
      longitude: { type: Number, required: true },
    },
    addressLabel: {
      type: String,
      default: '',
    },
    radiusMeters: {
      type: Number,
      default: 75,
    },
    reportCount: {
      type: Number,
      default: 0,
    },
    totalConfirmations: {
      type: Number,
      default: 0,
    },
    unresolvedCount: {
      type: Number,
      default: 0,
    },
    breachedCount: {
      type: Number,
      default: 0,
    },
    avgPriorityScore: {
      type: Number,
      default: 50,
    },
    riskScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    severity: {
      type: String,
      enum: ['CRITICAL', 'HIGH', 'MODERATE'],
      default: 'MODERATE',
    },
    reportIds: [{ type: String }],
    engineSource: {
      type: String,
      enum: ['python_dbscan', 'js_fallback'],
      default: 'python_dbscan',
    },
    computedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

hotspotClusterSchema.index({ windowDays: 1, riskScore: -1 });
hotspotClusterSchema.index({ windowDays: 1, category: 1 });

hotspotClusterSchema.methods.toJSON = function () {
  const obj = this.toObject();
  obj.id = obj._id.toString();
  delete obj.__v;
  return obj;
};

module.exports = mongoose.model('HotspotCluster', hotspotClusterSchema);

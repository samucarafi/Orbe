import mongoose, { Schema, type Model } from "mongoose";

export interface MarketApiCacheDocument extends mongoose.Document {
  cacheKey: string;
  slot: string;
  payload: unknown;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const MarketApiCacheSchema = new Schema<MarketApiCacheDocument>({
  cacheKey: { type: String, required: true },
  slot: { type: String, required: true },
  payload: { type: Schema.Types.Mixed, required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
MarketApiCacheSchema.index({ cacheKey: 1, slot: 1 }, { unique: true });
MarketApiCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default (mongoose.models.MarketApiCache as Model<MarketApiCacheDocument>) || mongoose.model<MarketApiCacheDocument>("MarketApiCache", MarketApiCacheSchema);

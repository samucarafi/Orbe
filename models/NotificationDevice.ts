import mongoose, { Schema, type Model } from "mongoose";

export type NotificationPlatform = "web" | "android";

export interface NotificationDeviceDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  token: string;
  platform: NotificationPlatform;
  userAgent?: string;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationDeviceSchema = new Schema<NotificationDeviceDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  token: { type: String, required: true, trim: true },
  platform: { type: String, enum: ["web", "android"], required: true },
  userAgent: { type: String, maxlength: 500 },
  lastSeenAt: { type: Date, default: Date.now },
}, { timestamps: true });

NotificationDeviceSchema.index({ token: 1 }, { unique: true });
NotificationDeviceSchema.index({ userId: 1, platform: 1 });

const NotificationDevice =
  (mongoose.models.NotificationDevice as Model<NotificationDeviceDocument>) ||
  mongoose.model<NotificationDeviceDocument>("NotificationDevice", NotificationDeviceSchema);

export default NotificationDevice;

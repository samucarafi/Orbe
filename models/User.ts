import mongoose, { Schema, type Model } from "mongoose";

export type UserPlan = "free" | "plus";
export type UserStatus = "active" | "pending" | "blocked";

export interface UserDocument extends mongoose.Document {
  name: string;
  email: string;
  passwordHash?: string;
  plan: UserPlan;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, select: false },
    plan: { type: String, enum: ["free", "plus"], default: "free" },
    status: {
      type: String,
      enum: ["active", "pending", "blocked"],
      default: "active",
    },
  },
  { timestamps: true },
);

const User =
  (mongoose.models.User as Model<UserDocument>) ||
  mongoose.model<UserDocument>("User", UserSchema);
export default User;

import mongoose, { Schema, type Model } from "mongoose";


export const ACCOUNT_TYPES = [
  "checking",
  "savings",
  "cash",
  "investment",
  "other",
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];


export interface AccountDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  institution?: string;
  type: AccountType;
  initialBalanceCents: number;
  currency: string;
  color: string;
  icon?: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}


const AccountSchema = new Schema<AccountDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    institution: { type: String, trim: true, maxlength: 100 },
    type: { type: String, enum: ACCOUNT_TYPES, required: true },
    initialBalanceCents: { type: Number, required: true, default: 0 },
    currency: { type: String, required: true, default: "BRL", uppercase: true, minlength: 3, maxlength: 3 },
    color: { type: String, required: true, default: "#64748b" },
    icon: { type: String, trim: true },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true },
);

AccountSchema.index({ userId: 1, name: 1 });
AccountSchema.index({ userId: 1, isArchived: 1 });


const Account = (mongoose.models.Account as Model<AccountDocument>) || mongoose.model<AccountDocument>("Account", AccountSchema);
export default Account;

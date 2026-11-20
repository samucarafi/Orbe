import mongoose, { Schema, type Model } from "mongoose";


export const CATEGORY_TYPES = ["income", "expense"] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];


export interface CategoryDocument extends mongoose.Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  type: CategoryType;
  color: string;
  icon?: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}


const CategorySchema = new Schema<CategoryDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 50 },
    type: { type: String, enum: CATEGORY_TYPES, required: true },
    color: { type: String, default: "#64748b" },
    icon: { type: String, trim: true },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);
CategorySchema.index({ userId: 1, type: 1, name: 1 }, { unique: true });


const Category = (mongoose.models.Category as Model<CategoryDocument>) || mongoose.model<CategoryDocument>("Category", CategorySchema);
export default Category;

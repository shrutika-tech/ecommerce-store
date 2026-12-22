import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      enum: ['Laptops', 'Audio', 'Monitors', 'Peripherals', 'Power'],
      index: true,
    },
    brand: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
      index: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
      index: true,
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    imageUrl: {
      type: String,
      required: true,
      trim: true,
    },
    imageSource: {
      type: String,
      default: 'Local studio product image',
      trim: true,
    },
    specs: {
      type: Map,
      of: String,
      default: {},
    },
    tags: {
      type: [String],
      default: [],
    },
    isSample: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        if (ret.specs instanceof Map) {
          ret.specs = Object.fromEntries(ret.specs);
        }
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform: (_doc, ret) => {
        if (ret.specs instanceof Map) {
          ret.specs = Object.fromEntries(ret.specs);
        }
        return ret;
      },
    },
  }
);

productSchema.index({ name: 'text', description: 'text', brand: 'text', tags: 'text' });

export const Product = mongoose.model('Product', productSchema);

import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Product } from '../models/Product.js';
import { Review } from '../models/Review.js';
import { sampleProducts } from './productsData.js';

const SAMPLE_REVIEW_ENTRIES = [
  {
    sampleKey: 'sample-swift-go-1',
    slug: 'swift-go-14-oled-ryzen-5',
    authorName: 'Sample entry A',
    rating: 4,
    comment: 'Seeded sample review illustrating the layout for laptop feedback. Not a real buyer testimonial.',
  },
  {
    sampleKey: 'sample-thinkpad-e14-1',
    slug: 'thinkpad-e14-gen-5-i5',
    authorName: 'Sample entry B',
    rating: 5,
    comment: 'Seeded sample review showing how buyer ratings render alongside technical specs. Sample data only.',
  },
  {
    sampleKey: 'sample-wh-ch720n-1',
    slug: 'wh-ch720n-wireless-anc-headphones',
    authorName: 'Sample entry C',
    rating: 4,
    comment: 'Seeded sample review for headphones category display. Replace or supplement with real customer reviews.',
  },
  {
    sampleKey: 'sample-dell-u2723qe-1',
    slug: 'ultrasharp-u2723qe-27-4k-ips',
    authorName: 'Sample entry D',
    rating: 5,
    comment: 'Seeded sample review demonstrating the Sample data badge required by specs.md.',
  },
  {
    sampleKey: 'sample-keychron-k2-1',
    slug: 'keychron-k2-pro-75-tactile',
    authorName: 'Sample entry E',
    rating: 4,
    comment: 'Seeded sample review for peripherals display verification. Sample data only.',
  },
  {
    sampleKey: 'sample-anker-100w-1',
    slug: 'anker-100w-gan-ii-charger',
    authorName: 'Sample entry F',
    rating: 5,
    comment: 'Seeded sample review showing power accessory rating formatting. Sample data only.',
  },
];

export async function seedProducts({ disconnect = false } = {}) {
  let upserted = 0;
  let updated = 0;

  for (const item of sampleProducts) {
    const result = await Product.updateOne(
      { slug: item.slug },
      { $set: item },
      { upsert: true, runValidators: true }
    );
    if (result.upsertedCount > 0) upserted += 1;
    else if (result.modifiedCount > 0) updated += 1;
  }

  let sampleReviewsUpserted = 0;
  for (const entry of SAMPLE_REVIEW_ENTRIES) {
    const product = await Product.findOne({ slug: entry.slug });
    if (!product) continue;
    const res = await Review.updateOne(
      { sampleKey: entry.sampleKey },
      {
        $set: {
          productId: product._id,
          userId: null,
          authorName: entry.authorName,
          rating: entry.rating,
          comment: entry.comment,
          isSample: true,
          sampleKey: entry.sampleKey,
        },
      },
      { upsert: true, runValidators: true }
    );
    if (res.upsertedCount > 0) sampleReviewsUpserted += 1;
  }

  if (disconnect) {
    await mongoose.disconnect();
  }

  return {
    total: sampleProducts.length,
    upserted,
    updated,
    sampleReviewsTotal: SAMPLE_REVIEW_ENTRIES.length,
    sampleReviewsUpserted,
  };
}

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/src/seed/seed.js');

if (isDirectRun) {
  connectDB()
    .then(async () => {
      const stats = await seedProducts({ disconnect: true });
      console.log(
        `Seed complete: ${stats.total} sample products (${stats.upserted} inserted, ${stats.updated} updated), ${stats.sampleReviewsTotal} sample reviews (${stats.sampleReviewsUpserted} inserted).`
      );
    })
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exit(1);
    });
}

import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';

function getArgEmail() {
  const idx = process.argv.indexOf('--email');
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].trim().toLowerCase();
  }
  return '';
}

async function run() {
  await connectDB();

  const promoteEmail = getArgEmail();
  if (promoteEmail) {
    const user = await User.findOneAndUpdate(
      { email: promoteEmail },
      { $set: { role: 'admin' } },
      { new: true }
    );
    if (!user) {
      throw new Error(`No user found with email "${promoteEmail}". Register that account first.`);
    }
    console.log(`Promoted "${user.email}" to admin.`);
    await mongoose.disconnect();
    return;
  }

  const name = String(process.env.ADMIN_SEED_NAME || 'Store Admin').trim();
  const email = String(process.env.ADMIN_SEED_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_SEED_PASSWORD || '');

  if (!email || password.length < 8) {
    throw new Error(
      'Either pass "--email you@example.com" to promote an existing account, or set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD (8+ chars) in server/.env.'
    );
  }

  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = 'admin';
    await existing.save();
    console.log(`Existing account "${email}" promoted to admin.`);
  } else {
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({ name, email, passwordHash, role: 'admin' });
    console.log(`Created admin account "${email}".`);
  }

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Admin seed failed:', err.message);
  process.exit(1);
});

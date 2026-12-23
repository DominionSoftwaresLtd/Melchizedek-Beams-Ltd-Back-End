// Create an admin account, or reset an existing admin's password, without touching any content.
//   npm run create-admin                       → uses ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD from .env
//   npm run create-admin -- email password     → explicit values
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../models/User.js';

dotenv.config();

const [argEmail, argPassword] = process.argv.slice(2);
const email = (argEmail || process.env.ADMIN_EMAIL || '').toLowerCase().trim();
const password = argPassword || process.env.ADMIN_PASSWORD || '';
const name = process.env.ADMIN_NAME || 'Melchizedeck Beams Admin';

if (!email || password.length < 10) {
  console.error('Provide an admin email and a password of at least 10 characters (in .env or as arguments).');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI);
const user = await User.findOne({ email }).select('+password');
if (user) {
  user.password = password;
  user.role = 'admin';
  user.mustChangePassword = false;
  await user.save();
  console.log(`✅ Updated admin ${email} (role set to admin, password reset).`);
} else {
  await User.create({ name, email, password, role: 'admin' });
  console.log(`✅ Created admin ${email}.`);
}
await mongoose.disconnect();

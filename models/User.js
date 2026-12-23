import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const progressSchema = new mongoose.Schema({
  programmeId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Programme' },
  programmeName:    String,
  enrolledAt:       { type: Date, default: Date.now },
  completedModules: [String],
  totalModules:     { type: Number, default: 0 },
  percentComplete:  { type: Number, default: 0 },
  certificateIssued:   { type: Boolean, default: false },
  certificateIssuedAt: Date,
  completedAt:      Date,
}, { _id: false });

const userSchema = new mongoose.Schema({
  name:  { type: String, required: [true, 'Please add a name'], trim: true },
  email: { type: String, required: [true, 'Please add an email'], unique: true, lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Please add a valid email'] },
  // Accounts created with Google have no password until they set one via "Forgot password".
  password: { type: String, required: [function () { return !this.googleId; }, 'Please add a password'], minlength: 6, select: false },
  googleId: { type: String, index: { unique: true, sparse: true } },
  avatar:   String,
  lastLoginAt: Date,
  loginCount:  { type: Number, default: 0 },
  role:     { type: String, enum: ['admin', 'student'], default: 'student' },
  phone:    String,
  registrationId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Registration' },
  progress:          [progressSchema],
  mustChangePassword:{ type: Boolean, default: false },
  // Password reset
  resetToken:        String,
  resetTokenExpiry:  Date,
}, { timestamps: true });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.matchPassword = async function (entered) {
  if (!this.password || !entered) return false;
  return await bcrypt.compare(entered, this.password);
};

const User = mongoose.model('User', userSchema);
export default User;

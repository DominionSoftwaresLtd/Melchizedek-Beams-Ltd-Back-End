import mongoose from 'mongoose';

// Wrap any `$`-prefixed operator smuggled in through request bodies/queries
// (e.g. {"otp": {"$ne": ""}}) in $eq so it is matched literally, never executed.
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;

import mongoose from 'mongoose';

const gallerySchema = new mongoose.Schema({
  // Only the image is required: the admin gallery is upload-and-arrange.
  imageUrl: {
    type: String,
    required: [true, 'Please add an image'],
  },
  title:    { type: String, trim: true, default: '' },
  category: { type: String, trim: true },
  caption:  { type: String },
  order:    { type: Number, default: 0 },
}, {
  timestamps: true,
});

const Gallery = mongoose.model('Gallery', gallerySchema);

export default Gallery;

import mongoose from 'mongoose';

const httpUrl = {
  validator: (v) => !v || /^https?:\/\//i.test(v),
  message: 'Links must start with http:// or https://',
};

const resourceSchema = new mongoose.Schema({
  title:       { type: String, required: [true, 'Please add a title'], trim: true, maxlength: 160 },
  description: { type: String, trim: true, default: '', maxlength: 1000 },
  // PDF = uploaded document, Video = YouTube (or other) link, Photo = album, Link = website
  kind: {
    type: String,
    enum: ['PDF', 'Video', 'Photo', 'Link'],
    required: true,
  },
  // The document, video or website address. For a photo album this is the cover.
  url:       { type: String, required: [true, 'Please add a file or link'], validate: httpUrl },
  // Optional cover image for documents and links.
  thumbnail: { type: String, default: '', validate: httpUrl },
  // Photo albums: every photo, cover first.
  images: {
    type: [String],
    default: [],
    validate: [
      { validator: (v) => v.length <= 40, message: 'An album can have at most 40 photos' },
      { validator: (v) => v.every((u) => /^https?:\/\//i.test(u)), message: 'Invalid photo address' },
    ],
  },
  fileSize:  { type: Number },
  published: { type: Boolean, default: true },
  downloads: { type: Number, default: 0 },
}, { timestamps: true });

const Resource = mongoose.model('Resource', resourceSchema);

export default Resource;

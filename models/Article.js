import mongoose from 'mongoose';

const articleSchema = new mongoose.Schema({
  title: { type: String, required: [true, 'Please add an article title'], trim: true },
  slug:  { type: String, unique: true },
  type: {
    type: String,
    enum: ['Article', 'Devotional', 'Event'],
    default: 'Event',
  },
  category: {
    type: String,
    enum: ['Announcements', 'Study Notes', 'Devotionals', 'Discipleship Insights', 'Events'],
    default: 'Events',
  },
  author:       { type: String, default: 'Melchizedeck Beams' },
  readTime:     { type: String, default: '5 min' },
  featuredImage:{ type: String, default: '' },
  // Extra photos shown as a gallery on the post page (the cover is featuredImage).
  images:       {
    type: [String],
    default: [],
    validate: { validator: (v) => v.length <= 20, message: 'A post can have at most 20 photos' },
  },
  summary:      { type: String, trim: true },
  content:      { type: String, required: true },
  // Event-specific fields
  eventDate:    { type: Date },
  eventVenue:   { type: String },
  published:    { type: Boolean, default: false },
  views:        { type: Number, default: 0 },
}, { timestamps: true });

// Listings need a short summary; derive one from the text when none is given.
articleSchema.pre('validate', function (next) {
  if (!this.summary && this.content) {
    const text = this.content.replace(/\s+/g, ' ').trim();
    this.summary = text.length > 180 ? `${text.slice(0, 177).replace(/\s+\S*$/, '')}…` : text;
  }
  next();
});

articleSchema.pre('save', async function (next) {
  if (!this.slug) {
    const base = this.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'post';
    // Two posts may share a title (e.g. a yearly event); keep slugs unique.
    const taken = await this.constructor.exists({ slug: base });
    this.slug = taken ? `${base}-${Date.now().toString(36)}` : base;
  }
  next();
});

const Article = mongoose.model('Article', articleSchema);
export default Article;

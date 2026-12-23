import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import Gallery from '../models/Gallery.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();
const UPLOADS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads', 'gallery');
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// GET /api/gallery — public, in the order the admin arranged
router.get('/', async (req, res) => {
  try {
    const images = await Gallery.find().sort({ order: 1, createdAt: -1 });
    res.json({ success: true, data: images });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/gallery — admin: add an uploaded image (goes to the front)
router.post('/', protect, authorize('admin'), async (req, res) => {
  try {
    const imageUrl = str(req.body.imageUrl);
    if (!imageUrl) return res.status(400).json({ success: false, message: 'Please upload an image' });
    const first = await Gallery.findOne().sort({ order: 1 }).select('order');
    const image = await Gallery.create({
      imageUrl,
      title: str(req.body.title).slice(0, 120),
      order: first ? first.order - 1 : 0,
    });
    res.status(201).json({ success: true, data: image });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// PUT /api/gallery/order — admin: save a new arrangement { ids: [...] }
router.put('/order', protect, authorize('admin'), async (req, res) => {
  try {
    const ids = Array.isArray(req.body.ids) ? req.body.ids.filter((id) => mongoose.isValidObjectId(id)) : [];
    if (!ids.length) return res.status(400).json({ success: false, message: 'No images to reorder' });
    await Gallery.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { order: i } } })));
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/gallery/:id — admin: remove from the gallery (and the uploaded file, if stored locally)
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(404).json({ success: false, message: 'Image not found' });
    const image = await Gallery.findByIdAndDelete(req.params.id);
    if (!image) return res.status(404).json({ success: false, message: 'Image not found' });

    const m = image.imageUrl.match(/\/uploads\/gallery\/([\w.-]+)$/);
    if (m && !(await Gallery.exists({ imageUrl: image.imageUrl }))) {
      await fs.unlink(path.join(UPLOADS, path.basename(m[1]))).catch(() => {});
    }
    res.json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

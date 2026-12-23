import express from 'express';
import mongoose from 'mongoose';
import Resource from '../models/Resource.js';

import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

const adminOnly = [protect, authorize('admin')];

// Public list shows published items; ?all=true (admin only) includes hidden ones.
router.get('/', (req, res, next) => (req.query.all === 'true'
  ? protect(req, res, () => authorize('admin')(req, res, next))
  : next()), async (req, res) => {
  try {
    const filter = req.query.all === 'true' ? {} : { published: true };
    if (req.query.kind) filter.kind = String(req.query.kind);
    const resources = await Resource.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, data: resources });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Count an open/download and return the item.
router.get('/:id/download', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Resource not found' });
    }
    const resource = await Resource.findOneAndUpdate(
      { _id: req.params.id, published: true },
      { $inc: { downloads: 1 } },
      { new: true },
    );
    if (!resource) return res.status(404).json({ success: false, message: 'Resource not found' });
    res.json({ success: true, data: resource });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post('/', adminOnly, async (req, res) => {
  try {
    const { title, description, kind, url, thumbnail, images, fileSize, published } = req.body;
    const resource = await Resource.create({ title, description, kind, url, thumbnail, images, fileSize, published });
    res.status(201).json({ success: true, data: resource });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

router.put('/:id', adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Resource not found' });
    }
    const resource = await Resource.findById(req.params.id);
    if (!resource) return res.status(404).json({ success: false, message: 'Resource not found' });

    const allowed = ['title', 'description', 'kind', 'url', 'thumbnail', 'images', 'fileSize', 'published'];
    allowed.forEach((k) => { if (req.body[k] !== undefined) resource.set(k, req.body[k]); });
    await resource.save();
    res.json({ success: true, data: resource });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

router.delete('/:id', adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Resource not found' });
    }
    const resource = await Resource.findByIdAndDelete(req.params.id);
    if (!resource) return res.status(404).json({ success: false, message: 'Resource not found' });
    res.json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

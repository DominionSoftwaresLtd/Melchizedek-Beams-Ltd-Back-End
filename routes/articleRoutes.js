import express from 'express';
import mongoose from 'mongoose';
import Article from '../models/Article.js';

import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// Get all articles
router.get('/', async (req, res) => {
  try {
    const { category, published } = req.query;
    const filter = {};
    
    if (category) filter.category = category;
    if (published !== undefined) filter.published = published === 'true';

    const articles = await Article.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, count: articles.length, data: articles });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get single article
router.get('/:id', async (req, res) => {
  try {
    const article = await Article.findOneAndUpdate(
      mongoose.isValidObjectId(req.params.id) ? { _id: req.params.id } : { slug: String(req.params.id) },
      { $inc: { views: 1 } },
      { new: true }
    );

    if (!article) {
      return res.status(404).json({ success: false, message: 'Article not found' });
    }

    res.json({ success: true, data: article });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Create article
router.post('/', protect, authorize('admin'), async (req, res) => {
  try {
    const article = await Article.create(req.body);
    res.status(201).json({ success: true, data: article });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// Update article (load + save so validation and the summary/slug hooks run)
router.put('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const article = await Article.findById(req.params.id);

    if (!article) {
      return res.status(404).json({ success: false, message: 'Article not found' });
    }

    const { _id, slug, views, createdAt, updatedAt, ...changes } = req.body;
    // A new text gets a fresh summary unless one is supplied.
    if (changes.content !== undefined && changes.summary === undefined) changes.summary = '';
    article.set(changes);
    await article.save();

    res.json({ success: true, data: article });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// Delete article
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const article = await Article.findByIdAndDelete(req.params.id);

    if (!article) {
      return res.status(404).json({ success: false, message: 'Article not found' });
    }

    res.json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

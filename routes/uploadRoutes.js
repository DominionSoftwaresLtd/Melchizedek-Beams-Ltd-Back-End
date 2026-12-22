import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { v2 as cloudinary } from 'cloudinary';
import { protect, authorize } from '../middleware/auth.js';

const router    = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_DIR  = path.join(__dirname, '..', 'uploads');

// Cloudinary is used automatically when CLOUDINARY_URL is set (recommended on
// Render / Railway / Heroku, whose disks are wiped on every deploy). Without it,
// files are written to ./uploads — fine on a VPS with a persistent disk.
const useCloudinary = Boolean(process.env.CLOUDINARY_URL);
if (useCloudinary) cloudinary.config({ secure: true });

if (!useCloudinary) {
  ['gallery', 'articles'].forEach((folder) => {
    fs.mkdirSync(path.join(BASE_DIR, folder), { recursive: true });
  });
}

// SVG is deliberately excluded: it can carry script and would be served from our origin.
const ALLOWED = {
  'image/jpeg': '.jpg',
  'image/png':  '.png',
  'image/gif':  '.gif',
  'image/webp': '.webp',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Number(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED[file.mimetype]) cb(null, true);
    else cb(new Error('Only JPG, PNG, GIF or WebP images are allowed'), false);
  },
});

const publicBase = (req) =>
  (process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

const uploadToCloudinary = (buffer, folder) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder: `melchizedek/${folder}`, resource_type: 'image' }, (err, result) =>
        err ? reject(err) : resolve(result))
      .end(buffer);
  });

// ── POST /api/upload?type=gallery|articles  (admin only) ───────────
router.post('/', protect, authorize('admin'), upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file received' });
  }

  const folder = req.query.type === 'gallery' ? 'gallery' : 'articles';

  try {
    if (useCloudinary) {
      const result = await uploadToCloudinary(req.file.buffer, folder);
      return res.json({ success: true, url: result.secure_url, filename: result.public_id, size: result.bytes });
    }

    const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ALLOWED[req.file.mimetype]}`;
    await fs.promises.writeFile(path.join(BASE_DIR, folder, filename), req.file.buffer);
    res.json({
      success:  true,
      url:      `${publicBase(req)}/uploads/${folder}/${filename}`,
      filename,
      size:     req.file.size,
    });
  } catch (err) {
    console.error('Upload failed:', err);
    res.status(500).json({ success: false, message: 'Upload failed. Please try again.' });
  }
});

// ── Multer error handler ──────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
  res.status(400).json({ success: false, message: err.message || 'Upload error' });
});

export default router;

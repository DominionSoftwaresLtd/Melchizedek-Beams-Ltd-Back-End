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
  ['gallery', 'articles', 'resources'].forEach((folder) => {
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

// PDFs are accepted only for the Resources library.
const PDF_TYPE   = 'application/pdf';
const IMAGE_MAX  = Number(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024;
const PDF_MAX    = Number(process.env.MAX_PDF_SIZE) || 25 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Math.max(IMAGE_MAX, PDF_MAX) },
  fileFilter: (req, file, cb) => {
    if (ALLOWED[file.mimetype]) cb(null, true);
    else if (file.mimetype === PDF_TYPE && req.query.type === 'resources') cb(null, true);
    else cb(new Error(req.query.type === 'resources'
      ? 'Only PDF documents or JPG, PNG, GIF, WebP images are allowed'
      : 'Only JPG, PNG, GIF or WebP images are allowed'), false);
  },
});

const publicBase = (req) =>
  (process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

const uploadToCloudinary = (buffer, folder, resourceType = 'image') =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder: `melchizedek/${folder}`, resource_type: resourceType }, (err, result) =>
        err ? reject(err) : resolve(result))
      .end(buffer);
  });

// ── POST /api/upload?type=gallery|articles|resources  (admin only) ───────────
router.post('/', protect, authorize('admin'), upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file received' });
  }

  const folder = ['gallery', 'resources'].includes(req.query.type) ? req.query.type : 'articles';
  const isPdf  = req.file.mimetype === PDF_TYPE;

  if (!isPdf && req.file.size > IMAGE_MAX) {
    return res.status(400).json({ success: false, message: `Images must be under ${Math.round(IMAGE_MAX / 1048576)} MB` });
  }
  // Check the bytes really are a PDF, not another file renamed.
  if (isPdf && req.file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    return res.status(400).json({ success: false, message: 'That file is not a valid PDF' });
  }

  try {
    if (useCloudinary) {
      const result = await uploadToCloudinary(req.file.buffer, folder, isPdf ? 'raw' : 'image');
      return res.json({ success: true, url: result.secure_url, filename: result.public_id, size: result.bytes });
    }

    const ext = isPdf ? '.pdf' : ALLOWED[req.file.mimetype];
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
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

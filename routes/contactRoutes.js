import express from 'express';
import Contact from '../models/Contact.js';
import { protect, authorize } from '../middleware/auth.js';
import { sendContactConfirmation, sendContactNotification } from '../utils/email.js';
import { sendContactWhatsApp } from '../utils/whatsapp.js';

const router = express.Router();

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// GET /api/contact  — admin only
router.get('/', protect, authorize('admin'), async (req, res) => {
  try {
    const contacts = await Contact.find().sort({ createdAt: -1 });
    res.json({ success: true, count: contacts.length, data: contacts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/contact  — public
router.post('/', async (req, res) => {
  // Honeypot: real visitors never see or fill the "website" field.
  // Pretend success so bots don't learn to avoid it.
  if (str(req.body?.website)) {
    return res.status(201).json({ success: true, message: 'Message sent successfully!' });
  }

  let contact;
  try {
    // Only accept the public fields — never status or timestamps from the client
    contact = await Contact.create({
      fullName: str(req.body?.fullName),
      email:    str(req.body?.email).toLowerCase(),
      phone:    str(req.body?.phone) || undefined,
      subject:  str(req.body?.subject) || undefined,
      message:  str(req.body?.message),
    });
  } catch (err) {
    const message = err.name === 'ValidationError'
      ? Object.values(err.errors)[0]?.message || 'Please check the form and try again.'
      : 'We could not send your message right now. Please try again shortly.';
    return res.status(err.name === 'ValidationError' ? 400 : 500).json({ success: false, message });
  }

  res.status(201).json({ success: true, message: 'Message sent successfully!' });

  // Notifications go out after the response so the visitor never waits on SMTP or WhatsApp.
  // The message is already saved and visible in the admin dashboard either way.
  const results = await Promise.allSettled([
    sendContactNotification(contact),
    sendContactConfirmation({ name: contact.fullName, email: contact.email, subject: contact.subject }),
    sendContactWhatsApp(contact),
  ]);
  const labels = ['admin notification email', 'confirmation email', 'WhatsApp alert'];
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.warn(`Contact ${labels[i]} failed:`, r.reason?.message);
  });
});

// PATCH /api/contact/:id/status  — admin: set New / Read / Responded
router.patch('/:id/status', protect, authorize('admin'), async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!['New', 'Read', 'Responded'].includes(status))
      return res.status(400).json({ success: false, message: 'Invalid status' });
    const contact = await Contact.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!contact)
      return res.status(404).json({ success: false, message: 'Message not found' });
    res.json({ success: true, data: contact });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/contact/:id/read  — admin: mark as read
router.patch('/:id/read', protect, authorize('admin'), async (req, res) => {
  try {
    const contact = await Contact.findByIdAndUpdate(
      req.params.id,
      { status: 'Read' },
      { new: true }
    );
    if (!contact)
      return res.status(404).json({ success: false, message: 'Message not found' });
    res.json({ success: true, data: contact });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/contact/:id  — admin
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    await Contact.findByIdAndDelete(req.params.id);
    res.json({ success: true, data: {} });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

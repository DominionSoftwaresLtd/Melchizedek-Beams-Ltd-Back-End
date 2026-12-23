import mongoose from 'mongoose';

export const CONTACT_SUBJECTS = [
  'General Enquiry',
  'Programme Information',
  'Partnership',
  'Prayer Request',
  'Feedback',
  'Complaint',
];

const contactSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: [true, 'Please add your full name'],
    trim: true,
    maxlength: [100, 'Name is too long'],
  },
  email: {
    type: String,
    required: [true, 'Please add an email'],
    trim: true,
    lowercase: true,
    maxlength: [200, 'Email is too long'],
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Please add a valid email'],
  },
  phone: {
    type: String,
    trim: true,
    maxlength: [30, 'Phone number is too long'],
  },
  subject: {
    type: String,
    required: true,
    enum: { values: CONTACT_SUBJECTS, message: 'Please choose a valid subject' },
    default: 'General Enquiry',
  },
  message: {
    type: String,
    required: [true, 'Please add a message'],
    trim: true,
    minlength: [10, 'Please write a little more (at least 10 characters)'],
    maxlength: [5000, 'Message is too long (5,000 characters max)'],
  },
  status: {
    type: String,
    enum: ['New', 'Read', 'Responded'],
    default: 'New',
  },
}, {
  timestamps: true,
});

const Contact = mongoose.model('Contact', contactSchema);

export default Contact;

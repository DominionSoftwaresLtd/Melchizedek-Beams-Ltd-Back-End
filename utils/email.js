import nodemailer from 'nodemailer';

// Create reusable transporter
const createTransporter = () => {
  // Use Gmail in production — swap for any SMTP in .env
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: false,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD,
    },
  });
};

// First origin in FRONTEND_URL (which may be a comma-separated list)
const SITE_URL = ((process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0] || '').trim().replace(/\/+$/, '');

// Escape user-supplied values before putting them in HTML emails
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const FROM = `"Melchizedeck Beams Ltd" <${process.env.EMAIL_FROM || 'info@melchizedeckbeams.co.ke'}>`;

// ── Generic send helper ───────────────────────────────────────────
export const sendEmail = async ({ to, subject, html, text, replyTo }) => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
    throw new Error('Email is not configured (set EMAIL_USER and EMAIL_PASSWORD)');
  }
  const transporter = createTransporter();
  await transporter.sendMail({ from: FROM, to, subject, html, text, replyTo });
};

// Where new contact-form messages are delivered. Comma-separated list allowed.
const ADMIN_INBOX = process.env.CONTACT_INBOX || process.env.ADMIN_EMAIL || process.env.EMAIL_USER;

// ── Welcome / account created email ──────────────────────────────
export const sendWelcomeEmail = async ({ name, email, tempPassword, programmeName }) => {
  await sendEmail({
    to: email,
    subject: 'Your Melchizedeck Beams Account Has Been Created',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
        <div style="background:#011A42;padding:24px 32px;text-align:center;">
          <h1 style="color:#fff;font-size:22px;margin:0;">Melchizedeck Beams Ltd</h1>
          <p style="color:#F0B523;font-size:13px;margin:4px 0 0;">Equipping Believers, Beam by Beam</p>
        </div>
        <div style="padding:32px;">
          <p style="font-size:15px;color:#374151;">Dear <strong>${esc(name)}</strong>,</p>
          <p style="color:#374151;">Your application for <strong>${esc(programmeName)}</strong> has been <span style="color:#16a34a;font-weight:bold;">approved</span>!</p>
          <p style="color:#374151;">Your student account has been created. Here are your login details:</p>
          <div style="background:#F7F5EF;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:16px 0;">
            <p style="margin:4px 0;font-size:14px;"><strong>Email:</strong> ${esc(email)}</p>
            <p style="margin:4px 0;font-size:14px;"><strong>Temporary Password:</strong> <code style="background:#e5e7eb;padding:2px 6px;border-radius:4px;">${esc(tempPassword)}</code></p>
          </div>
          <p style="color:#6b7280;font-size:13px;">Please log in and change your password immediately.</p>
          <a href="${SITE_URL}/signin"
            style="display:inline-block;background:#F0B523;color:#011A42;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold;margin-top:8px;">
            Sign In Now
          </a>
          <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;">
          <p style="color:#9ca3af;font-size:12px;">If you have questions, reply to this email or call +254785664087.</p>
        </div>
      </div>`,
  });
};

// ── OTP email ─────────────────────────────────────────────────────
export const sendOtpEmail = async ({ name, email, otp }) => {
  await sendEmail({
    to: email,
    subject: 'Your Password Reset Code — Melchizedeck Beams',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
        <div style="background:#011A42;padding:20px 32px;text-align:center;">
          <h2 style="color:#fff;margin:0;font-size:18px;">Password Reset</h2>
        </div>
        <div style="padding:28px;">
          <p style="color:#374151;">Hi <strong>${esc(name || 'there')}</strong>,</p>
          <p style="color:#374151;">Use the code below to reset your password. It expires in <strong>15 minutes</strong>.</p>
          <div style="text-align:center;margin:24px 0;">
            <span style="display:inline-block;background:#011A42;color:#F0B523;font-size:32px;font-weight:900;letter-spacing:10px;padding:16px 32px;border-radius:12px;">
              ${otp}
            </span>
          </div>
          <p style="color:#6b7280;font-size:13px;">If you did not request this reset, you can safely ignore this email.</p>
        </div>
      </div>`,
  });
};

// ── Donation thank-you ────────────────────────────────────────────
export const sendDonationReceipt = async ({ name, email, amount, cause, transactionRef }) => {
  await sendEmail({
    to: email,
    subject: 'Thank You for Your Generous Contribution — Melchizedeck Beams',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
        <div style="background:#011A42;padding:24px 32px;text-align:center;">
          <h1 style="color:#fff;font-size:20px;margin:0;">Melchizedeck Beams Ltd</h1>
          <p style="color:#F0B523;font-size:13px;margin:4px 0 0;">Donation Receipt</p>
        </div>
        <div style="padding:32px;">
          <p style="color:#374151;">Dear <strong>${esc(name || 'Supporter')}</strong>,</p>
          <p style="color:#374151;">Thank you for your generous contribution to Melchizedeck Beams Ltd. Your giving directly supports the discipleship work we do.</p>
          <div style="background:#F7F5EF;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:16px 0;">
            <p style="margin:4px 0;font-size:14px;"><strong>Amount:</strong> KES ${Number(amount).toLocaleString()}</p>
            <p style="margin:4px 0;font-size:14px;"><strong>Cause:</strong> ${esc(cause)}</p>
            <p style="margin:4px 0;font-size:14px;"><strong>Reference:</strong> ${esc(transactionRef || 'N/A')}</p>
            <p style="margin:4px 0;font-size:14px;"><strong>Date:</strong> ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
          <p style="color:#374151;font-size:13px;">"Each of you should give what you have decided in your heart to give, not reluctantly or under compulsion, for God loves a cheerful giver." — 2 Corinthians 9:7</p>
          <hr style="margin:20px 0;border:none;border-top:1px solid #e5e7eb;">
          <p style="color:#9ca3af;font-size:12px;">Questions? Contact us at info@melchizedeckbeams.co.ke or +254785664087.</p>
        </div>
      </div>`,
  });
};

// ── Contact: alert to the admin inbox ────────────────────────────
// Reply-To is the visitor, so the admin can simply hit "Reply".
export const sendContactNotification = async ({ fullName, email, phone, subject, message, createdAt }) => {
  if (!ADMIN_INBOX) throw new Error('No admin inbox configured (set CONTACT_INBOX)');
  const when = new Date(createdAt || Date.now()).toLocaleString('en-GB', {
    timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const row = (label, value) => `
    <tr>
      <td style="padding:6px 0;color:#6b7280;font-size:13px;width:90px;vertical-align:top;">${label}</td>
      <td style="padding:6px 0;color:#111827;font-size:14px;">${value}</td>
    </tr>`;

  await sendEmail({
    to: ADMIN_INBOX,
    replyTo: `"${String(fullName).replace(/["\r\n]/g, '')}" <${email}>`,
    subject: `New message: ${subject} — ${fullName}`,
    text: [
      `New message from the website contact form`,
      ``,
      `Name:    ${fullName}`,
      `Email:   ${email}`,
      `Phone:   ${phone || '—'}`,
      `Subject: ${subject}`,
      `Sent:    ${when} (EAT)`,
      ``,
      message,
      ``,
      `Reply to this email to answer ${fullName} directly.`,
    ].join('\n'),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:580px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
        <div style="background:#011A42;padding:18px 28px;">
          <p style="color:#F0B523;font-size:11px;letter-spacing:2px;text-transform:uppercase;margin:0;font-weight:bold;">Website contact form</p>
          <h2 style="color:#fff;font-size:18px;margin:4px 0 0;">${esc(subject)}</h2>
        </div>
        <div style="padding:24px 28px;">
          <table style="width:100%;border-collapse:collapse;">
            ${row('From', `<strong>${esc(fullName)}</strong>`)}
            ${row('Email', `<a href="mailto:${esc(email)}" style="color:#0B2556;">${esc(email)}</a>`)}
            ${row('Phone', phone ? `<a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}" style="color:#0B2556;">${esc(phone)}</a>` : '<span style="color:#9ca3af;">Not given</span>')}
            ${row('Received', `${esc(when)} (EAT)`)}
          </table>
          <div style="margin-top:18px;background:#FAF9F5;border-left:3px solid #F0B523;border-radius:6px;padding:16px 18px;color:#1f2937;font-size:14px;line-height:1.6;white-space:pre-wrap;">${esc(message)}</div>
          <p style="margin:22px 0 0;">
            <a href="mailto:${esc(email)}?subject=${encodeURIComponent(`Re: ${subject}`)}"
              style="display:inline-block;background:#F0B523;color:#011A42;padding:11px 22px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:14px;">Reply to ${esc(String(fullName).split(' ')[0])}</a>
            <a href="${SITE_URL}/admin/dashboard"
              style="display:inline-block;margin-left:8px;color:#0B2556;padding:11px 8px;text-decoration:none;font-weight:bold;font-size:14px;">Open dashboard &rarr;</a>
          </p>
          <p style="color:#9ca3af;font-size:12px;margin:20px 0 0;">Tip: replying to this email goes straight to the sender.</p>
        </div>
      </div>`,
  });
};

// ── Contact: receipt to the visitor ──────────────────────────────
export const sendContactConfirmation = async ({ name, email, subject }) => {
  await sendEmail({
    to: email,
    replyTo: ADMIN_INBOX ? ADMIN_INBOX.split(',')[0].trim() : undefined,
    subject: 'We received your message — Melchizedeck Beams',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;">
        <div style="background:#011A42;padding:20px 32px;border-radius:12px 12px 0 0;text-align:center;">
          <h2 style="color:#fff;margin:0;font-size:18px;">Melchizedeck Beams Ltd</h2>
        </div>
        <div style="padding:28px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;">
          <p style="color:#374151;">Dear <strong>${esc(name)}</strong>,</p>
          <p style="color:#374151;">Thank you for reaching out${subject ? ` about <strong>${esc(String(subject).toLowerCase())}</strong>` : ''}. We have received your message and will get back to you within 24–48 hours.</p>
          <p style="color:#6b7280;font-size:13px;">In the meantime, feel free to explore our programmes at <a href="${SITE_URL}/programmes" style="color:#B8860B;">melchizedeckbeams.co.ke</a>.</p>
          <p style="color:#9ca3af;font-size:12px;">info@melchizedeckbeams.co.ke · +254 785 664 087</p>
        </div>
      </div>`,
  });
};

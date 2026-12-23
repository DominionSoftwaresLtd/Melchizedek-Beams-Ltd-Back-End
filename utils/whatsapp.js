// WhatsApp alerts to the admin for new contact-form messages.
//
// Two providers, chosen with WHATSAPP_PROVIDER:
//   cloud     — Meta WhatsApp Cloud API (official; needs a business number).
//               Free-form text is only delivered if the admin messaged the business
//               number in the last 24 h, so set WHATSAPP_TEMPLATE to an approved
//               template for reliable delivery (see .env.example).
//   callmebot — CallMeBot (free, 2-minute setup, sends to the admin's own number).
// Leave WHATSAPP_PROVIDER empty to switch WhatsApp alerts off.

const API_VERSION = 'v21.0';
const digits = (n) => String(n || '').replace(/\D/g, '');
const recipients = () => (process.env.WHATSAPP_ADMIN_NUMBER || '').split(',').map(digits).filter(Boolean);

// Template parameters may not contain newlines, tabs or long runs of spaces.
const flat = (v, max) => {
  const s = String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s || '—';
};

const SITE_URL = ((process.env.FRONTEND_URL || '').split(',')[0] || '').trim().replace(/\/+$/, '');

export const formatContactText = ({ fullName, email, phone, subject, message }) => [
  `📩 *New website message*`,
  `*${subject}*`,
  ``,
  `👤 ${fullName}`,
  `✉️ ${email}`,
  phone ? `📞 ${phone}` : null,
  ``,
  message.length > 1200 ? `${message.slice(0, 1200)}…` : message,
  ``,
  phone ? `Reply on WhatsApp: https://wa.me/${digits(phone).replace(/^0/, '254')}` : null,
  SITE_URL ? `Dashboard: ${SITE_URL}/admin/dashboard` : null,
].filter((l) => l !== null).join('\n');

const sendCloud = async (to, contact) => {
  const { WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE, WHATSAPP_TEMPLATE_LANG } = process.env;
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) throw new Error('Set WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID');

  const payload = WHATSAPP_TEMPLATE
    ? {
        type: 'template',
        template: {
          name: WHATSAPP_TEMPLATE,
          language: { code: WHATSAPP_TEMPLATE_LANG || 'en' },
          components: [{
            type: 'body',
            parameters: [
              flat(contact.fullName, 100),
              flat(contact.subject, 60),
              flat([contact.email, contact.phone].filter(Boolean).join(' · '), 200),
              flat(contact.message, 900),
            ].map((text) => ({ type: 'text', text })),
          }],
        },
      }
    : { type: 'text', text: { preview_url: false, body: formatContactText(contact) } };

  const res = await fetch(`https://graph.facebook.com/${API_VERSION}/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, ...payload }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error?.message || `WhatsApp Cloud API returned ${res.status}`);
  }
};

const sendCallMeBot = async (to, contact) => {
  const apikey = process.env.CALLMEBOT_API_KEY;
  if (!apikey) throw new Error('Set CALLMEBOT_API_KEY');
  const url = `https://api.callmebot.com/whatsapp.php?phone=${to}&apikey=${encodeURIComponent(apikey)}&text=${encodeURIComponent(formatContactText(contact))}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  const body = await res.text();
  if (!res.ok || /error|not active|invalid/i.test(body.slice(0, 300))) {
    throw new Error(`CallMeBot: ${body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)}`);
  }
};

/** Send a WhatsApp alert about a new contact message. Resolves silently when disabled. */
export const sendContactWhatsApp = async (contact) => {
  const provider = (process.env.WHATSAPP_PROVIDER || '').toLowerCase().trim();
  if (!provider) return;
  const to = recipients();
  if (!to.length) throw new Error('Set WHATSAPP_ADMIN_NUMBER (e.g. 254785664087)');
  const send = provider === 'cloud' ? sendCloud : provider === 'callmebot' ? sendCallMeBot : null;
  if (!send) throw new Error(`Unknown WHATSAPP_PROVIDER "${provider}" (use cloud or callmebot)`);
  // CallMeBot allows one key per number, so it only supports a single recipient.
  const targets = provider === 'callmebot' ? to.slice(0, 1) : to;
  const results = await Promise.allSettled(targets.map((n) => send(n, contact)));
  const failed = results.filter((r) => r.status === 'rejected');
  if (failed.length) throw new Error(failed.map((r) => r.reason?.message).join('; '));
};

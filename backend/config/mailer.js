const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

function isSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_HOST !== 'smtp.example.com'
  );
}

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  if (isSmtpConfigured()) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  } else {
    // JSON transport logs emails cleanly when SMTP credentials are not yet configured
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }

  return transporter;
}

async function sendMail({ to, subject, html, text }) {
  const from = process.env.EMAIL_FROM || 'ConnectX <no-reply@connectx.local>';
  const mail = getTransporter();
  const info = await mail.sendMail({ from, to, subject, html, text });

  if (!isSmtpConfigured()) {
    logger.info(`[Mail Dev Preview] To: ${to} | Subject: ${subject}`);
    if (process.env.NODE_ENV !== 'production') {
      logger.debug(`[Mail Body] ${text || html}`);
    }
  }
  return info;
}

module.exports = { sendMail, isSmtpConfigured };

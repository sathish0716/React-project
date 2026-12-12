const sanitizeHtml = require('sanitize-html');

function sanitizeText(value) {
  if (typeof value !== 'string') return '';
  const cleaned = sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
  });
  return cleaned.trim();
}

function sanitizeMessageContent(value) {
  if (typeof value !== 'string') return '';
  const cleaned = sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
  });
  return cleaned.replace(/\r\n/g, '\n').trim();
}

module.exports = { sanitizeText, sanitizeMessageContent };

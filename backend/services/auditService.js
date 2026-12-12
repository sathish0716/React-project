const AuditLog = require('../models/AuditLog');

async function recordAuditLog({
  server,
  actor,
  action,
  targetType,
  targetId = '',
  targetLabel = '',
  details = {},
}) {
  if (!server || !actor || !action) return null;
  return AuditLog.create({
    server,
    actor,
    action,
    targetType,
    targetId: targetId ? targetId.toString() : '',
    targetLabel,
    details,
  });
}

module.exports = { recordAuditLog };

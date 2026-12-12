const Notification = require('../models/Notification');
const User = require('../models/User');

let ioInstance = null;

function setSocketIO(io) {
  ioInstance = io;
}

function getSocketIO() {
  return ioInstance;
}

async function createNotification({
  recipient,
  sender = null,
  type,
  title,
  body = '',
  link = '',
  data = {},
}) {
  if (!recipient) return null;

  const recipientUser = await User.findById(recipient).select('notificationSettings');
  if (!recipientUser) return null;

  const prefs = recipientUser.notificationSettings || {};
  if (type === 'new_message' && prefs.dmNotifications === false) return null;
  if (type === 'mention' && prefs.mentionNotifications === false) return null;
  if (type === 'incoming_call' && prefs.callNotifications === false) return null;

  const notification = await Notification.create({
    recipient,
    sender,
    type,
    title,
    body,
    link,
    data,
  });

  const populated = await Notification.findById(notification._id).populate(
    'sender',
    'username displayName avatar status'
  );

  if (ioInstance) {
    ioInstance.to(`user:${recipient.toString()}`).emit('notification:new', populated);
  }

  return populated;
}

module.exports = { setSocketIO, getSocketIO, createNotification };

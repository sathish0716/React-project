const Server = require('../models/Server');
const Channel = require('../models/Channel');
const AppError = require('../utils/AppError');
const { asyncHandler } = require('./errorHandler');
const { computeMemberPermissions, getHighestRolePosition } = require('../utils/permissions');

function loadServerContext(serverIdSource = 'params.serverId') {
  return asyncHandler(async (req, res, next) => {
    let serverId = null;

    if (serverIdSource === 'channel') {
      const channelId = req.params.channelId || req.body.channelId;
      const channel = await Channel.findById(channelId);
      if (!channel) throw new AppError('Channel not found', 404);
      req.channel = channel;
      serverId = channel.server;
    } else {
      serverId = req.params.serverId || req.params.id || req.body.serverId;
    }

    const server = await Server.findById(serverId).populate('members.roles');
    if (!server) {
      throw new AppError('Server not found', 404);
    }

    const userId = req.user._id.toString();
    const isBanned = (server.bans || []).some((b) => b.user.toString() === userId);
    if (isBanned) {
      throw new AppError('You are banned from this server', 403);
    }

    const isOwner = server.owner.toString() === userId;
    const member = server.members.find((m) => m.user.toString() === userId);
    if (!isOwner && !member) {
      throw new AppError('You are not a member of this server', 403);
    }

    req.server = server;
    req.serverMember = member;
    req.isServerOwner = isOwner;
    req.permissions = computeMemberPermissions(server, userId);
    req.highestRolePosition = getHighestRolePosition(server, userId);
    next();
  });
}

function requirePermission(permissionKey) {
  return (req, res, next) => {
    if (req.isServerOwner || req.permissions?.[permissionKey]) {
      return next();
    }
    return next(
      new AppError(`Missing required permission: ${permissionKey}`, 403)
    );
  };
}

function requireAnyPermission(permissionKeys) {
  return (req, res, next) => {
    if (req.isServerOwner) return next();
    if (permissionKeys.some((key) => req.permissions?.[key])) {
      return next();
    }
    return next(
      new AppError(`Missing required permission (${permissionKeys.join(' or ')})`, 403)
    );
  };
}

module.exports = {
  loadServerContext,
  requirePermission,
  requireAnyPermission,
};

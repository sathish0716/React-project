const PERMISSION_KEYS = [
  'manageServer',
  'manageChannels',
  'manageRoles',
  'kickMembers',
  'banMembers',
  'manageMessages',
  'createInvites',
  'sendMessages',
  'connectVoice',
  'streamVideo',
  'viewAuditLog',
];

const DEFAULT_ROLE_TEMPLATES = {
  Owner: {
    color: '#F59E0B',
    position: 100,
    isSystem: true,
    isDefault: false,
    permissions: Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true])),
  },
  Administrator: {
    color: '#EF4444',
    position: 80,
    isSystem: true,
    isDefault: false,
    permissions: Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true])),
  },
  Moderator: {
    color: '#10B981',
    position: 50,
    isSystem: true,
    isDefault: false,
    permissions: {
      manageServer: false,
      manageChannels: true,
      manageRoles: false,
      kickMembers: true,
      banMembers: true,
      manageMessages: true,
      createInvites: true,
      sendMessages: true,
      connectVoice: true,
      streamVideo: true,
      viewAuditLog: true,
    },
  },
  Member: {
    color: '#94A3B8',
    position: 10,
    isSystem: true,
    isDefault: true,
    permissions: {
      manageServer: false,
      manageChannels: false,
      manageRoles: false,
      kickMembers: false,
      banMembers: false,
      manageMessages: false,
      createInvites: true,
      sendMessages: true,
      connectVoice: true,
      streamVideo: true,
      viewAuditLog: false,
    },
  },
};

function computeMemberPermissions(server, userId, populatedRolesById = null) {
  if (!server || !userId) return {};
  const uid = userId.toString();

  if (server.owner && server.owner.toString() === uid) {
    return Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true]));
  }

  const member = (server.members || []).find(
    (m) => (m.user?._id || m.user)?.toString() === uid
  );
  if (!member) return {};

  const combined = Object.fromEntries(PERMISSION_KEYS.map((k) => [k, false]));

  for (const roleRef of member.roles || []) {
    const roleObj =
      roleRef && typeof roleRef === 'object' && roleRef.permissions
        ? roleRef
        : populatedRolesById?.get(roleRef?.toString());
    if (!roleObj || !roleObj.permissions) continue;
    for (const key of PERMISSION_KEYS) {
      if (roleObj.permissions[key]) combined[key] = true;
    }
  }

  return combined;
}

function getHighestRolePosition(server, userId, populatedRolesById = null) {
  if (!server || !userId) return 0;
  const uid = userId.toString();
  if (server.owner && server.owner.toString() === uid) return 999;

  const member = (server.members || []).find(
    (m) => (m.user?._id || m.user)?.toString() === uid
  );
  if (!member) return 0;

  let highest = 0;
  for (const roleRef of member.roles || []) {
    const roleObj =
      roleRef && typeof roleRef === 'object' && typeof roleRef.position === 'number'
        ? roleRef
        : populatedRolesById?.get(roleRef?.toString());
    if (roleObj && roleObj.position > highest) highest = roleObj.position;
  }
  return highest;
}

module.exports = {
  PERMISSION_KEYS,
  DEFAULT_ROLE_TEMPLATES,
  computeMemberPermissions,
  getHighestRolePosition,
};

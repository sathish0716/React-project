import { getAvatarColor, getInitials, resolveMediaUrl } from '../utils/format';

export default function Avatar({ user, size = 38, showStatus = true, className = '' }) {
  const name = user?.displayName || user?.username || 'User';
  const status = user?.status || 'offline';
  const bg = user?.bannerColor || getAvatarColor(user?.username || name);

  return (
    <div className={`cx-avatar-wrap ${className}`} style={{ width: size, height: size }}>
      {user?.avatar ? (
        <img
          src={resolveMediaUrl(user.avatar)}
          alt={name}
          style={{
            width: size,
            height: size,
            borderRadius: '50%',
            objectFit: 'cover',
          }}
        />
      ) : (
        <div
          style={{
            width: size,
            height: size,
            borderRadius: '50%',
            background: bg,
            color: '#fff',
            fontSize: Math.max(11, Math.round(size * 0.38)),
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            userSelect: 'none',
          }}
        >
          {getInitials(name)}
        </div>
      )}
      {showStatus && <span className={`cx-status-dot cx-status-${status}`} />}
    </div>
  );
}

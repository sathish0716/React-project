import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Reply,
  Smile,
  Pin,
  Pencil,
  Trash2,
  FileText,
  Download,
  Check,
  CheckCheck,
  Copy,
} from 'lucide-react';
import { formatBytes, formatTime, resolveMediaUrl } from '../utils/format';
import Avatar from './Avatar';
import ContextMenu from './ContextMenu';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🚀', '🔥', '👀'];

export default function MessageBubble({
  message,
  currentUserId,
  canModerate = false,
  onReply,
  onEdit,
  onDelete,
  onTogglePin,
  onToggleReaction,
}) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.content || '');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [ctxPos, setCtxPos] = useState(null);

  const isOwn = message.sender?._id === currentUserId;
  const canDelete = isOwn || canModerate;

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editValue.trim()) return;
    onEdit(message._id, editValue.trim());
    setEditing(false);
  };

  const contextItems = [
    {
      label: 'Reply',
      icon: <Reply size={14} />,
      onClick: () => onReply(message),
    },
    ...(message.content
      ? [
          {
            label: 'Copy Text',
            icon: <Copy size={14} />,
            onClick: () => navigator.clipboard?.writeText(message.content),
          },
        ]
      : []),
    {
      label: message.isPinned ? 'Unpin Message' : 'Pin Message',
      icon: <Pin size={14} />,
      onClick: () => onTogglePin(message._id),
    },
    ...(isOwn
      ? [
          {
            label: 'Edit Message',
            icon: <Pencil size={14} />,
            onClick: () => {
              setEditValue(message.content || '');
              setEditing(true);
            },
          },
        ]
      : []),
    ...(canDelete
      ? [
          { divider: true },
          {
            label: 'Delete Message',
            icon: <Trash2 size={14} />,
            danger: true,
            onClick: () => onDelete(message._id),
          },
        ]
      : []),
  ];

  return (
    <div
      className="cx-message-row"
      onContextMenu={(e) => {
        e.preventDefault();
        setCtxPos({ x: e.clientX, y: e.clientY });
      }}
    >
      <ContextMenu position={ctxPos} items={contextItems} onClose={() => setCtxPos(null)} />
      {/* Hover Action Bar */}
      <div className="cx-message-actions shadow-sm">
        <button
          type="button"
          className="btn btn-sm btn-link text-secondary p-1"
          title="Add Reaction"
          onClick={() => setShowEmojiPicker((s) => !s)}
        >
          <Smile size={14} />
        </button>
        <button
          type="button"
          className="btn btn-sm btn-link text-secondary p-1"
          title="Reply"
          onClick={() => onReply(message)}
        >
          <Reply size={14} />
        </button>
        <button
          type="button"
          className={`btn btn-sm btn-link p-1 ${message.isPinned ? 'text-warning' : 'text-secondary'}`}
          title={message.isPinned ? 'Unpin' : 'Pin'}
          onClick={() => onTogglePin(message._id)}
        >
          <Pin size={14} />
        </button>
        {isOwn && (
          <button
            type="button"
            className="btn btn-sm btn-link text-secondary p-1"
            title="Edit"
            onClick={() => {
              setEditValue(message.content || '');
              setEditing(true);
            }}
          >
            <Pencil size={14} />
          </button>
        )}
        {canDelete && (
          <button
            type="button"
            className="btn btn-sm btn-link text-danger p-1"
            title="Delete"
            onClick={() => onDelete(message._id)}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>

      {showEmojiPicker && (
        <div
          className="cx-card p-1 position-absolute d-flex gap-1 shadow"
          style={{ top: -44, right: 16, zIndex: 20 }}
        >
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              className="btn btn-sm btn-link text-decoration-none p-1"
              onClick={() => {
                onToggleReaction(message._id, em);
                setShowEmojiPicker(false);
              }}
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {/* Reply reference */}
      {message.replyTo && (
        <div className="d-flex align-items-center gap-2 ms-5 mb-1 small text-secondary">
          <Reply size={12} />
          <span className="fw-semibold">
            {message.replyTo.sender?.displayName || message.replyTo.sender?.username}:
          </span>
          <span className="text-truncate" style={{ maxWidth: 340 }}>
            {message.replyTo.isDeleted
              ? 'Message deleted'
              : message.replyTo.content || 'Attachment'}
          </span>
        </div>
      )}

      <div className="d-flex align-items-start gap-3">
        <Link to={`/app/profile/${message.sender?._id}`} className="text-decoration-none">
          <Avatar user={message.sender} size={38} showStatus={false} />
        </Link>

        <div className="flex-grow-1 min-w-0">
          <div className="d-flex align-items-baseline gap-2 flex-wrap">
            <Link
              to={`/app/profile/${message.sender?._id}`}
              className="fw-semibold text-decoration-none"
              style={{ color: 'var(--cx-text)' }}
            >
              {message.sender?.displayName || message.sender?.username}
            </Link>
            <span className="text-secondary" style={{ fontSize: '0.73rem' }}>
              {formatTime(message.createdAt)}
            </span>
            {message.isEdited && (
              <span className="text-secondary" style={{ fontSize: '0.7rem' }}>
                (edited)
              </span>
            )}
            {message.isPinned && (
              <span className="badge bg-warning bg-opacity-25 text-warning" style={{ fontSize: '0.68rem' }}>
                Pinned
              </span>
            )}
            {isOwn && (
              <span className="text-secondary" title="Delivery / Read status">
                {message.readBy && message.readBy.length > 1 ? (
                  <CheckCheck size={13} className="text-info" />
                ) : (
                  <Check size={13} />
                )}
              </span>
            )}
          </div>

          {editing ? (
            <form onSubmit={handleSaveEdit} className="mt-1 d-flex gap-2">
              <input
                type="text"
                className="form-control form-control-sm cx-input"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                autoFocus
              />
              <button type="submit" className="btn btn-sm cx-btn-gradient">
                Save
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => setEditing(false)}
              >
                Cancel
              </button>
            </form>
          ) : (
            message.content && (
              <div className="mt-1" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {message.content}
              </div>
            )
          )}

          {/* Attachments */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="d-flex flex-wrap gap-2 mt-2">
              {message.attachments.map((att, idx) => {
                const url = resolveMediaUrl(att.url);
                if (att.resourceType === 'image') {
                  return (
                    <a key={idx} href={url} target="_blank" rel="noreferrer">
                      <img
                        src={url}
                        alt={att.filename}
                        className="rounded border"
                        style={{
                          maxWidth: 300,
                          maxHeight: 240,
                          objectFit: 'cover',
                          borderColor: 'var(--cx-border)',
                        }}
                      />
                    </a>
                  );
                }
                if (att.resourceType === 'video') {
                  return (
                    <video
                      key={idx}
                      src={url}
                      controls
                      className="rounded"
                      style={{ maxWidth: 320, maxHeight: 220 }}
                    />
                  );
                }
                if (att.resourceType === 'audio') {
                  return <audio key={idx} src={url} controls className="mt-1" />;
                }
                return (
                  <a
                    key={idx}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    download={att.filename}
                    className="cx-card px-3 py-2 d-flex align-items-center gap-2 text-decoration-none"
                    style={{ color: 'var(--cx-text)' }}
                  >
                    <FileText size={18} className="text-info" />
                    <div>
                      <div className="small fw-medium">{att.filename}</div>
                      <div className="text-secondary" style={{ fontSize: '0.7rem' }}>
                        {formatBytes(att.size)}
                      </div>
                    </div>
                    <Download size={15} className="text-secondary ms-2" />
                  </a>
                );
              })}
            </div>
          )}

          {/* Reactions */}
          {message.reactions && message.reactions.length > 0 && (
            <div className="d-flex flex-wrap gap-1 mt-2">
              {message.reactions.map((r) => {
                const reacted = r.users?.some((uid) => uid === currentUserId);
                return (
                  <button
                    key={r.emoji}
                    type="button"
                    className={`btn btn-sm py-0 px-2 rounded-pill ${
                      reacted ? 'btn-primary bg-opacity-25' : 'btn-outline-secondary'
                    }`}
                    style={{ fontSize: '0.78rem' }}
                    onClick={() => onToggleReaction(message._id, r.emoji)}
                  >
                    {r.emoji} {r.users?.length || 0}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

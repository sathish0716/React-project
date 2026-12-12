import { useCallback, useEffect, useRef, useState } from 'react';
import { Paperclip, Send, Smile, Search, Pin, X, Reply, ArrowUp } from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../sockets/socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import MessageBubble from './MessageBubble';
import Loader from './Loader';

const EMOJI_SHORTCUTS = ['👍', '❤️', '😂', '🎉', '🔥', '🚀', '👀', '💯', '✅', '✨'];

export default function ChatWindow({
  mode, // 'channel' | 'conversation'
  targetId,
  title,
  subtitle = '',
  canModerate = false,
  headerActions = null,
}) {
  const { user } = useAuth();
  const toast = useToast();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [content, setContent] = useState('');
  const [files, setFiles] = useState([]);
  const [replyTo, setReplyTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [showPins, setShowPins] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);

  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimerRef = useRef(null);

  const endpointBase =
    mode === 'channel' ? `/messages/channel/${targetId}` : `/messages/conversations/${targetId}`;

  const fetchMessages = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    try {
      const { data } = await api.get(endpointBase, { params: { limit: 30 } });
      setMessages(data.messages || []);
      setHasMore(Boolean(data.hasMore));
      if (mode === 'conversation') {
        await api.post(`/messages/conversations/${targetId}/read`).catch(() => {});
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load messages');
    } finally {
      setLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'auto' }), 60);
    }
  }, [endpointBase, mode, targetId, toast]);

  useEffect(() => {
    setReplyTo(null);
    setSearchOpen(false);
    setSearchResults(null);
    setShowPins(false);
    fetchMessages();
  }, [fetchMessages]);

  // Socket room subscription & real-time events
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !targetId) return;

    const joinEvent = mode === 'channel' ? 'channel:join' : 'conversation:join';
    const leaveEvent = mode === 'channel' ? 'channel:leave' : 'conversation:leave';
    const idPayload = mode === 'channel' ? { channelId: targetId } : { conversationId: targetId };

    socket.emit(joinEvent, idPayload);

    const onNewMessage = (msg) => {
      const msgTarget = mode === 'channel' ? msg.channel : msg.conversation;
      if (msgTarget !== targetId) return;
      setMessages((prev) => {
        if (prev.some((m) => m._id === msg._id)) return prev;
        return [...prev, msg];
      });
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
      if (mode === 'conversation' && msg.sender?._id !== user?._id) {
        api.post(`/messages/conversations/${targetId}/read`).catch(() => {});
      }
    };

    const onUpdatedMessage = (msg) => {
      const msgTarget = mode === 'channel' ? msg.channel : msg.conversation;
      if (msgTarget !== targetId) return;
      setMessages((prev) => prev.map((m) => (m._id === msg._id ? msg : m)));
    };

    const onDeletedMessage = ({ messageId }) => {
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
    };

    const onTypingStart = (payload) => {
      const match =
        mode === 'channel'
          ? payload.channelId === targetId
          : payload.conversationId === targetId;
      if (!match || payload.userId === user?._id) return;
      setTypingUsers((prev) => {
        if (prev.some((t) => t.userId === payload.userId)) return prev;
        return [...prev, payload];
      });
    };

    const onTypingStop = (payload) => {
      setTypingUsers((prev) => prev.filter((t) => t.userId !== payload.userId));
    };

    socket.on('message:new', onNewMessage);
    socket.on('message:updated', onUpdatedMessage);
    socket.on('message:deleted', onDeletedMessage);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);

    return () => {
      socket.emit(leaveEvent, idPayload);
      socket.off('message:new', onNewMessage);
      socket.off('message:updated', onUpdatedMessage);
      socket.off('message:deleted', onDeletedMessage);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
    };
  }, [mode, targetId, user?._id]);

  const loadOlder = async () => {
    if (!hasMore || messages.length === 0 || loadingMore) return;
    setLoadingMore(true);
    try {
      const oldest = messages[0].createdAt;
      const { data } = await api.get(endpointBase, {
        params: { before: oldest, limit: 30 },
      });
      setMessages((prev) => [...(data.messages || []), ...prev]);
      setHasMore(Boolean(data.hasMore));
    } catch {
      toast.error('Could not load older messages');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleTyping = (val) => {
    setContent(val);
    const socket = getSocket();
    if (!socket) return;
    const payload = mode === 'channel' ? { channelId: targetId } : { conversationId: targetId };
    socket.emit('typing:start', payload);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socket.emit('typing:stop', payload);
    }, 1800);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!content.trim() && files.length === 0) return;

    setSending(true);
    try {
      const formData = new FormData();
      formData.append('content', content.trim());
      if (replyTo) formData.append('replyTo', replyTo._id);
      for (const f of files) {
        formData.append('attachments', f);
      }

      const { data } = await api.post(endpointBase, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setMessages((prev) => {
        if (prev.some((m) => m._id === data.message._id)) return prev;
        return [...prev, data.message];
      });
      setContent('');
      setFiles([]);
      setReplyTo(null);
      setShowEmojiBar(false);
      getSocket()?.emit(
        'typing:stop',
        mode === 'channel' ? { channelId: targetId } : { conversationId: targetId }
      );
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleEdit = async (messageId, newText) => {
    try {
      const { data } = await api.put(`/messages/${messageId}`, { content: newText });
      setMessages((prev) => prev.map((m) => (m._id === messageId ? data.message : m)));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to edit message');
    }
  };

  const handleDelete = async (messageId) => {
    try {
      await api.delete(`/messages/${messageId}`);
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete message');
    }
  };

  const handleTogglePin = async (messageId) => {
    try {
      const { data } = await api.post(`/messages/${messageId}/pin`);
      setMessages((prev) => prev.map((m) => (m._id === messageId ? data.message : m)));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Permission denied');
    }
  };

  const handleToggleReaction = async (messageId, emoji) => {
    try {
      const { data } = await api.post(`/messages/${messageId}/reactions`, { emoji });
      setMessages((prev) => prev.map((m) => (m._id === messageId ? data.message : m)));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update reaction');
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const paramKey = mode === 'channel' ? 'channelId' : 'conversationId';
      const { data } = await api.get('/messages/search', {
        params: { [paramKey]: targetId, q: searchQuery.trim() },
      });
      setSearchResults(data.messages || []);
    } catch {
      toast.error('Search failed');
    }
  };

  const pinnedMessages = messages.filter((m) => m.isPinned);

  return (
    <div className="d-flex flex-column h-100">
      {/* Header */}
      <div
        className="px-3 py-2 border-bottom d-flex align-items-center justify-content-between gap-2"
        style={{ borderColor: 'var(--cx-border)', minHeight: 56 }}
      >
        <div className="min-w-0">
          <div className="fw-bold text-truncate">{title}</div>
          {subtitle && <div className="text-secondary small text-truncate">{subtitle}</div>}
        </div>

        <div className="d-flex align-items-center gap-2">
          {headerActions}
          <button
            type="button"
            className={`btn btn-sm ${showPins ? 'btn-warning' : 'btn-outline-secondary'}`}
            title="Pinned Messages"
            onClick={() => setShowPins((s) => !s)}
          >
            <Pin size={15} />
            {pinnedMessages.length > 0 && <span className="ms-1">{pinnedMessages.length}</span>}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${searchOpen ? 'btn-primary' : 'btn-outline-secondary'}`}
            title="Search Messages"
            onClick={() => {
              setSearchOpen((s) => !s);
              setSearchResults(null);
            }}
          >
            <Search size={15} />
          </button>
        </div>
      </div>

      {/* Search Bar */}
      {searchOpen && (
        <form
          onSubmit={handleSearch}
          className="px-3 py-2 border-bottom d-flex align-items-center gap-2"
          style={{ borderColor: 'var(--cx-border)', background: 'var(--cx-bg-sidebar)' }}
        >
          <input
            type="text"
            className="form-control form-control-sm cx-input"
            placeholder="Search messages..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-sm cx-btn-gradient">
            Search
          </button>
          {searchResults && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => {
                setSearchResults(null);
                setSearchQuery('');
              }}
            >
              Clear
            </button>
          )}
        </form>
      )}

      {/* Pinned Messages Panel */}
      {showPins && (
        <div
          className="p-3 border-bottom"
          style={{
            borderColor: 'var(--cx-border)',
            background: 'var(--cx-bg-sidebar)',
            maxHeight: 220,
            overflowY: 'auto',
          }}
        >
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="small fw-bold text-warning">Pinned Messages</span>
            <button
              type="button"
              className="btn btn-sm btn-link p-0 text-secondary"
              onClick={() => setShowPins(false)}
            >
              <X size={15} />
            </button>
          </div>
          {pinnedMessages.length === 0 ? (
            <div className="small text-secondary">No pinned messages yet.</div>
          ) : (
            pinnedMessages.map((pm) => (
              <div key={pm._id} className="cx-card p-2 mb-2 small">
                <span className="fw-semibold">
                  {pm.sender?.displayName || pm.sender?.username}:{' '}
                </span>
                <span>{pm.content || 'Attachment'}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Messages List */}
      <div className="flex-grow-1 overflow-y-auto py-3">
        {loading ? (
          <Loader label="Loading conversation..." />
        ) : (
          <>
            {hasMore && !searchResults && (
              <div className="text-center mb-3">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={loadOlder}
                  disabled={loadingMore}
                >
                  <ArrowUp size={14} className="me-1" />
                  {loadingMore ? 'Loading...' : 'Load older messages'}
                </button>
              </div>
            )}

            {(searchResults || messages).length === 0 ? (
              <div className="text-center text-secondary py-5 px-3">
                <div className="fw-semibold mb-1">
                  {searchResults ? 'No matching messages found' : `Welcome to ${title}`}
                </div>
                <div className="small">
                  {searchResults
                    ? 'Try a different keyword.'
                    : 'Start the conversation by sending a message below.'}
                </div>
              </div>
            ) : (
              (searchResults || messages).map((msg) => (
                <MessageBubble
                  key={msg._id}
                  message={msg}
                  currentUserId={user?._id}
                  canModerate={canModerate}
                  onReply={setReplyTo}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  onTogglePin={handleTogglePin}
                  onToggleReaction={handleToggleReaction}
                />
              ))
            )}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      {/* Typing Indicator */}
      {typingUsers.length > 0 && (
        <div className="px-3 pb-1 small text-info">
          {typingUsers.map((t) => t.username).join(', ')}{' '}
          {typingUsers.length === 1 ? 'is' : 'are'} typing...
        </div>
      )}

      {/* Reply Banner */}
      {replyTo && (
        <div
          className="px-3 py-1 border-top d-flex align-items-center justify-content-between small"
          style={{ borderColor: 'var(--cx-border)', background: 'var(--cx-bg-sidebar)' }}
        >
          <span className="text-secondary text-truncate">
            <Reply size={13} className="me-1" />
            Replying to <strong>{replyTo.sender?.displayName || replyTo.sender?.username}</strong>:{' '}
            {replyTo.content || 'Attachment'}
          </span>
          <button
            type="button"
            className="btn btn-link btn-sm p-0 text-secondary"
            onClick={() => setReplyTo(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Selected Attachments Preview */}
      {files.length > 0 && (
        <div
          className="px-3 py-2 border-top d-flex flex-wrap gap-2"
          style={{ borderColor: 'var(--cx-border)', background: 'var(--cx-bg-sidebar)' }}
        >
          {files.map((f, i) => (
            <span key={i} className="badge bg-secondary d-flex align-items-center gap-2 py-2 px-2">
              <span className="text-truncate" style={{ maxWidth: 160 }}>
                {f.name}
              </span>
              <X
                size={13}
                className="cursor-pointer"
                onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
              />
            </span>
          ))}
        </div>
      )}

      {/* Emoji Quick Bar */}
      {showEmojiBar && (
        <div
          className="px-3 py-2 border-top d-flex gap-2 flex-wrap"
          style={{ borderColor: 'var(--cx-border)', background: 'var(--cx-bg-sidebar)' }}
        >
          {EMOJI_SHORTCUTS.map((em) => (
            <button
              key={em}
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => setContent((c) => `${c}${em}`)}
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="p-3 border-top d-flex align-items-center gap-2"
        style={{ borderColor: 'var(--cx-border)' }}
      >
        <input
          type="file"
          multiple
          ref={fileInputRef}
          className="d-none"
          onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files || [])].slice(0, 5))}
        />
        <button
          type="button"
          className="btn btn-outline-secondary"
          title="Attach files or images"
          onClick={() => fileInputRef.current?.click()}
        >
          <Paperclip size={18} />
        </button>
        <input
          type="text"
          className="form-control cx-input"
          placeholder={`Message ${title}... (use @username to mention)`}
          value={content}
          onChange={(e) => handleTyping(e.target.value)}
        />
        <button
          type="button"
          className="btn btn-outline-secondary"
          title="Emoji"
          onClick={() => setShowEmojiBar((s) => !s)}
        >
          <Smile size={18} />
        </button>
        <button type="submit" className="btn cx-btn-gradient px-3" disabled={sending}>
          <Send size={17} />
        </button>
      </form>
    </div>
  );
}

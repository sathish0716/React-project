import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { formatRelativeDate } from '../utils/format';
import Avatar from './Avatar';

export default function NotificationPanel() {
  const { notifications, loadNotifications } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const handleMarkRead = async (notif) => {
    try {
      if (!notif.isRead) {
        await api.put(`/notifications/${notif._id}/read`);
        await loadNotifications();
      }
      if (notif.link) navigate(notif.link);
    } catch {
      toast.error('Failed to update notification');
    }
  };

  const handleMarkAll = async () => {
    try {
      await api.put('/notifications/read-all');
      await loadNotifications();
      toast.success('All notifications marked as read');
    } catch {
      toast.error('Action failed');
    }
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    try {
      await api.delete(`/notifications/${id}`);
      await loadNotifications();
    } catch {
      toast.error('Could not delete notification');
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="d-flex justify-content-between align-items-center">
        <div className="d-flex align-items-center gap-2">
          <Bell size={20} className="text-info" />
          <h5 className="mb-0 fw-bold">Notifications</h5>
        </div>
        {notifications.length > 0 && (
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
            onClick={handleMarkAll}
          >
            <CheckCheck size={15} />
            Mark all as read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="cx-card p-5 text-center text-secondary">
          You are all caught up! No notifications yet.
        </div>
      ) : (
        <div className="d-flex flex-column gap-2">
          {notifications.map((n) => (
            <div
              key={n._id}
              className={`cx-card cx-card-hover p-3 d-flex align-items-center gap-3 cursor-pointer ${
                !n.isRead ? 'border-primary' : ''
              }`}
              onClick={() => handleMarkRead(n)}
            >
              <Avatar user={n.sender || { username: 'CX', status: 'online' }} size={40} showStatus={false} />
              <div className="flex-grow-1 min-w-0">
                <div className="d-flex align-items-center gap-2">
                  <span className="fw-semibold text-truncate">{n.title}</span>
                  {!n.isRead && <span className="badge bg-primary">New</span>}
                </div>
                {n.body && <div className="small text-secondary text-truncate">{n.body}</div>}
                <div className="text-secondary mt-1" style={{ fontSize: '0.72rem' }}>
                  {formatRelativeDate(n.createdAt)}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-link text-danger"
                title="Dismiss"
                onClick={(e) => handleDelete(e, n._id)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

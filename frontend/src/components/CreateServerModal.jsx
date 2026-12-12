import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';

export default function CreateServerModal({ isOpen, onClose }) {
  const { loadServers } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState('create');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [isPublic, setIsPublic] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const { data } = await api.post('/servers', {
        name: name.trim(),
        description: description.trim(),
        category,
        isPublic,
      });
      await loadServers();
      toast.success(`Server "${data.server.name}" created!`);
      setName('');
      setDescription('');
      onClose();
      navigate(`/app/servers/${data.server._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create server');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinInvite = async (e) => {
    e.preventDefault();
    const cleanedCode = inviteCode.trim().split('/').pop();
    if (!cleanedCode) return;
    setSubmitting(true);
    try {
      const { data } = await api.post(`/servers/invites/${cleanedCode}/join`);
      await loadServers();
      toast.success(data.message || 'Joined server!');
      setInviteCode('');
      onClose();
      navigate(`/app/servers/${data.server._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid or expired invite');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add a Server">
      <div className="btn-group w-100 mb-3">
        <button
          type="button"
          className={`btn btn-sm ${tab === 'create' ? 'cx-btn-gradient' : 'btn-outline-secondary'}`}
          onClick={() => setTab('create')}
        >
          Create Server
        </button>
        <button
          type="button"
          className={`btn btn-sm ${tab === 'join' ? 'cx-btn-gradient' : 'btn-outline-secondary'}`}
          onClick={() => setTab('join')}
        >
          Join with Invite
        </button>
      </div>

      {tab === 'create' ? (
        <form onSubmit={handleCreate} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Server Name</label>
            <input
              type="text"
              className="form-control cx-input"
              placeholder="e.g. ConnectX Builders"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={80}
            />
          </div>
          <div>
            <label className="form-label small fw-semibold">Description</label>
            <textarea
              className="form-control cx-input"
              rows={2}
              placeholder="What is this community about?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
            />
          </div>
          <div className="row g-2">
            <div className="col-6">
              <label className="form-label small fw-semibold">Category</label>
              <select
                className="form-select cx-input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {['General', 'Gaming', 'Technology', 'Education', 'Creative', 'Music', 'Community'].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  )
                )}
              </select>
            </div>
            <div className="col-6 d-flex align-items-end">
              <div className="form-check form-switch mb-2">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="srvPublicSwitch"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                />
                <label className="form-check-label small" htmlFor="srvPublicSwitch">
                  Public (Discoverable)
                </label>
              </div>
            </div>
          </div>
          <button type="submit" className="btn cx-btn-gradient py-2" disabled={submitting}>
            {submitting ? 'Creating...' : 'Create Server'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleJoinInvite} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold">Invitation Code or Link</label>
            <input
              type="text"
              className="form-control cx-input"
              placeholder="Paste invite code (e.g. a1b2c3d4)"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn cx-btn-gradient py-2" disabled={submitting}>
            {submitting ? 'Joining...' : 'Join Server'}
          </button>
        </form>
      )}
    </Modal>
  );
}

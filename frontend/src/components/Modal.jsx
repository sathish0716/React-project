import { X } from 'lucide-react';

export default function Modal({ isOpen, onClose, title, children, size = 'md' }) {
  if (!isOpen) return null;

  const maxWidth = size === 'lg' ? 680 : size === 'sm' ? 400 : 500;

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ background: 'rgba(5, 8, 15, 0.72)', backdropFilter: 'blur(4px)', zIndex: 1300 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="cx-card w-100 p-4 shadow-lg"
        style={{ maxWidth, maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h5 className="mb-0 fw-bold">{title}</h5>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary border-0"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

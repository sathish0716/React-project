import { useEffect } from 'react';

export default function ContextMenu({ position, items = [], onClose }) {
  useEffect(() => {
    if (!position) return;
    const close = () => onClose();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [position, onClose]);

  if (!position || items.length === 0) return null;

  const left = Math.min(position.x, window.innerWidth - 210);
  const top = Math.min(position.y, window.innerHeight - items.length * 36 - 20);

  return (
    <div
      className="cx-context-menu"
      style={{ left, top }}
      onClick={(e) => e.stopPropagation()}
      role="menu"
    >
      {items.map((item, idx) =>
        item.divider ? (
          <hr key={idx} className="my-1" style={{ borderColor: 'var(--cx-border)' }} />
        ) : (
          <button
            key={item.label}
            type="button"
            className={`btn btn-sm w-100 text-start d-flex align-items-center gap-2 cx-nav-item mx-0 ${
              item.danger ? 'text-danger' : ''
            }`}
            onClick={() => {
              item.onClick();
              onClose();
            }}
          >
            {item.icon}
            <span className="small">{item.label}</span>
          </button>
        )
      )}
    </div>
  );
}

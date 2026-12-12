import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message, type = 'info', duration = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
      return id;
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      success: (msg) => addToast(msg, 'success'),
      error: (msg) => addToast(msg, 'error', 5500),
      info: (msg) => addToast(msg, 'info'),
      warning: (msg) => addToast(msg, 'warning'),
    }),
    [addToast]
  );

  const icons = {
    success: <CheckCircle2 size={18} className="text-success flex-shrink-0" />,
    error: <AlertCircle size={18} className="text-danger flex-shrink-0" />,
    warning: <AlertTriangle size={18} className="text-warning flex-shrink-0" />,
    info: <Info size={18} className="text-info flex-shrink-0" />,
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="cx-toast-stack" role="region" aria-label="Notifications">
        {toasts.map((t) => (
          <div key={t.id} className="cx-toast d-flex align-items-start gap-2">
            <div className="mt-1">{icons[t.type] || icons.info}</div>
            <div className="flex-grow-1 small">{t.message}</div>
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-secondary"
              onClick={() => removeToast(t.id)}
              aria-label="Close"
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

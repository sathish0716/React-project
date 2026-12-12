import { Menu } from 'lucide-react';
import { useApp } from '../context/AppContext';
import ServerList from '../components/ServerList';
import Sidebar from '../components/Sidebar';
import IncomingCallModal from '../components/IncomingCallModal';

export default function AppLayout({ customSidebar = null, rightPanel = null, children }) {
  const { mobileDrawerOpen, setMobileDrawerOpen } = useApp();

  return (
    <div className="cx-app-shell">
      <ServerList />

      <div className={`cx-sidebar-slot ${mobileDrawerOpen ? 'mobile-open' : ''}`}>
        {customSidebar || <Sidebar />}
      </div>

      {/* Mobile backdrop */}
      {mobileDrawerOpen && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-md-none"
          style={{ background: 'rgba(0,0,0,0.55)', zIndex: 1030 }}
          onClick={() => setMobileDrawerOpen(false)}
        />
      )}

      <main className="cx-main-viewport">
        {/* Mobile top bar */}
        <div
          className="d-flex d-md-none align-items-center gap-2 px-3 py-2 border-bottom"
          style={{ borderColor: 'var(--cx-border)' }}
        >
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => setMobileDrawerOpen((o) => !o)}
            aria-label="Toggle navigation"
          >
            <Menu size={18} />
          </button>
          <span className="fw-bold small">ConnectX</span>
        </div>

        <div className="flex-grow-1 min-h-0 overflow-hidden d-flex">
          <div className="flex-grow-1 min-w-0 h-100 overflow-y-auto">{children}</div>
          {rightPanel}
        </div>
      </main>

      <IncomingCallModal />
    </div>
  );
}

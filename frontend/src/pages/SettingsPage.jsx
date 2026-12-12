import AppLayout from '../layouts/AppLayout';
import SettingsPanel from '../components/Settings';

export default function SettingsPage() {
  return (
    <AppLayout>
      <div className="p-4 mx-auto" style={{ maxWidth: 1020 }}>
        <h4 className="fw-bold mb-4">User Settings</h4>
        <SettingsPanel />
      </div>
    </AppLayout>
  );
}

import AppLayout from '../layouts/AppLayout';
import NotificationPanel from '../components/NotificationPanel';

export default function NotificationPage() {
  return (
    <AppLayout>
      <div className="p-4 mx-auto" style={{ maxWidth: 820 }}>
        <NotificationPanel />
      </div>
    </AppLayout>
  );
}

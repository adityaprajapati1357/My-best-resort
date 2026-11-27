import { useAuth } from './AuthContext.jsx';
import AdminLoginPage from '../../pages/admin/AdminLoginPage.jsx';
import AdminPanel from '../../pages/admin/AdminPanel.jsx';

export default function AdminGate() {
  const { admin, loading } = useAuth();
  if (loading) {
    return <main className="admin-auth-shell"><div className="admin-auth-card"><span className="admin-auth-mark">mb</span><h1>Checking admin session</h1><p>Please wait while we verify your access.</p></div></main>;
  }
  return admin ? <AdminPanel /> : <AdminLoginPage />;
}

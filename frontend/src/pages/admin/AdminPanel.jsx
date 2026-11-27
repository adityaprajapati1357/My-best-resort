import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, Building2, CalendarDays, CheckCircle2, CircleDollarSign, LayoutDashboard, LogOut, ShieldCheck, Tags, Ticket } from 'lucide-react';
import { useCatalog } from '../../features/catalog/CatalogContext.jsx';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { formatCurrency, makeWeekdayPrices, slugify } from '../../features/catalog/catalogUtils.js';
import AdminDashboard from '../../components/admin/AdminDashboard.jsx';
import ListingManagement from '../../components/admin/ListingManagement.jsx';
import HomepageCategoryManager from '../../components/admin/HomepageCategoryManager.jsx';
import PricingManager from '../../components/admin/PricingManager.jsx';
import ItemEditor from './ItemEditor.jsx';
import AdminBookings from './AdminBookings.jsx';
import ManualBookings from './ManualBookings.jsx';

const ADMIN_NAVIGATION = [
  { id: 'dashboard', label: 'Overview', Icon: LayoutDashboard },
  { id: 'resorts', label: 'Resorts', Icon: Building2, countKey: 'resorts' },
  { id: 'activities', label: 'Activities', Icon: Activity, countKey: 'activities' },
  { id: 'categories', label: 'Homepage cards', Icon: Tags },
  { id: 'prices', label: 'Destination prices', Icon: CircleDollarSign },
  { id: 'bookings', label: 'Online bookings', Icon: CalendarDays },
  { id: 'manual-bookings', label: 'Manual tickets', Icon: Ticket, ownerOnly: true },
];

export default function AdminPanel() {
  const { catalog, catalogLoading, catalogError, addItem, updateItem, deleteItem, updateHomeCategory } = useCatalog();
  const { admin, token, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [editor, setEditor] = useState(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const navigation = ADMIN_NAVIGATION.filter((item) => !item.ownerOnly || admin?.role === 'owner').map((item) => ({ ...item, count: item.countKey ? catalog[item.countKey].length : undefined }));
  const activeTitle = navigation.find((item) => item.id === activeTab)?.label || 'Overview';

  function flash(message) {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 4200);
  }

  async function saveItem(form) {
    const type = editor.type;
    setBusy(true);
    try {
      if (editor.item) {
        const requestedSlug = slugify(form.name);
        const collision = (catalog[type] || []).some((existing) => existing.id !== editor.item.id && existing.slug === requestedSlug);
        const uniqueSlug = collision ? `${requestedSlug}-${String(editor.item.id).slice(-4)}` : requestedSlug;
        await updateItem(type, editor.item.id, {
          name: form.name, slug: uniqueSlug, location: form.location, category: form.category,
          image: form.image, imagePublicId: form.imagePublicId || null, description: form.description, tag: form.tag, enabled: form.enabled,
          additionalInfo: form.additionalInfo || '', photos: Array.isArray(form.photos) ? form.photos : [],
          photoAssets: Array.isArray(form.photoAssets) ? form.photoAssets : [],
          advancePerPerson: Math.max(0, Number(form.advancePerPerson) || 0),
          pickupDropEnabled: Boolean(form.pickupDropEnabled), pickupDropPrice: Math.max(0, Number(form.pickupDropPrice) || 0),
        });
        flash(`${form.name} saved to the database.`);
      } else {
        const base = Math.max(0, Number(form.startingAdultPrice) || 0);
        await addItem(type, {
          ...form,
          slug: slugify(form.name),
          price: formatCurrency(base),
          startingAdultPrice: base,
          weekdayPrices: makeWeekdayPrices(base),
          dateOverrides: {},
        });
        flash(`${form.name} created in the database. Review all seven rates under Destination prices.`);
      }
      setEditor(null);
      return true;
    } catch (error) {
      flash(error.message || 'Could not save this listing.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(type, item) {
    const accepted = window.confirm(`Delete “${item.name}” permanently? If it has bookings, the database will prevent deletion; hide it instead.`);
    if (!accepted) return;
    try {
      await deleteItem(type, item.id);
      flash(`${item.name} deleted from the database.`);
    } catch (error) {
      flash(error.message || 'Could not delete this listing.');
    }
  }

  async function handleToggle(type, item) {
    try {
      await updateItem(type, item.id, { enabled: item.enabled === false });
      flash(`${item.name} visibility updated in the database.`);
    } catch (error) {
      flash(error.message || 'Could not update listing visibility.');
    }
  }

  function openNewItem(type) {
    setActiveTab(type);
    setEditor({ type, item: null });
  }

  return (
    <div className="admin-app">
      <aside className="admin-sidebar">
        <Link className="admin-brand" to="/"><span className="admin-brand-mark">mb</span><span>mybest<span>resort</span><small>ADMIN CONSOLE</small></span></Link>
        <div className="admin-side-label">WORKSPACE</div>
        <nav className="admin-side-nav" aria-label="Admin navigation">
          {navigation.map(({ id, label, Icon, count }) => (
            <button key={id} className={activeTab === id ? 'admin-nav-item active' : 'admin-nav-item'} onClick={() => setActiveTab(id)}>
              <Icon size={18} /><span>{label}</span>{count !== undefined && <small>{count}</small>}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-bottom"><ShieldCheck size={17} /><span><strong>Secure admin session</strong><small>{admin?.role || 'admin'} · {admin?.email || ''}</small></span></div>
        <button className="admin-logout-btn" type="button" onClick={logout}><LogOut size={15} /> Sign out</button>
        <Link className="admin-back-site" to="/">← Back to website</Link>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div><span className="admin-breadcrumb">MyBestResort / Admin</span><h1>{activeTitle}</h1></div>
          <div className="admin-top-actions"><span className="admin-local-badge admin-database-badge"><span /> {catalogLoading ? 'Syncing database…' : 'Connected to database'}</span><Link to="/" className="admin-view-site">View website <ArrowUpRight size={15} /></Link></div>
        </header>
        {notice && <div className="admin-toast" role="status"><CheckCircle2 size={17} /> {notice}</div>}
        {catalogError && <div className="admin-api-warning" role="alert">Catalogue sync warning: {catalogError}</div>}

        {activeTab === 'dashboard' && <AdminDashboard catalog={catalog} onSelectTab={setActiveTab} onAddItem={openNewItem} />}
        {(activeTab === 'resorts' || activeTab === 'activities') && <ListingManagement type={activeTab} catalog={catalog} onAddItem={(type) => setEditor({ type, item: null })} onEditItem={(type, item) => setEditor({ type, item })} onToggleItem={handleToggle} onDeleteItem={handleDelete} />}
        {activeTab === 'categories' && <HomepageCategoryManager catalog={catalog} updateHomeCategory={updateHomeCategory} flash={flash} />}
        {activeTab === 'prices' && <PricingManager flash={flash} />}
        {activeTab === 'bookings' && <AdminBookings />}
        {activeTab === 'manual-bookings' && admin?.role === 'owner' && <ManualBookings catalog={catalog} token={token} flash={flash} />}
      </main>

      {editor && <ItemEditor type={editor.type} item={editor.item} onClose={() => !busy && setEditor(null)} onSave={saveItem} saving={busy} />}
    </div>
  );
}

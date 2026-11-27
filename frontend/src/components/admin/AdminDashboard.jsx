import { Activity, ArrowRight, Building2, CalendarDays, CircleDollarSign, Image as ImageIcon, Plus, Settings, ShieldCheck } from 'lucide-react'

export default function AdminDashboard({ catalog, onSelectTab, onAddItem }) {
  const specialDateCount = [...catalog.resorts, ...catalog.activities]
    .reduce((sum, item) => sum + Object.keys(item.dateOverrides || {}).length, 0)

  return (
    <section className="admin-content">
      <div className="admin-welcome">
        <div>
          <span className="admin-kicker">CONTROL CENTRE</span>
          <h2>Manage your getaway catalogue.</h2>
          <p>Add resorts and activities, adjust weekday prices, and set special rates for individual dates.</p>
        </div>
        <div className="admin-welcome-icon"><Settings size={29} /></div>
      </div>

      <div className="admin-stat-grid">
        <button className="admin-stat-card" onClick={() => onSelectTab('resorts')}>
          <span className="admin-stat-icon green"><Building2 size={19} /></span>
          <small>Total resorts</small><strong>{catalog.resorts.length}</strong>
          <span>Manage resort listings <ArrowRight size={13} /></span>
        </button>
        <button className="admin-stat-card" onClick={() => onSelectTab('activities')}>
          <span className="admin-stat-icon lime"><Activity size={19} /></span>
          <small>Total activities</small><strong>{catalog.activities.length}</strong>
          <span>Manage activities <ArrowRight size={13} /></span>
        </button>
        <button className="admin-stat-card" onClick={() => onSelectTab('prices')}>
          <span className="admin-stat-icon blue"><CalendarDays size={19} /></span>
          <small>Special date rates</small><strong>{specialDateCount}</strong>
          <span>Review custom prices <ArrowRight size={13} /></span>
        </button>
      </div>

      <div className="admin-panel-card admin-quick-panel">
        <div className="admin-panel-heading"><div><span className="admin-kicker">QUICK ACTIONS</span><h3>What would you like to update?</h3></div></div>
        <div className="admin-quick-actions">
          <button onClick={() => onAddItem('resorts')}><Plus size={18} /><span><strong>Add a resort</strong><small>Create a new resort listing</small></span><ArrowRight size={16} /></button>
          <button onClick={() => onAddItem('activities')}><Plus size={18} /><span><strong>Add an activity</strong><small>Create an experience listing</small></span><ArrowRight size={16} /></button>
          <button onClick={() => onSelectTab('prices')}><CircleDollarSign size={18} /><span><strong>Update pricing</strong><small>Weekday and date-specific rates</small></span><ArrowRight size={16} /></button>
          <button onClick={() => onSelectTab('categories')}><ImageIcon size={18} /><span><strong>Homepage cards</strong><small>Edit the Resorts and Activities cards</small></span><ArrowRight size={16} /></button>
          <button onClick={() => onSelectTab('bookings')}><CalendarDays size={18} /><span><strong>View bookings</strong><small>Review customer booking requests</small></span><ArrowRight size={16} /></button>
        </div>
      </div>

      <div className="admin-warning"><ShieldCheck size={19} /><div><strong>Database-backed catalogue.</strong><p>Listing and pricing changes are saved through the protected backend API. Customer booking requests are now saved in the database. Online payment verification will be added separately.</p></div></div>
    </section>
  )
}

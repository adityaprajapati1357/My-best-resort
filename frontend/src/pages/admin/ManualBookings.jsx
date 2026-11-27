import { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Download, Plus, RefreshCw, Ticket, X } from 'lucide-react';
import { apiRequest, apiUrl } from '../../services/api.js';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const today = new Date();
const todayLocal = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const emptyForm = { listingId: '', visitDate: todayLocal, customerName: '', customerMobile: '', adultQuantity: 2, childQuantity: 0, packageName: '', manualTotalAmount: '', roomName: '', roomPrice: '', pickupDropSelected: false, advanceAmount: '' };

export default function ManualBookings({ catalog, token, flash }) {
  const [form, setForm] = useState(emptyForm);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const listings = useMemo(() => [...(catalog.resorts || []), ...(catalog.activities || [])], [catalog]);
  const selected = listings.find((item) => String(item.id) === form.listingId);
  const isCouplePackage = form.packageName === 'Couple Package';

  const calculated = useMemo(() => {
    if (isCouplePackage) { const total = Number(form.manualTotalAmount) || 0; return { destination: total, pickup: 0, room: 0, total }; }
    if (!selected || !form.visitDate) return { destination: 0, pickup: 0, room: Number(form.roomPrice) || 0, total: 0 };
    const [y, m, d] = form.visitDate.split('-').map(Number);
    const weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date(y, m - 1, d).getDay()];
    const override = selected.dateOverrides?.[form.visitDate];
    const dayPrice = override || selected.weekdayPrices?.[weekday];
    const adults = Number(form.adultQuantity) || 0;
    const children = Number(form.childQuantity) || 0;
    const destination = dayPrice ? adults * Number(dayPrice.adults || 0) + children * Number(dayPrice.kids || 0) : 0;
    const pickup = form.pickupDropSelected && selected.pickupDropEnabled ? (adults + children) * Number(selected.pickupDropPrice || 0) : 0;
    const room = Number(form.roomPrice) || 0;
    return { destination, pickup, room, total: destination + pickup + room };
  }, [selected, form.visitDate, form.adultQuantity, form.childQuantity, form.pickupDropSelected, form.roomPrice, form.manualTotalAmount, isCouplePackage]);
  const balance = calculated.total - (Number(form.advanceAmount) || 0);

  async function loadRows() {
    setLoading(true); setError('');
    try { const response = await apiRequest('/admin/manual-bookings', { token }); setRows(response.data || []); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { loadRows(); }, []);

  function setField(name, value) { setForm((current) => ({ ...current, [name]: value })); }

  async function createBooking(event) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const response = await apiRequest('/admin/manual-bookings', { token, method: 'POST', body: JSON.stringify({ ...form, adultQuantity: Number(form.adultQuantity), childQuantity: Number(form.childQuantity), roomPrice: isCouplePackage ? 0 : Number(form.roomPrice || 0), manualTotalAmount: isCouplePackage ? Number(form.manualTotalAmount || 0) : null, roomName: form.roomName, advanceAmount: Number(form.advanceAmount || 0) }) });
      flash(`Manual booking ${response.data.booking_reference} created.`);
      setForm(emptyForm); setShowForm(false); await loadRows();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  async function downloadTicket(row) {
    try {
      const response = await fetch(apiUrl(`/admin/manual-bookings/${row.id}/ticket`), { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.message || 'Could not download ticket.'); }
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `MyBestResort-Manual-${row.booking_reference}.pdf`; anchor.click(); URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  }

  const field = (label, name, type = 'text', props = {}) => <label className="admin-field">{label}<input type={type} value={form[name]} onChange={(event) => setField(name, event.target.value)} {...props} /></label>;

  return <section className="manual-bookings-page">
    <div className="admin-panel-heading"><div><span className="admin-eyebrow">OWNER WORKSPACE</span><h2>Manual bookings & tickets</h2><p>Create owner-issued tickets separately from online customer bookings.</p></div><button className="admin-primary-btn" onClick={() => { setShowForm(true); setError(''); }}><Plus size={16}/> Create manual booking</button></div>
    {error && <div className="admin-api-warning" role="alert">{error}</div>}
    {showForm && <form className="admin-panel manual-form" onSubmit={createBooking}>
      <div className="manual-form-head"><div><span className="admin-eyebrow">NEW OWNER BOOKING</span><h3>Create manual booking</h3></div><button type="button" className="admin-icon-btn" onClick={() => setShowForm(false)} aria-label="Close"><X size={18}/></button></div>
      <div className="manual-section"><h4>01 · Booking category & destination</h4><div className="admin-form-grid">
        <label className="admin-field">Resort / Activity<select required value={form.listingId} onChange={(e) => setForm((current) => ({ ...current, listingId: e.target.value, pickupDropSelected: false }))}><option value="">Select destination</option>{listings.map((item) => <option key={item.id} value={item.id}>{item.type === 'activity' ? 'Activity' : 'Resort'} · {item.name}</option>)}</select></label>
        {field('Visit date', 'visitDate', 'date', { required: true, min: todayLocal })}
      </div></div>
      <div className="manual-section"><h4>02 · Customer details</h4><div className="admin-form-grid">
        {field('Customer name', 'customerName', 'text', { required: true, minLength: 2, maxLength: 100 })}
        {field('Mobile number', 'customerMobile', 'tel', { required: true, minLength: 10, maxLength: 20 })}
        {field('Adults', 'adultQuantity', 'number', { min: 0, max: 99, required: true })}
        {field('Children', 'childQuantity', 'number', { min: 0, max: 99, required: true })}
      </div></div>
      <div className="manual-section"><h4>03 · Package selection</h4><div className="admin-form-grid">
        <label className="admin-field">Package<select value={form.packageName} onChange={(e) => setForm((current) => ({ ...current, packageName: e.target.value, roomName: current.roomName, roomPrice: e.target.value === 'Couple Package' ? '' : current.roomPrice, manualTotalAmount: e.target.value === 'Couple Package' ? current.manualTotalAmount : '' }))}><option value="">Standard / No package</option><option value="Couple Package">Couple Package</option><option value="Family Package">Family Package</option></select></label>
      </div><p className="manual-help">Package label is printed on the ticket. Destination price is calculated from the configured date/weekday rates.</p></div>
      {isCouplePackage ? <div className="manual-section manual-room-section"><h4>04 · Couple package pricing</h4><div className="admin-form-grid">
        {field('Room category / name', 'roomName', 'text', { minLength: 2, maxLength: 100, placeholder: 'e.g. Deluxe AC, Premium Cottage', required: true })}
        {field('Total couple package price (₹)', 'manualTotalAmount', 'number', { min: 1, step: '0.01', placeholder: 'Enter complete package price', required: true })}
      </div><p className="manual-help">Room category is required and will be printed as ‘ROOM INCLUDED’. Enter the complete couple package price once; no separate room price is collected.</p></div> : <div className="manual-section manual-room-section"><h4>04 · Room details <span>OPTIONAL</span></h4><div className="admin-form-grid">
        {field('Room type / name', 'roomName', 'text', { maxLength: 100, placeholder: 'e.g. Deluxe Room, Basic Room, Luxury Suite', required: Number(form.roomPrice) > 0 })}
        {field('Total room booking price (₹)', 'roomPrice', 'number', { min: 0, step: '0.01', placeholder: 'Enter total room price', required: Boolean(form.roomName) })}
      </div><p className="manual-help">Owner enters the complete room booking price once. This is not a per-night rate. Room name and price will be highlighted on the PDF ticket.</p></div>}
      <div className="manual-section"><h4>05 · Additional service</h4><div className="manual-toggle-row"><label><input type="checkbox" checked={form.pickupDropSelected} disabled={!isCouplePackage && !selected?.pickupDropEnabled} onChange={(e) => setField('pickupDropSelected', e.target.checked)}/> Add pickup & drop</label><span>{isCouplePackage ? 'Select manually if included' : selected?.pickupDropEnabled ? `${money(selected.pickupDropPrice)} per guest` : 'Not available for this listing'}</span></div></div>
      <div className="manual-section"><h4>06 · Payment summary</h4><div className="manual-payment-grid">{isCouplePackage ? <div><span>Couple package total (room included)</span><strong>{money(calculated.total)}</strong></div> : <><div><span>Destination price</span><strong>{money(calculated.destination)}</strong></div><div><span>Room price</span><strong>{money(calculated.room)}</strong></div><div><span>Pickup & drop</span><strong>{money(calculated.pickup)}</strong></div></>}<div className="manual-total"><span>Total amount</span><strong>{money(calculated.total)}</strong></div><label className="admin-field manual-advance">Advance paid (owner entry)<input type="number" min="0" step="0.01" required value={form.advanceAmount} onChange={(e) => setField('advanceAmount', e.target.value)} placeholder="Enter advance received"/></label><div className="manual-balance"><span>Balance due · Total − Advance</span><strong>{money(balance)}</strong></div></div><p className="manual-help">Advance is recorded manually. No Razorpay order or payment is created for this booking.</p></div>
      <div className="admin-modal-actions"><button type="button" className="admin-secondary-btn" onClick={() => setShowForm(false)}>Cancel</button><button className="admin-primary-btn" type="submit" disabled={saving || !selected || calculated.total <= 0 || balance < 0}>{saving ? 'Creating…' : <><Ticket size={16}/> Create manual ticket</>}</button></div>
    </form>}
    <div className="admin-panel manual-list-panel"><div className="manual-list-head"><div><h3>Owner-created tickets</h3><p>These records are stored separately from online bookings.</p></div><button className="admin-secondary-btn" onClick={loadRows}><RefreshCw size={15}/> Refresh</button></div>
      {loading ? <div className="admin-empty-state">Loading manual bookings…</div> : rows.length === 0 ? <div className="admin-empty-state">No manual bookings created yet.</div> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Reference</th><th>Customer</th><th>Destination</th><th>Visit date</th><th>Total</th><th>Advance</th><th>Balance</th><th>Ticket</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><strong>{row.booking_reference}</strong><small className="manual-source-label">MANUAL</small></td><td>{row.customer_name}<small>{row.customer_mobile}</small></td><td>{row.listing_name_snapshot}<small>{row.listing_type_snapshot}{row.package_name ? ` · ${row.package_name}` : ' · Standard'}</small>{row.room_name ? <small>{row.package_name === 'Couple Package' ? `Room included: ${row.room_name}` : `Room: ${row.room_name}`}</small> : null}{row.pickup_drop_selected ? <small>Pickup &amp; Drop included</small> : null}</td><td>{String(row.visit_date).slice(0, 10)}</td><td>{money(row.total_amount)}</td><td>{money(row.advance_amount)}</td><td>{money(row.balance_amount)}</td><td><button className="admin-secondary-btn" onClick={() => downloadTicket(row)}><Download size={14}/> PDF</button></td></tr>)}</tbody></table></div>}
    </div>
  </section>;
}

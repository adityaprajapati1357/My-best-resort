import { useCallback, useEffect, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, ClipboardList, Eye, Search, X } from 'lucide-react'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { apiRequest } from '../../services/api.js'
import { formatCurrency } from '../../features/catalog/catalogUtils.js'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'pending_payment', label: 'Payment pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'payment_failed', label: 'Payment failed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'completed', label: 'Completed' },
  { value: 'refunded', label: 'Refunded' },
]

const STATUS_LABELS = Object.fromEntries(STATUS_OPTIONS.filter((item) => item.value).map((item) => [item.value, item.label]))

function displayDate(value) {
  if (!value) return '—'
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function AdminBookings() {
  const { token } = useAuth()
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const loadBookings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' })
      if (status) params.set('status', status)
      if (search) params.set('search', search)
      const response = await apiRequest(`/admin/bookings?${params.toString()}`, { token })
      setRows(response.data || [])
      setPagination(response.pagination || { page, limit: 20, total: 0, totalPages: 0 })
    } catch (requestError) {
      setError(requestError.message || 'Could not load bookings.')
    } finally {
      setLoading(false)
    }
  }, [token, page, status, search])

  useEffect(() => { loadBookings() }, [loadBookings])

  const openDetails = async (id) => {
    setSelected(null)
    setDetailLoading(true)
    try {
      const response = await apiRequest(`/admin/bookings/${id}`, { token })
      setSelected(response.data)
    } catch (requestError) {
      setError(requestError.message || 'Could not load booking details.')
    } finally {
      setDetailLoading(false)
    }
  }

  const changeStatus = async (nextStatus) => {
    if (!selected || busy) return
    if (nextStatus === 'confirmed') {
      const accepted = window.confirm('Confirm only after the advance payment has been verified manually. Online payment verification is not connected yet. Continue?')
      if (!accepted) return
    } else if (nextStatus === 'cancelled' && !window.confirm('Cancel this booking? This action cannot be undone from the dashboard.')) {
      return
    }
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const response = await apiRequest(`/admin/bookings/${selected.id}/status`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ status: nextStatus }),
      })
      setNotice(response.message || 'Booking status updated.')
      await loadBookings()
      await openDetails(selected.id)
    } catch (requestError) {
      setError(requestError.message || 'Could not update booking status.')
    } finally {
      setBusy(false)
    }
  }

  function submitSearch(event) {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  const canConfirm = selected && ['pending_payment', 'payment_failed'].includes(selected.status)
  const canCancel = selected && ['pending_payment', 'payment_failed', 'confirmed'].includes(selected.status)
  const canComplete = selected && selected.status === 'confirmed'

  return (
    <section className="admin-content admin-bookings-page">
      <div className="admin-list-intro">
        <div><span className="admin-kicker">CUSTOMER RESERVATIONS</span><h2>Booking management</h2><p>Review booking requests, contact customers and update reservation status.</p></div>
        <div className="admin-bookings-total"><ClipboardList size={18} /><span><strong>{pagination.total}</strong><small>Total bookings</small></span></div>
      </div>

      <div className="admin-panel-card admin-bookings-toolbar">
        <form className="admin-booking-search" onSubmit={submitSearch}>
          <label className="admin-booking-search-box"><Search size={16} /><input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search reference, customer, mobile or listing" /></label>
          <button className="admin-primary-btn" type="submit">Search</button>
        </form>
        <label className="admin-booking-filter"><span>Status</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>{STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      </div>

      {notice && <div className="admin-booking-notice" role="status"><Check size={15} />{notice}</div>}
      {error && <div className="admin-booking-error" role="alert">{error}</div>}

      <div className="admin-panel-card admin-bookings-table-card">
        <div className="admin-panel-heading"><div><span className="admin-kicker">LATEST REQUESTS</span><h3>Bookings</h3></div><span className="admin-bookings-count">{pagination.total} records</span></div>
        <div className="admin-table-wrap">
          <table className="admin-bookings-table">
            <thead><tr><th>Reference</th><th>Customer</th><th>Destination</th><th>Visit date</th><th>Guests</th><th>Total</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {loading ? <tr><td className="admin-empty" colSpan="8">Loading bookings…</td></tr> : rows.length === 0 ? <tr><td className="admin-empty" colSpan="8">No bookings match this filter yet.</td></tr> : rows.map((booking) => (
                <tr key={booking.id}>
                  <td><strong className="booking-reference-cell">{booking.bookingReference}</strong><small>{new Date(booking.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small></td>
                  <td><strong>{booking.customerName}</strong><small>{booking.customerMobile}</small></td>
                  <td><strong>{booking.listingName}</strong><small>{booking.listingType}</small></td>
                  <td>{displayDate(booking.visitDate)}</td>
                  <td>{booking.adultQuantity} adult · {booking.childQuantity} child</td>
                  <td><strong>{formatCurrency(booking.totalAmount)}</strong><small>Advance {formatCurrency(booking.advanceAmount)}</small></td>
                  <td><span className={`admin-booking-status status-${booking.status}`}>{STATUS_LABELS[booking.status] || booking.status}</span></td>
                  <td><button type="button" className="admin-icon-btn" onClick={() => openDetails(booking.id)} aria-label={`View ${booking.bookingReference}`} title="View booking"><Eye size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="admin-bookings-pagination"><span>Page {pagination.page || page} of {Math.max(1, pagination.totalPages || 1)} · {pagination.total} total</span><div><button type="button" className="admin-icon-btn" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Previous page"><ChevronLeft size={17} /></button><button type="button" className="admin-icon-btn" disabled={page >= (pagination.totalPages || 1) || loading} onClick={() => setPage((value) => value + 1)} aria-label="Next page"><ChevronRight size={17} /></button></div></div>
      </div>

      {detailLoading && <div className="admin-modal-backdrop"><div className="admin-modal admin-booking-modal"><p className="admin-empty-state">Loading booking details…</p></div></div>}
      {selected && (
        <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setSelected(null) }}>
          <section className="admin-modal admin-booking-modal" role="dialog" aria-modal="true" aria-labelledby="booking-detail-title">
            <header><div><span className="admin-kicker">BOOKING DETAILS</span><h2 id="booking-detail-title">{selected.bookingReference}</h2><p className="admin-modal-subtitle">Created {new Date(selected.createdAt).toLocaleString('en-IN')}</p></div><button className="admin-icon-btn" type="button" onClick={() => setSelected(null)} disabled={busy} aria-label="Close details"><X size={17} /></button></header>
            <div className="admin-booking-detail-grid">
              <div><span>Customer</span><strong>{selected.customerName}</strong><small>{selected.customerMobile}</small><small>{selected.customerEmail || 'No email provided'}</small></div>
              <div><span>Destination</span><strong>{selected.listingName}</strong><small>{selected.listingType}</small><small>{selected.customerLocation || 'Location not provided'}</small></div>
              <div><span>Visit date</span><strong>{displayDate(selected.visitDate)}</strong><small>{selected.adultQuantity} adult · {selected.childQuantity} child</small></div>
              <div><span>Current status</span><strong><span className={`admin-booking-status status-${selected.status}`}>{STATUS_LABELS[selected.status] || selected.status}</span></strong><small>Payment: {selected.latestPaymentStatus ? selected.latestPaymentStatus : 'No online payment record'}</small></div>
            </div>
            <div className="admin-booking-breakdown">
              <div><span>Adult tickets ({selected.adultQuantity} × {formatCurrency(selected.adultUnitPrice)})</span><strong>{formatCurrency(selected.adultQuantity * selected.adultUnitPrice)}</strong></div>
              <div><span>Child tickets ({selected.childQuantity} × {formatCurrency(selected.childUnitPrice)})</span><strong>{formatCurrency(selected.childQuantity * selected.childUnitPrice)}</strong></div>
              {selected.pickupDropSelected && <div><span>Pickup & drop</span><strong>{formatCurrency(selected.pickupDropAmount)}</strong></div>}
              <div><span>Total amount</span><strong>{formatCurrency(selected.totalAmount)}</strong></div>
              <div><span>Advance due</span><strong>{formatCurrency(selected.advanceAmount)}</strong></div>
              <div><span>Balance pending</span><strong>{formatCurrency(selected.pendingAmount)}</strong></div>
            </div>
            {selected.payments?.length > 0 && <div className="admin-booking-payments"><h4>Payment records</h4>{selected.payments.map((payment) => <div key={payment.id}><span>{payment.provider} · {payment.status}{payment.paymentMethod ? ` · ${payment.paymentMethod}` : ''}</span><strong>{formatCurrency(payment.amount)}</strong></div>)}</div>}
            <p className="admin-booking-warning">Razorpay payments are confirmed automatically only after the server verifies a captured payment. For cash or manual transfers, confirm only after checking the amount in the business bank account.</p>
            <div className="admin-modal-actions">
              {canCancel && <button type="button" className="admin-secondary-btn" disabled={busy} onClick={() => changeStatus('cancelled')}>Cancel booking</button>}
              {canComplete && <button type="button" className="admin-secondary-btn" disabled={busy} onClick={() => changeStatus('completed')}>Mark completed</button>}
              {canConfirm && <button type="button" className="admin-primary-btn" disabled={busy} onClick={() => changeStatus('confirmed')}>{busy ? 'Updating…' : 'Confirm booking'}</button>}
            </div>
          </section>
        </div>
      )}
    </section>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, MapPin, ShieldCheck } from 'lucide-react'
import { useCatalog } from '../../features/catalog/CatalogContext.jsx'
import { formatCurrency, ratesForDate, todayISO } from '../../features/catalog/catalogUtils.js'
import Footer from '../../components/layout/Footer.jsx'
import { apiRequest, apiUrl } from '../../services/api.js'


function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve(true)
  return new Promise((resolve, reject) => {
    const existingScript = document.querySelector('script[data-razorpay-checkout]')
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(true), { once: true })
      existingScript.addEventListener('error', () => reject(new Error('Razorpay Checkout could not be loaded. Check your internet connection and try again.')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.dataset.razorpayCheckout = 'true'
    script.onload = () => resolve(true)
    script.onerror = () => { script.remove(); reject(new Error('Razorpay Checkout could not be loaded. Check your internet connection and try again.')) }
    document.body.appendChild(script)
  })
}

function generateBookingRequestId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16)
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16)
  })
}

function DetailsContent({ value, listingLabel }) {
  if (!value?.trim()) return null
  return (
    <section className="detail-additional-card">
      <span className="detail-section-kicker">PLAN YOUR EXPERIENCE</span>
      <h2>{listingLabel === 'resort' ? 'Resort overview & additional information' : 'Activity overview & additional information'}</h2>
      <div className="detail-additional-copy">{value}</div>
    </section>
  )
}

export default function DetailPage({ type }) {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { catalog } = useCatalog()
  const isResort = type === 'resorts'
  const listingLabel = isResort ? 'resort' : 'activity'
  const items = catalog[type] || []
  const item = items.find((entry) => entry.slug === slug && entry.enabled !== false)
  const [selectedDate, setSelectedDate] = useState(todayISO())
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0)
  const [adultCount, setAdultCount] = useState(1)
  const [childCount, setChildCount] = useState(0)
  const [pickupDrop, setPickupDrop] = useState(false)
  const [guestName, setGuestName] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [guestMobile, setGuestMobile] = useState('')
  const [guestLocation, setGuestLocation] = useState('')
  const [bookingMessage, setBookingMessage] = useState('')
  const [bookingSubmitting, setBookingSubmitting] = useState(false)
  const [bookingRequestId, setBookingRequestId] = useState('')
  const [createdBooking, setCreatedBooking] = useState(null)
  const [paymentProcessing, setPaymentProcessing] = useState(false)
  const [paymentMessage, setPaymentMessage] = useState('')
  const [pendingPaymentVerification, setPendingPaymentVerification] = useState(null)

  const photos = useMemo(() => {
    if (!item) return []
    const candidates = [item.image, ...(Array.isArray(item.photos) ? item.photos : [])]
    return [...new Set(candidates.map((photo) => String(photo || '').trim()).filter(Boolean))]
  }, [item])
  const rates = ratesForDate(item, selectedDate)
  const adultPrice = Math.max(0, Number(rates.adults) || 0)
  const childPrice = Math.max(0, Number(rates.kids) || 0)
  const safeAdultCount = Math.max(0, Number(adultCount) || 0)
  const safeChildCount = Math.max(0, Number(childCount) || 0)
  const guestCount = safeAdultCount + safeChildCount
  const ticketAmount = safeAdultCount * adultPrice + safeChildCount * childPrice
  const pickupDropEnabled = item?.pickupDropEnabled === true
  const pickupDropPrice = Math.max(0, Number(item?.pickupDropPrice ?? 100) || 0)
  const pickupDropAmount = pickupDropEnabled && pickupDrop ? pickupDropPrice * guestCount : 0
  const totalAmount = ticketAmount + pickupDropAmount
  const advancePerPerson = Math.max(0, Number(item?.advancePerPerson ?? 70) || 0)
  const totalAdvance = Math.min(totalAmount, advancePerPerson * guestCount)
  const totalPending = Math.max(0, totalAmount - totalAdvance)
  const priceDateLabel = selectedDate
    ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'selected date'

  useEffect(() => {
    setSelectedPhotoIndex(0)
    setAdultCount(1)
    setChildCount(0)
    setPickupDrop(false)
    setBookingMessage('')
    setCreatedBooking(null)
    setPaymentMessage('')
    setPendingPaymentVerification(null)
    setBookingRequestId('')
    if (!pickupDropEnabled) setPickupDrop(false)
  }, [item?.id, pickupDropEnabled])

  if (!item) {
    return <main className="shell not-found"><span className="eyebrow">NOT FOUND</span><h1>This listing is not available.</h1><Link className="button button-dark" to={`/${type}`}>Browse {type} <ArrowRight size={16} /></Link></main>
  }

  async function handleBookingSubmit(event) {
    event.preventDefault()
    if (bookingSubmitting || createdBooking) return
    if (guestCount < 1) {
      setBookingMessage('Please select at least one adult or child before continuing.')
      return
    }
    if (totalAmount <= 0) {
      setBookingMessage('A valid ticket price is not configured for this date. Please contact the resort.')
      return
    }

    setBookingSubmitting(true)
    setBookingMessage('')
    const activeRequestId = bookingRequestId || generateBookingRequestId()
    setBookingRequestId(activeRequestId)
    try {
      const response = await apiRequest('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: activeRequestId,
          listingId: item.id,
          visitDate: selectedDate,
          customerName: guestName.trim(),
          customerEmail: guestEmail.trim(),
          customerMobile: guestMobile.trim(),
          customerLocation: guestLocation.trim(),
          adultQuantity: safeAdultCount,
          childQuantity: safeChildCount,
          pickupDropSelected: pickupDrop,
        }),
      })
      setCreatedBooking(response.data)
    } catch (error) {
      setBookingMessage(error.message || 'Your booking could not be saved. Please try again.')
    } finally {
      setBookingSubmitting(false)
    }
  }

  async function verifyPaymentResponse(paymentResponse) {
    if (!createdBooking || !paymentResponse || paymentProcessing) return
    setPaymentProcessing(true)
    setPaymentMessage('Verifying payment securely with the server…')
    try {
      const response = await apiRequest(`/bookings/${encodeURIComponent(createdBooking.bookingReference)}/verify-payment`, {
        method: 'POST',
        body: JSON.stringify(paymentResponse),
      })
      setCreatedBooking((current) => current ? {
        ...current,
        status: response.data.bookingStatus,
        paymentStatus: response.data.paymentStatus,
        ticketReady: response.data.ticketReady === true || current.ticketReady === true,
      } : current)
      setPendingPaymentVerification(null)
      setPaymentMessage(response.message || 'Payment status checked successfully.')
    } catch (error) {
      setPendingPaymentVerification(paymentResponse)
      setPaymentMessage(`${error.message || 'Payment verification could not be completed.'} Do not pay again yet. Retry verification below.`)
    } finally {
      setPaymentProcessing(false)
    }
  }

  async function handlePayAdvance() {
    if (!createdBooking || paymentProcessing) return
    if (createdBooking.paymentStatus === 'authorized') {
      setPaymentMessage('Your payment is authorized and awaiting capture. Please do not pay again; contact the resort if it does not update.')
      return
    }
    setPaymentProcessing(true)
    setPaymentMessage('Preparing secure payment…')
    try {
      const orderResponse = await apiRequest(`/bookings/${encodeURIComponent(createdBooking.bookingReference)}/payment-order`, {
        method: 'POST',
      })
      const order = orderResponse.data
      await loadRazorpayCheckout()

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'MyBestResort',
        description: `Advance payment for ${createdBooking.listingName}`,
        order_id: order.orderId,
        prefill: order.customer,
        notes: { booking_reference: createdBooking.bookingReference },
        theme: { color: '#174b39' },
        modal: {
          ondismiss: () => setPaymentMessage('Payment window closed. Your booking request is still saved; you can retry the advance payment.'),
        },
        handler: (paymentResponse) => { void verifyPaymentResponse(paymentResponse) },
      })
      checkout.on('payment.failed', (event) => {
        const description = event?.error?.description || event?.error?.reason || 'Payment was not completed.'
        setPaymentMessage(`${description} Your booking request is saved. You can try the advance payment again.`)
      })
      checkout.open()
      setPaymentMessage('')
    } catch (error) {
      setPaymentMessage(error.message || 'Could not start payment. Your booking request is still saved.')
    } finally {
      setPaymentProcessing(false)
    }
  }

  const currentPhoto = photos[Math.min(selectedPhotoIndex, Math.max(photos.length - 1, 0))] || item.image

  return (
    <>
      <main className={`shell detail-main detail-main-resort detail-main-${type}`}>
        <button className="back-link" onClick={() => navigate(`/${type}`)}><ArrowLeft size={15} /> Back to {type}</button>

        <div className="resort-detail-grid">
          <div className="resort-detail-content">
            <section className="resort-gallery" aria-label={`${item.name} photo gallery`}>
              <div className="resort-gallery-main">
                <img key={currentPhoto} src={currentPhoto} alt={`${item.name} photo ${selectedPhotoIndex + 1}`} />
                {item.tag && <span className="listing-tag">{item.tag}</span>}
                {photos.length > 1 && <span className="resort-gallery-count">{selectedPhotoIndex + 1} / {photos.length} photos</span>}
                {photos.length > 1 && <>
                  <button type="button" className="resort-gallery-arrow resort-gallery-prev" onClick={() => setSelectedPhotoIndex((index) => (index - 1 + photos.length) % photos.length)} aria-label="Previous photo"><ChevronLeft size={21} /></button>
                  <button type="button" className="resort-gallery-arrow resort-gallery-next" onClick={() => setSelectedPhotoIndex((index) => (index + 1) % photos.length)} aria-label="Next photo"><ChevronRight size={21} /></button>
                </>}
              </div>
              {photos.length > 1 && <div className="resort-gallery-thumbnails" aria-label="Choose a photo">
                {photos.map((photo, index) => <button type="button" className={index === selectedPhotoIndex ? 'resort-gallery-thumb active' : 'resort-gallery-thumb'} key={`${photo}-${index}`} onClick={() => setSelectedPhotoIndex(index)} aria-label={`Show photo ${index + 1}`} aria-pressed={index === selectedPhotoIndex}>
                  <img src={photo} alt="" loading="lazy" />
                </button>)}
              </div>}
            </section>

            <section className="detail-copy resort-detail-heading">
              <div className="eyebrow"><span className="eyebrow-line" /> {item.category.toUpperCase()}</div>
              <h1>{item.name}</h1>
              <div className="listing-location"><MapPin size={15} /> {item.location}</div>
              {item.description && <p>{item.description}</p>}
            </section>

            <DetailsContent value={item.additionalInfo} listingLabel={listingLabel} />
          </div>

          <aside className="resort-booking-card" aria-label={`${isResort ? 'Resort' : 'Activity'} booking form`}>
            <div className="resort-booking-heading">
              <span className="detail-section-kicker">{isResort ? 'PLAN YOUR VISIT' : 'RESERVE YOUR EXPERIENCE'}</span>
              <h2>{isResort ? 'Book your visit' : 'Book this activity'}</h2>
              <p>Choose your date and guest count to see a clear price breakdown before continuing.</p>
            </div>
            {createdBooking ? (
              <div className="resort-booking-confirmation" role="status" aria-live="polite">
                <div className="booking-confirmation-icon"><CheckCircle2 size={25} /></div>
                <span className="detail-section-kicker">{createdBooking.paymentStatus === 'captured' ? 'PAYMENT VERIFIED' : 'REQUEST SAVED'}</span>
                <h3>Thank you, {createdBooking.customerName}.</h3>
                <p>Your booking request has been saved. Keep this reference number for future communication.</p>
                <div className="booking-reference-box">
                  <span>Booking reference</span>
                  <strong>{createdBooking.bookingReference}</strong>
                </div>
                <div className="booking-confirmation-lines">
                  <div><span>Destination</span><strong>{createdBooking.listingName}</strong></div>
                  <div><span>Visit date</span><strong>{new Date(`${createdBooking.visitDate}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</strong></div>
                  <div><span>Guests</span><strong>{createdBooking.adultQuantity} adult · {createdBooking.childQuantity} child</strong></div>
                  <div><span>Total amount</span><strong>{formatCurrency(createdBooking.totalAmount)}</strong></div>
                  <div><span>Advance due</span><strong>{formatCurrency(createdBooking.advanceAmount)}</strong></div>
                  <div><span>Balance after advance</span><strong>{formatCurrency(createdBooking.pendingAmount)}</strong></div>
                </div>
                <div className="booking-confirmation-status"><span>Status</span><strong>{createdBooking.paymentStatus === 'captured' ? 'Payment successful · Booking confirmed' : createdBooking.paymentStatus === 'authorized' ? 'Payment authorized · Capture pending' : createdBooking.status === 'confirmed' ? 'Booking confirmed by resort' : 'Advance payment pending'}</strong></div>
                {createdBooking.paymentStatus === 'captured' && createdBooking.status === 'confirmed' && (
                  <a className="resort-booking-submit" href={apiUrl(`/bookings/${encodeURIComponent(createdBooking.bookingReference)}/ticket`)} target="_blank" rel="noreferrer">
                    <span className="booking-submit-label">Download entry ticket (PDF)</span><ArrowRight size={16} />
                  </a>
                )}
                {createdBooking.paymentStatus !== 'captured' && createdBooking.status !== 'confirmed' && createdBooking.paymentStatus !== 'authorized' && !pendingPaymentVerification && (
                  <button className="resort-booking-submit" type="button" onClick={handlePayAdvance} disabled={paymentProcessing}>
                    <span className="booking-submit-label">{paymentProcessing ? 'Opening secure checkout…' : 'Pay advance with Razorpay'}</span>
                    <span className="booking-submit-amount">{formatCurrency(createdBooking.advanceAmount)}</span>
                    <ArrowRight size={16} />
                  </button>
                )}
                {pendingPaymentVerification && (
                  <button className="resort-booking-submit" type="button" onClick={() => verifyPaymentResponse(pendingPaymentVerification)} disabled={paymentProcessing}>
                    {paymentProcessing ? 'Verifying…' : 'Retry payment verification'}
                  </button>
                )}
                <p className="booking-confirmation-note"><ShieldCheck size={15} /> {createdBooking.paymentStatus === 'captured' ? 'Razorpay payment has been verified by the server.' : createdBooking.paymentStatus === 'authorized' ? 'Payment is not captured yet. The booking will be confirmed only after capture.' : createdBooking.status === 'confirmed' ? 'The resort team has confirmed this booking.' : 'Your booking request is saved. It becomes confirmed only after the advance is captured and verified.'}</p>
                {paymentMessage && <div className="resort-booking-message" role="alert"><ShieldCheck size={17} /><span>{paymentMessage}</span></div>}
                <button className="resort-booking-submit" type="button" onClick={() => navigate(`/${type}`)}>Browse more {type} <ArrowRight size={16} /></button>
              </div>
            ) : (
              <form onSubmit={handleBookingSubmit} className="resort-booking-form">
                <label className="resort-booking-field field-full"><span>{isResort ? 'Visit date' : 'Activity date'}</span>
                  <span className="resort-booking-input-icon"><CalendarDays size={16} /><input type="date" min={todayISO()} value={selectedDate} required onChange={(event) => { setSelectedDate(event.target.value); setBookingRequestId(''); setBookingMessage('') }} /></span>
                </label>

                <div className="resort-booking-section-label">Personal details</div>
                <label className="resort-booking-field field-full"><span>Full name *</span><input value={guestName} onChange={(event) => { setGuestName(event.target.value); setBookingRequestId('') }} autoComplete="name" required minLength={2} maxLength={100} placeholder="Enter your name" /></label>
                <label className="resort-booking-field field-full"><span>Email address</span><input type="email" value={guestEmail} onChange={(event) => { setGuestEmail(event.target.value); setBookingRequestId('') }} autoComplete="email" maxLength={255} placeholder="you@example.com" /></label>
                <div className="resort-booking-form-row">
                  <label className="resort-booking-field"><span>Mobile number *</span><input type="tel" value={guestMobile} onChange={(event) => { setGuestMobile(event.target.value); setBookingRequestId('') }} autoComplete="tel" required minLength={10} maxLength={20} pattern="[0-9+() .-]{10,20}" placeholder="Mobile number" /></label>
                  <label className="resort-booking-field"><span>City / location</span><input value={guestLocation} onChange={(event) => { setGuestLocation(event.target.value); setBookingRequestId('') }} autoComplete="address-level2" placeholder="Your city" maxLength={100} /></label>
                </div>

                <div className="resort-booking-section-label">Ticket price <span>for {priceDateLabel}</span></div>
                <div className="resort-guest-row">
                  <div className="resort-guest-price"><span>Adult</span><strong>{formatCurrency(adultPrice)}</strong></div>
                  <label className="resort-quantity-field"><span className="visually-hidden">Number of adults</span><input type="number" min="0" max="99" value={adultCount} onChange={(event) => { setAdultCount(Math.min(99, Math.max(0, Number(event.target.value) || 0))); setBookingRequestId(''); setBookingMessage('') }} aria-label="Number of adults" /></label>
                </div>
                <div className="resort-guest-row">
                  <div className="resort-guest-price"><span>Child</span><strong>{formatCurrency(childPrice)}</strong></div>
                  <label className="resort-quantity-field"><span className="visually-hidden">Number of children</span><input type="number" min="0" max="99" value={childCount} onChange={(event) => { setChildCount(Math.min(99, Math.max(0, Number(event.target.value) || 0))); setBookingRequestId(''); setBookingMessage('') }} aria-label="Number of children" /></label>
                </div>
                <div className="resort-booking-total-row"><span>Total advance</span><strong>{formatCurrency(totalAdvance)}</strong></div>
                <div className="resort-booking-total-row"><span>Total pending</span><strong>{formatCurrency(totalPending)}</strong></div>

                {pickupDropEnabled && (
                  <>
                    <div className="resort-booking-section-label resort-extra-label">Optional extra</div>
                    <label className="resort-pickup-option">
                      <input type="checkbox" checked={pickupDrop} onChange={(event) => { setPickupDrop(event.target.checked); setBookingRequestId(''); setBookingMessage('') }} />
                      <span>Pickup & drop <small>({formatCurrency(pickupDropPrice)} per guest)</small></span>
                      <strong>{formatCurrency(pickupDropAmount)}</strong>
                    </label>
                  </>
                )}

                <div className="resort-booking-grand-total"><span>Total amount</span><strong>{formatCurrency(totalAmount)}</strong></div>
                <button className="resort-booking-submit" type="submit" disabled={bookingSubmitting}><span className="booking-submit-label">{bookingSubmitting ? 'Saving request…' : 'Submit booking request'}</span><span className="booking-submit-amount">Advance {formatCurrency(totalAdvance)}</span><ArrowRight size={16} /></button>
                <p className="resort-booking-demo-note"><ShieldCheck size={15} /> Your booking request is saved first. You can then securely pay the advance through Razorpay.</p>
                {bookingMessage && <div className="resort-booking-message" role="alert"><CheckCircle2 size={17} /><span>{bookingMessage}</span></div>}
              </form>
            )}
          </aside>
        </div>
      </main>
      <Footer />
    </>
  )
}

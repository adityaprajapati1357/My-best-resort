import { useState } from 'react'
import { Clock3, Mail, MapPin, Phone, Send } from 'lucide-react'
import { siteDetails } from '../../config/siteDetails.js'
import Footer from '../../components/layout/Footer.jsx'

export default function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' })
  const [notice, setNotice] = useState('')

  function handleChange(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    setNotice('Your form is filled in. Message delivery is not connected yet; we will add the email/API integration in a later phase.')
  }

  return (
    <main className="contact-page">
      <section className="contact-page-heading">
        <div className="shell">
          <div className="eyebrow"><span className="eyebrow-line" /> WE’RE HERE TO HELP</div>
          <h1>Contact <em>Us</em></h1>
          <p>Questions about MyBestResort? Leave a message or use the contact details below. We’ll connect the form to your email in a later development phase.</p>
        </div>
      </section>

      <section className="shell contact-layout section-space">
        <div className="contact-info-column">
          <div className="contact-info-intro">
            <span className="eyebrow"><span className="eyebrow-line" /> GET IN TOUCH</span>
            <h2>Let’s start a<br /><em>conversation.</em></h2>
            <p>Replace the placeholder contact information in the <code>siteDetails</code> object in <code>src/config/siteDetails.js</code>.</p>
          </div>
          <div className="contact-info-card">
            <span className="contact-info-icon"><Mail size={19} /></span>
            <div><small>Email</small><a href={`mailto:${siteDetails.email}`}>{siteDetails.email}</a></div>
          </div>
          <div className="contact-info-card">
            <span className="contact-info-icon"><Phone size={19} /></span>
            <div><small>Contact person / phone</small><strong>{siteDetails.contactName}</strong><span>{siteDetails.phone}</span></div>
          </div>
          <div className="contact-info-card">
            <span className="contact-info-icon"><MapPin size={19} /></span>
            <div><small>Address</small><strong>{siteDetails.address}</strong><span>{siteDetails.serviceArea}</span></div>
          </div>
          <div className="contact-info-card">
            <span className="contact-info-icon"><Clock3 size={19} /></span>
            <div><small>Hours</small><strong>{siteDetails.hours}</strong></div>
          </div>
          <div className="contact-map-placeholder">
            <MapPin size={25} />
            <strong>Your location goes here</strong>
            <span>Add a verified map embed after the business address is finalized.</span>
          </div>
        </div>

        <div className="contact-form-card">
          <div className="contact-form-heading"><span className="eyebrow"><span className="eyebrow-line" /> SEND A MESSAGE</span><h2>How can we <em>help?</em></h2><p>Fill in the details below. Required fields are marked with an asterisk.</p></div>
          <form className="contact-form" onSubmit={handleSubmit}>
            <label className="form-field form-field-full">Full name <span>*</span><input name="name" value={form.name} onChange={handleChange} autoComplete="name" placeholder="Enter your name" required /></label>
            <div className="form-row">
              <label className="form-field">Email address <span>*</span><input name="email" type="email" value={form.email} onChange={handleChange} autoComplete="email" placeholder="you@example.com" required /></label>
              <label className="form-field">Mobile number<input name="phone" type="tel" value={form.phone} onChange={handleChange} autoComplete="tel" placeholder="Optional" /></label>
            </div>
            <label className="form-field form-field-full">Your message <span>*</span><textarea name="message" value={form.message} onChange={handleChange} rows="5" placeholder="Tell us how we can help..." required /></label>
            <button className="button button-dark contact-submit" type="submit">Prepare message <Send size={16} /></button>
            {notice && <p className="form-notice" role="status">{notice}</p>}
            <p className="form-disclaimer">Preview only — this form does not send or store your message yet.</p>
          </form>
        </div>
      </section>
      <Footer />
    </main>
  )
}

import { Link } from 'react-router-dom'
import { Mail, MapPin, Phone } from 'lucide-react'
import Brand from './Brand.jsx'
import { siteDetails } from '../../config/siteDetails.js'

export default function Footer() {
  const socialLinks = [
    { label: 'Facebook', href: siteDetails.socials.facebook, mark: 'f' },
    { label: 'Instagram', href: siteDetails.socials.instagram, mark: 'ig' },
    { label: 'YouTube', href: siteDetails.socials.youtube, mark: 'yt' },
    { label: 'LinkedIn', href: siteDetails.socials.linkedin, mark: 'in' },
  ]

  return (
    <footer className="site-footer" id="site-footer">
      <div className="shell footer-main">
        <div className="footer-brand-block">
          <Brand light />
          <p>Little escapes. Big memories. Find your kind of getaway with MyBestResort.</p>
          <div className="footer-socials" aria-label="Social media links">
            {socialLinks.map(({ label, href, mark }) => href ? (
              <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label}>{mark}</a>
            ) : (
              <span key={label} title={`Add your ${label} URL in src/config/siteDetails.js`} aria-label={`${label} link not configured`}>{mark}</span>
            ))}
          </div>
        </div>
        <div className="footer-column">
          <h3>Explore</h3>
          <Link to="/">Home</Link>
          <Link to="/resorts">Resorts</Link>
          <Link to="/activities">Activities</Link>
        </div>
        <div className="footer-column">
          <h3>MyBestResort</h3>
          <Link to="/about-us">About Us</Link>
          <Link to="/contact">Contact Us</Link>
          <Link to="/admin">Admin preview</Link>
          <span className="footer-muted-link" title="Legal content will be added before launch">Privacy Policy</span>
          <span className="footer-muted-link" title="Legal content will be added before launch">Terms &amp; Conditions</span>
        </div>
        <div className="footer-column footer-contact">
          <h3>Get in touch</h3>
          <span><Mail size={15} /> {siteDetails.email}</span>
          <span><Phone size={15} /> {siteDetails.phone}</span>
          <span><MapPin size={15} /> {siteDetails.serviceArea}</span>
        </div>
      </div>
      <div className="footer-bottom">
        <div className="shell footer-bottom-inner">
          <span>© {new Date().getFullYear()} MyBestResort. All rights reserved.</span>
          <span className="preview-label"><span /> Website preview — contact details are placeholders</span>
        </div>
      </div>
    </footer>
  )
}

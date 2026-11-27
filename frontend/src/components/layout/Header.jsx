import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import Brand from './Brand.jsx'

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const links = [
    { label: 'Home', to: '/' },
    { label: 'Resorts', to: '/resorts' },
    { label: 'Activities', to: '/activities' },
    { label: 'About Us', to: '/about-us' },
    { label: 'Contact', to: '/contact' },
  ]

  return (
    <header className="site-header">
      <div className="topline">
        <span>Little escapes. Big memories.</span>
        <Link to="/contact" className="topline-help">Need help? <strong>Talk to our team <ArrowUpRight size={13} /></strong></Link>
      </div>
      <div className="nav-wrap">
        <Brand />
        <button className="menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav className={`main-nav ${menuOpen ? 'nav-open' : ''}`} aria-label="Main navigation">
          {links.map((link) => (
            <Link key={link.to} to={link.to} onClick={() => setMenuOpen(false)} className={location.pathname === link.to ? 'nav-link active' : 'nav-link'}>{link.label}</Link>
          ))}
          <Link to="/#holiday-attractions" className="nav-cta" onClick={() => setMenuOpen(false)}>Explore getaways <ArrowUpRight size={16} /></Link>
        </nav>
      </div>
    </header>
  )
}

import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, MapPin, Search, ShieldCheck } from 'lucide-react'
import { useCatalog } from '../../features/catalog/CatalogContext.jsx'
import { formatStartingPrice } from '../../features/catalog/catalogUtils.js'
import Footer from '../../components/layout/Footer.jsx'

export default function ListingPage({ type }) {
  const navigate = useNavigate()
  const { catalog } = useCatalog()
  const isResorts = type === 'resorts'
  const items = (catalog[type] || []).filter((item) => item.enabled !== false)
  const [query, setQuery] = useState('')
  const filteredItems = useMemo(() => items.filter((item) => `${item.name} ${item.location} ${item.category}`.toLowerCase().includes(query.toLowerCase())), [items, query])
  const title = isResorts ? 'Find your happy place.' : 'Make a day of it.'
  const subtitle = isResorts
    ? 'Explore resort-style escapes for pool days, family time and a well-earned change of scene.'
    : 'Browse outdoor adventures and memorable things to do, from nature escapes to water fun.'

  return (
    <>
      <section className="listing-hero">
        <div className="shell listing-hero-inner">
          <button className="back-link" onClick={() => navigate('/')}><ArrowLeft size={15} /> Back to home</button>
          <div className="eyebrow"><span className="eyebrow-line" /> {isResorts ? 'STAY A LITTLE LONGER' : 'MAKE EVERY MOMENT COUNT'}</div>
          <h1>{title.split(' ').slice(0, -1).join(' ')} <em>{title.split(' ').slice(-1)}</em></h1>
          <p>{subtitle}</p>
          <div className="listing-search"><Search size={18} /><input aria-label={`Search ${type}`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isResorts ? 'Search resorts or locations' : 'Search activities or locations'} /><span>{filteredItems.length} experiences</span></div>
        </div>
      </section>
      <main className="shell listing-main">
        <div className="listing-toolbar"><div><span className="eyebrow-line" /> <span>{isResorts ? 'THE STAY COLLECTION' : 'THE EXPERIENCE COLLECTION'}</span></div><span>Explore listings <ChevronDown size={15} /></span></div>
        <div className="listing-grid">
          {filteredItems.map((item, index) => (
            <article className="listing-card" key={item.slug}>
              <Link className="listing-image" to={`/${type}/${item.slug}`} aria-label={`View ${item.name}`}>
                <img src={item.image} alt={item.name} loading="lazy" />
                <span className="listing-tag">{item.tag}</span>
                <span className="image-arrow"><ArrowUpRight size={19} /></span>
              </Link>
              <div className="listing-card-body">
                <div className="listing-category">{item.category}</div>
                <h2><Link to={`/${type}/${item.slug}`}>{item.name}</Link></h2>
                <div className="listing-location"><MapPin size={14} /> {item.location}</div>
                <p>{item.description}</p>
                <div className="listing-card-bottom"><div><small>Starting adult price</small><strong>{formatStartingPrice(item)}</strong></div><Link className="text-action" to={`/${type}/${item.slug}`}>View details <ArrowRight size={16} /></Link></div>
              </div>
            </article>
          ))}
        </div>
        {filteredItems.length === 0 && <div className="empty-state"><Search size={26} /><h2>No matching results</h2><p>Try another name or location.</p></div>}
        <div className="sample-banner"><ShieldCheck size={20} /><div><strong>Online booking is not active yet</strong><p>Listings and prices are loaded from the database. Date availability, reservation submission and payment confirmation will be enabled in the booking phase.</p></div></div>
      </main>
      <Footer />
    </>
  )
}

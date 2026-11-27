import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Check, Compass, Sparkles, Waves } from 'lucide-react'
import { useCatalog } from '../../features/catalog/CatalogContext.jsx'
import Footer from '../../components/layout/Footer.jsx'

export default function HomePage() {
  const { catalog } = useCatalog()
  const homeCards = [
    { id: 'resorts', path: '/resorts', className: 'attraction-resorts', number: '01', Icon: Waves },
    { id: 'activities', path: '/activities', className: 'attraction-activities', number: '02', Icon: Compass },
  ].filter((card) => catalog.homeCategories[card.id]?.enabled !== false)

  return (
    <>
      <section className="hero">
        <div className="hero-image" role="img" aria-label="Tropical resort pool surrounded by palms" />
        <div className="hero-shade" />
        <div className="hero-content shell">
          <div className="eyebrow hero-eyebrow"><Sparkles size={14} /> YOUR NEXT HAPPY PLACE</div>
          <h1>Make your next<br /><em>escape</em> count.</h1>
          <p>From splash-filled resort days to refreshing outdoor adventures, find a little more joy in getting away.</p>
          <div className="hero-actions">
            <Link className="button button-lime" to="/resorts">Explore resorts <ArrowRight size={17} /></Link>
            <Link className="button button-glass" to="/activities">Discover activities <ArrowUpRight size={17} /></Link>
          </div>
          <div className="hero-note"><span className="note-icon"><Check size={14} /></span> Find a getaway that fits your kind of fun</div>
        </div>
        <div className="hero-index"><span>01</span><i /> ESCAPE THE EVERYDAY</div>
      </section>

      <main>
        <section className="attractions-section shell" id="holiday-attractions">
          <div className="section-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> THE GOOD STUFF STARTS HERE</div>
              <h2>Holiday <em>attractions</em></h2>
            </div>
            <p>Two ways to get out, switch off and make a day worth remembering.</p>
          </div>

          <div className="attraction-grid">
            {homeCards.map(({ id, path, className, number, Icon }) => {
              const card = catalog.homeCategories[id]
              return (
                <Link className={`attraction-card ${className}`} to={path} aria-label={`Explore ${card.title}`} key={id}>
                  <img src={card.image} alt={`${card.title} getaway`} />
                  <div className="card-shade" />
                  <span className="card-number">{card.eyebrow || `${number} / DISCOVER`}</span>
                  <div className="attraction-copy">
                    <span className="round-icon"><Icon size={19} /></span>
                    <div><h3>{card.title}</h3><p>{card.description}</p></div>
                    <span className="card-arrow"><ArrowUpRight size={22} /></span>
                  </div>
                  <span className="card-link-label">EXPLORE {card.title.toUpperCase()} <ArrowRight size={13} /></span>
                </Link>
              )
            })}
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}

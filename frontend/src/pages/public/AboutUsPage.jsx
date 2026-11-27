import { Link } from 'react-router-dom'
import { ArrowRight, Sparkles } from 'lucide-react'
import Footer from '../../components/layout/Footer.jsx'

export default function AboutUsPage() {
  const values = [
    { number: '01', title: 'Easy discovery', copy: 'Browse getaway ideas in one welcoming place, without making the journey feel complicated.' },
    { number: '02', title: 'Time well spent', copy: 'We believe a good escape is about shared moments, refreshing experiences and memories that last.' },
    { number: '03', title: 'A personal touch', copy: 'Our goal is to make it easier for guests to find experiences that match their plans and preferences.' },
  ]

  return (
    <main className="about-page">
      <section className="inner-page-hero about-page-hero">
        <div className="shell inner-page-hero-content">
          <div className="eyebrow hero-eyebrow"><Sparkles size={14} /> A LITTLE ABOUT US</div>
          <h1>Make room<br /><em>for joy.</em></h1>
          <p>We’re here to help you discover refreshing escapes, memorable experiences and more reasons to spend time together.</p>
        </div>
      </section>

      <section className="shell about-story section-space">
        <div className="about-story-label">
          <span className="eyebrow"><span className="eyebrow-line" /> OUR STORY</span>
          <h2>Every great memory<br />starts with <em>getting away.</em></h2>
        </div>
        <div className="about-story-copy">
          <p>MyBestResort is being built around one simple idea: planning a break should feel as enjoyable as taking one. Whether you’re looking for a relaxed resort day, an outdoor adventure or a new experience to share with family and friends, we want discovery to feel straightforward and welcoming.</p>
          <p>Our goal is to bring getaway options together in one easy-to-use place, with clear information and a smooth experience from browsing to planning. As the website grows, we’ll continue improving the details that help guests choose confidently.</p>
          <p className="about-signoff">MyBestResort <span>— Little escapes. Big memories.</span></p>
        </div>
      </section>

      <section className="about-values-section">
        <div className="shell">
          <div className="section-heading">
            <div><div className="eyebrow"><span className="eyebrow-line" /> WHAT MATTERS TO US</div><h2>A better way to <em>get away.</em></h2></div>
            <p>Thoughtful discovery, less hassle and more time for the moments that matter.</p>
          </div>
          <div className="about-values-grid">
            {values.map((value) => (
              <article className="about-value-card" key={value.number}>
                <span>{value.number}</span>
                <h3>{value.title}</h3>
                <p>{value.copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="shell about-cta">
        <div><span className="eyebrow"><span className="eyebrow-line" /> YOUR NEXT CHAPTER</span><h2>Ready for a little <em>escape?</em></h2></div>
        <Link className="button button-dark" to="/#holiday-attractions">Explore getaways <ArrowRight size={17} /></Link>
      </section>
      <Footer />
    </main>
  )
}

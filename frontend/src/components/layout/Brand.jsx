import { Link } from 'react-router-dom'

export default function Brand({ light = false }) {
  return (
    <Link to="/" className={`brand ${light ? 'brand-light' : ''}`} aria-label="MyBestResort home">
      <span className="brand-mark">m<span>b</span></span>
      <span className="brand-word">mybest<span>resort</span><small>MAKE ROOM FOR JOY</small></span>
    </Link>
  )
}

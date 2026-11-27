import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

export default function NotFound() {
  return <main className="shell not-found"><span className="eyebrow">404 / WRONG TURN</span><h1>Looks like this path got away.</h1><Link className="button button-dark" to="/">Back to home <ArrowRight size={16} /></Link></main>
}

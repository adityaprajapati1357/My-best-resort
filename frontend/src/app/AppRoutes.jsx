import { Route, Routes, useLocation } from 'react-router-dom'
import Header from '../components/layout/Header.jsx'
import HomePage from '../pages/public/HomePage.jsx'
import AboutUsPage from '../pages/public/AboutUsPage.jsx'
import ContactPage from '../pages/public/ContactPage.jsx'
import ListingPage from '../pages/public/ListingPage.jsx'
import DetailPage from '../pages/public/DetailPage.jsx'
import AdminGate from '../features/auth/AdminGate.jsx'
import NotFound from '../pages/NotFound.jsx'
import AIChatWidget from '../components/ai/AIChatWidget.jsx'

export default function AppRoutes() {
  const location = useLocation()
  const isAdminRoute = location.pathname.startsWith('/admin')

  return (
    <div className={isAdminRoute ? 'app-shell app-shell-admin' : 'app-shell'}>
      {!isAdminRoute && <Header />}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/about-us" element={<AboutUsPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/resorts" element={<ListingPage type="resorts" />} />
        <Route path="/activities" element={<ListingPage type="activities" />} />
        <Route path="/resorts/:slug" element={<DetailPage type="resorts" />} />
        <Route path="/activities/:slug" element={<DetailPage type="activities" />} />
        <Route path="/admin" element={<AdminGate />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      {!isAdminRoute && <AIChatWidget />}
    </div>
  )
}

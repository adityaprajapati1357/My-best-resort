import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './features/auth/AuthContext.jsx';
import { CatalogProvider } from './features/catalog/CatalogContext.jsx';
import AppRoutes from './app/AppRoutes.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CatalogProvider>
          <AppRoutes />
        </CatalogProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import LandingPage from './pages/LandingPage';

const SimulationPage = lazy(() => import('./pages/SimulationPage'));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-cream font-pixel text-sm uppercase tracking-wider text-ink">
            Memuat Kota Kampus...
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/play" element={<SimulationPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

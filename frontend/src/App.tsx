import { BrowserRouter, Routes, Route } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
// import SimulationPage from './pages/SimulationPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/play"
          element={
            <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
              Halaman Simulasi Phaser (/play) — segera hadir
            </div>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

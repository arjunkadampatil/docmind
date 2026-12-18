import { useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router';
import Layout from './components/Layout';
import About from './pages/About';
import Chat from './pages/Chat';

const TITLES: Record<string, string> = { '/': 'Chat', '/about': 'How it works' };

function NotFound() {
  return (
    <div className="card mx-auto max-w-lg text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link to="/" className="btn btn-primary mt-4">
        Back to chat
      </Link>
    </div>
  );
}

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = `${TITLES[pathname] ?? 'Not found'} · DocMind`;
  }, [pathname]);
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Chat />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}

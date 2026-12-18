import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';

const NAV = [
  { to: '/', label: 'Chat' },
  { to: '/about', label: 'How it works' },
];

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  return (
    <button
      type="button"
      onClick={() => {
        localStorage.setItem('theme', dark ? 'light' : 'dark');
        setDark(!dark);
      }}
      className="btn btn-ghost h-10 w-10 px-0"
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        )}
      </svg>
    </button>
  );
}

export function PrivacyNote({ className = '' }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-300 ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
      <span>Documents stay on your device. Only the few passages needed to answer a question are sent to the AI.</span>
    </p>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-3 sm:gap-4 sm:px-4">
          <NavLink to="/" className="flex shrink-0 items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-white">
            <img src="/favicon.svg" alt="" width="28" height="28" />
            DocMind
          </NavLink>
          <nav aria-label="Main" className="flex gap-0.5 sm:gap-1">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium sm:px-3 ${
                    isActive ? 'bg-primary-soft text-primary dark:bg-indigo-500/15 dark:text-indigo-300' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {children}
      </main>
      <footer className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-sm sm:flex-row sm:items-center sm:justify-between">
          <PrivacyNote />
          <p className="muted">
            Built by Arjun Kadam ·{' '}
            <a className="font-medium text-primary underline-offset-2 hover:underline dark:text-indigo-300" href="https://github.com/arjunkadampatil/docmind">
              Source on GitHub
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}

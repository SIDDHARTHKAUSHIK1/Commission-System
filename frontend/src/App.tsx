import React, { useEffect, useState } from 'react';
import { apiFetch, clearToken, getToken } from './api/client';
import { AuthPage } from './pages/AuthPage';
import { UserDashboard } from './pages/UserDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { LogOut, Sparkles } from 'lucide-react';

export function App() {
  const [user, setUser] = useState<any>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setChecking(false);
      return;
    }
    apiFetch('/auth/me')
      .then((u) => setUser(u))
      .catch(() => {
        clearToken();
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, []);

  const handleLogout = () => {
    clearToken();
    setUser(null);
  };

  const refreshUser = async () => {
    try {
      const u = await apiFetch('/auth/me');
      setUser(u);
    } catch {
      // ignore
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">
        Loading DYNEX Commission Portal...
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <div className="bg-amber-500 px-4 py-1.5 text-center text-xs font-semibold text-slate-950">
          DEVELOPMENT & DEMO MODE — For Demonstration Purposes Only (Simulated Balances & Deposits)
        </div>
        <AuthPage onSuccess={(u) => setUser(u)} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-amber-500 px-4 py-1.5 text-center text-xs font-semibold text-slate-950">
        DEVELOPMENT & DEMO MODE — For Demonstration Purposes Only (Simulated Balances & Deposits)
      </div>
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">
                DYNEX Commission System
              </h1>
              <p className="text-[11px] text-slate-500">
                {user.role === 'ADMIN'
                  ? 'Administrator Control Center'
                  : 'Member Earnings & Team Portal'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-800">{user.name}</p>
              <p className="text-[11px] text-slate-500">
                {user.role} · {user.referralCode}
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {user.role === 'ADMIN' ? (
          <AdminDashboard />
        ) : (
          <UserDashboard user={user} onRefreshUser={refreshUser} />
        )}
      </main>
    </div>
  );
}

export default App;

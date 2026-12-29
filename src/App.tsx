import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Profile, TestRecord } from './types/cbt';
import { api, getAuthToken, PORTAL_MODE, setAuthToken } from './lib/api';
import { AuthPortal } from './components/AuthPortal';
import { StudentDashboard } from './components/StudentDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { CBTExamInterface } from './components/CBTExamInterface';

const CreditFooter: React.FC = () => (
  <footer className="py-3 text-center text-xs text-slate-400 bg-slate-50 border-t border-slate-200/70">
    Designed by <span className="font-semibold text-slate-600">Varni Savani</span>
  </footer>
);

export const App: React.FC = () => {
  const [initializing, setInitializing] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [storagePersistent, setStoragePersistent] = useState(true);
  const [activeTest, setActiveTest] = useState<TestRecord | null>(null);

  useEffect(() => {
    const restoreSession = async () => {
      if (!getAuthToken()) {
        setInitializing(false);
        return;
      }
      try {
        const res = await api.getMe();
        const roleMatches =
          (PORTAL_MODE === 'admin' && res.user.role === 'admin') ||
          (PORTAL_MODE === 'student' && res.user.role === 'student');
        if (roleMatches) {
          setProfile(res.user);
          setStoragePersistent(res.storage_persistent);
        } else {
          setAuthToken(null);
        }
      } catch {
        setAuthToken(null);
      } finally {
        setInitializing(false);
      }
    };
    void restoreSession();
  }, []);

  const handleLogout = () => {
    setAuthToken(null);
    setProfile(null);
    setActiveTest(null);
  };

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 gap-2">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
        <span className="text-sm font-medium">Loading ApexCBT...</span>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex flex-col">
        <div className="flex-1">
          <AuthPortal
            onAuthenticated={(user, persistent) => {
              setProfile(user);
              setStoragePersistent(persistent);
            }}
          />
        </div>
        <CreditFooter />
      </div>
    );
  }

  if (PORTAL_MODE === 'admin') {
    return (
      <div className="min-h-screen flex flex-col">
        <div className="flex-1">
          <AdminDashboard
            profile={profile}
            storagePersistent={storagePersistent}
            onLogout={handleLogout}
          />
        </div>
        <CreditFooter />
      </div>
    );
  }

  if (activeTest) {
    return (
      <CBTExamInterface
        test={activeTest}
        profile={profile}
        onSubmitted={() => setActiveTest(null)}
        onCancel={() => setActiveTest(null)}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1">
        <StudentDashboard
          profile={profile}
          onStartTest={(t) => setActiveTest(t)}
          onLogout={handleLogout}
        />
      </div>
      <CreditFooter />
    </div>
  );
};

export default App;
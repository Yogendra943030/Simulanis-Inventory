import React, { useState, useEffect, useContext, createContext, useRef, useMemo } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { APP_NAME, OVERRIDE_REASON_OPTIONS } from './constants';
import { User, UserRole, Request, RequestStatus, Notification, Asset, Deployment } from './types';
import * as api from './services/mockBackend';
import { Button, Card, Input, StatusBadge, Modal, Skeleton, Select, QuantityStepper, MultiSelect, ThemeProvider, ThemeToggle, ToastProvider, useToast, CreatableSelect } from './components/UI';
import AdminDeployments from './components/AdminDeployments';
import YogiAIChatBot from './components/YogiAIChatBot';
import jsQR from 'jsqr';
import { QRCodeCanvas } from 'qrcode.react';
import jsPDF from 'jspdf';
import QRCode from 'qrcode';

// --- AUTH CONTEXT ---
interface AuthContextType {
  user: User | null;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => void;
  updateUserSession: (updatedUser: User) => void;
  isLoading: boolean;
}

export const AuthContext = createContext<AuthContextType>(null!);

const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const session = api.getSession();
    if (session) setUser(session);
    setIsLoading(false);
  }, []);

  const login = async (email: string, password?: string) => {
    const loggedUser = await api.login(email, password);
    setUser(loggedUser);
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  const updateUserSession = (updatedUser: User) => {
      setUser(updatedUser);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUserSession, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

// --- ADMIN CHATBOT GATE (show Yogi AI Bot only for Admin) ---
const AdminChatBotGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user } = useContext(AuthContext);
    return (
        <>
            {children}
            {user?.role === UserRole.ADMIN && <YogiAIChatBot />}
        </>
    );
};

// --- GLOBAL LOADING BAR ---
const GlobalLoadingBar: React.FC = () => {
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return api.subscribeToLoading((isLoading) => setLoading(isLoading));
  }, []);

  if (!loading) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-[9999] h-1 bg-indigo-100/20 pointer-events-none">
        <div className="h-full bg-indigo-600 shadow-[0_0_10px_rgba(79,70,229,0.7)]" 
             style={{ width: '100%', animation: 'global-indeterminate 1.5s infinite ease-in-out' }} 
        />
        <style>{`
            @keyframes global-indeterminate {
                0% { transform: translateX(-100%); }
                100% { transform: translateX(100%); }
            }
        `}</style>
    </div>
  );
};

// --- NAVBAR ---
const Navbar: React.FC = () => {
  const { user, logout } = useContext(AuthContext);
  const { addToast } = useToast();
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [pendingCount, setPendingCount] = useState(0); 
  const [returnsCount, setReturnsCount] = useState(0);
  const [overrideCount, setOverrideCount] = useState(0);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [overrideRequests, setOverrideRequests] = useState<Request[]>([]);
  const [overrideLoading, setOverrideLoading] = useState(false);
  const [overrideRejecting, setOverrideRejecting] = useState<string | null>(null);
  const [overrideRejectReason, setOverrideRejectReason] = useState('');
  const [overrideRejectReqId, setOverrideRejectReqId] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false); 

  const notifRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (user) {
      const fetchData = async () => {
          const userNotifs = await api.getNotifications(user.id);
          setNotifs(userNotifs);
          if (user.role === UserRole.ADMIN) {
              const [reqs, overrides] = await Promise.all([api.getRequests(), api.getOverrideRequests()]);
              setPendingCount(reqs.filter(r => r.status === RequestStatus.PENDING).length);
              setReturnsCount(reqs.filter(r => r.status === RequestStatus.RETURNED).length);
              setOverrideCount(overrides.length);
          }
      };
      fetchData();
      const interval = setInterval(fetchData, 10000);
      return () => clearInterval(interval);
    }
  }, [user]);

  useEffect(() => {
      function handleClickOutside(event: MouseEvent) {
          if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
              setShowNotifs(false);
          }
      }
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
      setIsMobileMenuOpen(false);
  }, [location]);

  const handleMarkRead = async (id: string) => {
      await api.markNotificationRead(id);
      setNotifs(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const unreadCount = notifs.filter(n => !n.read).length;

  const isActive = (path: string) => location.pathname === path 
    ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 font-semibold" 
    : "text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium";

  const navLinkClass = (path: string) => `px-4 py-2 rounded-lg text-sm transition-all w-full text-left md:w-auto ${isActive(path)}`;

  return (
    <>
    <nav className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 shadow-sm transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-4 md:gap-8">
            <div className="flex md:hidden">
                <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="text-slate-500 hover:text-indigo-600 dark:text-slate-400 focus:outline-none">
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={isMobileMenuOpen ? "M6 18L18 6M6 6l12 12" : "M4 6h16M4 12h16M4 18h16"} />
                    </svg>
                </button>
            </div>
            <div className="flex-shrink-0 cursor-pointer flex items-center gap-2" onClick={() => navigate('/')}>
              <div className="h-8 w-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-lg">
                <span className="text-white font-bold text-lg">E</span>
              </div>
              <span className="text-slate-900 dark:text-white font-bold text-xl tracking-tight hidden sm:block">{APP_NAME}</span>
            </div>
            <div className="hidden md:flex items-baseline space-x-1">
              {user?.role === UserRole.ADMIN && (
                <>
                  <button onClick={() => navigate('/admin')} className={navLinkClass('/admin')}>Dashboard</button>
                  <button onClick={() => navigate('/admin/approvals')} className={`${navLinkClass('/admin/approvals')} relative flex items-center`}>
                      Approvals
                      {pendingCount > 0 && (
                          <span className="ml-2 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] text-white font-bold shadow-sm animate-pulse">
                              {pendingCount > 9 ? '9+' : pendingCount}
                          </span>
                      )}
                  </button>
                  <button onClick={() => navigate('/admin/returns')} className={`${navLinkClass('/admin/returns')} relative flex items-center`}>
                      Returns
                      {returnsCount > 0 && (
                          <span className="ml-2 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] text-white font-bold shadow-sm">
                              {returnsCount > 9 ? '9+' : returnsCount}
                          </span>
                      )}
                  </button>
                  <button onClick={() => navigate('/admin/inventory')} className={navLinkClass('/admin/inventory')}>Inventory</button>
                  <button onClick={() => navigate('/admin/deployments')} className={navLinkClass('/admin/deployments')}>Deployed HW</button>
                  <button onClick={() => navigate('/admin/users')} className={navLinkClass('/admin/users')}>Users</button>
                  <button onClick={async () => { setOverrideModalOpen(true); setOverrideLoading(true); const list = await api.getOverrideRequests(); setOverrideRequests(list); setOverrideLoading(false); }} className={`relative flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-all ${location.pathname === '/admin/approvals' ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30' : 'text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`} title="Override requests">
                      Override
                      {overrideCount > 0 && (
                          <span className="ml-2 flex h-5 w-5 items-center justify-center rounded-full bg-violet-500 text-[10px] text-white font-bold shadow-sm animate-pulse">
                              {overrideCount > 9 ? '9+' : overrideCount}
                          </span>
                      )}
                  </button>
                </>
              )}
              {user?.role === UserRole.USER && (
                 <button onClick={() => navigate('/user')} className={navLinkClass('/user')}>My Dashboard</button>
              )}
              {user?.role === UserRole.GUARD && (
                 <button onClick={() => navigate('/guard')} className={navLinkClass('/guard')}>Gate Verification</button>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 md:gap-5">
             <ThemeToggle />
             <div className="relative" ref={notifRef}>
                 <div onClick={() => setShowNotifs(!showNotifs)} className="relative group cursor-pointer p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <svg className={`h-6 w-6 ${unreadCount > 0 ? 'text-slate-700 dark:text-slate-300' : 'text-slate-400 dark:text-slate-600'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                    </svg>
                    {unreadCount > 0 && <span className="absolute top-1 right-2 block h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 bg-rose-500" />}
                 </div>
                 {showNotifs && (
                     <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 overflow-hidden z-50">
                         <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
                             <h3 className="text-sm font-bold text-slate-800 dark:text-white">Notifications</h3>
                             {unreadCount > 0 && <span className="text-xs bg-rose-100 text-rose-600 px-2 py-0.5 rounded-full font-bold">{unreadCount} new</span>}
                         </div>
                         <div className="max-h-80 overflow-y-auto">
                             {notifs.length === 0 ? (
                                 <div className="p-6 text-center text-slate-500 text-sm">No notifications</div>
                             ) : (
                                 notifs.map(n => (
                                     <div key={n.id} className={`p-4 border-b border-slate-100 dark:border-slate-700 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors cursor-pointer ${!n.read ? 'bg-indigo-50/40 dark:bg-indigo-900/10' : ''}`} onClick={() => handleMarkRead(n.id)}>
                                         <p className={`text-sm mb-1 ${!n.read ? 'font-semibold text-slate-800 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}>{n.message}</p>
                                         <p className="text-xs text-slate-400">{new Date(n.createdAt).toLocaleDateString()} {new Date(n.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                                     </div>
                                 ))
                             )}
                         </div>
                     </div>
                 )}
             </div>
            <div className="flex items-center pl-4 border-l border-slate-200 dark:border-slate-700">
              <div className="hidden md:flex flex-col items-end mr-3">
                 <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 leading-none">{user?.name}</span>
                 <button onClick={() => navigate('/profile')} className="text-xs text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 mt-1 font-medium hover:underline">My Profile</button>
              </div>
              <button onClick={logout} className="p-2 rounded-full text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-all focus:outline-none" title="Sign out">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
      {isMobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 pt-2 pb-4 space-y-1 shadow-lg">
             <div className="py-3 border-b border-slate-100 dark:border-slate-800 mb-2 flex items-center justify-between">
                 <span className="text-sm font-semibold text-slate-900 dark:text-white">{user?.name}</span>
                 <button onClick={() => navigate('/profile')} className="text-xs text-indigo-500 font-bold">Profile</button>
             </div>
             {user?.role === UserRole.ADMIN && (
                <>
                  <button onClick={() => navigate('/admin')} className={navLinkClass('/admin')}>Dashboard</button>
                  <button onClick={() => navigate('/admin/approvals')} className={`${navLinkClass('/admin/approvals')} flex justify-between items-center`}>
                      Approvals
                      {pendingCount > 0 && <span className="bg-rose-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">{pendingCount}</span>}
                  </button>
                  <button onClick={() => navigate('/admin/returns')} className={`${navLinkClass('/admin/returns')} flex justify-between items-center`}>
                      Returns
                      {returnsCount > 0 && <span className="bg-emerald-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">{returnsCount}</span>}
                  </button>
                  <button onClick={() => navigate('/admin/inventory')} className={navLinkClass('/admin/inventory')}>Inventory</button>
                  <button onClick={() => navigate('/admin/deployments')} className={navLinkClass('/admin/deployments')}>Deployed HW</button>
                  <button onClick={() => navigate('/admin/users')} className={navLinkClass('/admin/users')}>Users</button>
                  <button onClick={async () => { setOverrideModalOpen(true); setOverrideLoading(true); const list = await api.getOverrideRequests(); setOverrideRequests(list); setOverrideLoading(false); }} className={`${navLinkClass('/admin/approvals')} flex justify-between items-center`}>
                      Override
                      {overrideCount > 0 && <span className="bg-violet-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">{overrideCount}</span>}
                  </button>
                </>
              )}
              {user?.role === UserRole.USER && (
                 <button onClick={() => navigate('/user')} className={navLinkClass('/user')}>My Dashboard</button>
              )}
              {user?.role === UserRole.GUARD && (
                 <button onClick={() => navigate('/guard')} className={navLinkClass('/guard')}>Gate Verification</button>
              )}
        </div>
      )}
    </nav>

    {/* Admin Override Requests Modal */}
    {user?.role === UserRole.ADMIN && (
      <Modal isOpen={overrideModalOpen} onClose={() => { setOverrideModalOpen(false); setOverrideRejectReqId(null); setOverrideRejectReason(''); }} title="Override requests" size="lg">
        <div className="space-y-4">
          {overrideLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <div className="h-10 w-10 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
              <span>Loading override requests…</span>
            </div>
          ) : overrideRequests.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border-2 border-dashed border-slate-200 dark:border-slate-700">
              <span className="text-4xl">📩</span>
              <span className="font-medium">No override requests</span>
              <span className="text-sm">When users request an override, they will appear here.</span>
            </div>
          ) : (
            <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1 scrollbar-thin">
              {overrideRequests.map(req => (
                <div key={req.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-white font-bold text-lg shrink-0 shadow-lg">{req.user.name.charAt(0)}</div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">{req.user.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{req.user.department || '—'} · {req.user.email}</p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 shrink-0">
                        <span className="h-1.5 w-1.5 rounded-full bg-violet-500 animate-pulse" /> Override requested
                      </span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/80 p-4">
                        <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">Request</p>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{req.items.map(i => i.name).join(', ')}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Purpose: {req.purpose}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/80 p-4">
                        <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">Reason</p>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{req.overrideReasonCategory === 'GUARD_OPERATIONAL' ? 'Guard or site issue' : 'Urgent / process exception'}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{req.overrideReasonDetail || '—'}</p>
                      </div>
                    </div>
                    {(req.overrideProofUrl || req.evidenceUrl) && (
                      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-600">
                        <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-4 pt-3 pb-1">Captured image</p>
                        <img src={req.overrideProofUrl || req.evidenceUrl} alt="Proof" className="w-full max-h-48 object-cover object-center" />
                      </div>
                    )}
                    {overrideRejectReqId === req.id ? (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-900/20 p-4 space-y-3">
                        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Rejection reason (optional)</label>
                        <textarea placeholder="e.g. Please get guard verification when available" value={overrideRejectReason} onChange={e => setOverrideRejectReason(e.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 p-3 text-sm bg-white dark:bg-slate-900 focus:ring-2 focus:ring-rose-500 focus:border-rose-500" rows={2} />
                        <div className="flex gap-2">
                          <Button size="sm" variant="ghost" className="flex-1" onClick={() => { setOverrideRejectReqId(null); setOverrideRejectReason(''); }}>Cancel</Button>
                          <Button size="sm" variant="danger" className="flex-1" onClick={async () => { try { await api.rejectOverride(req.id, user!.id, overrideRejectReason || undefined); addToast('Override rejected', 'success'); setOverrideRejectReqId(null); setOverrideRejectReason(''); const list = await api.getOverrideRequests(); setOverrideRequests(list); setOverrideCount(list.length); } catch (e: any) { addToast(e?.message || 'Failed', 'error'); } }}>Confirm reject</Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-3 pt-1">
                        <Button size="sm" variant="success" className="flex-1 shadow-md" onClick={async () => { try { await api.approveOverride(req.id, user!.id); addToast('Override approved', 'success'); const list = await api.getOverrideRequests(); setOverrideRequests(list); setOverrideCount(list.length); } catch (e: any) { addToast(e?.message || 'Failed', 'error'); } }}>Approve override</Button>
                        <Button size="sm" variant="ghost" className="flex-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 border border-rose-200 dark:border-rose-800" onClick={() => setOverrideRejectReqId(req.id)}>Reject</Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    )}
  </>
  );
};

// --- LOGIN ---
const Login: React.FC = () => {
  const { login, user } = useContext(AuthContext);
  const [email, setEmail] = useState('admin@e9ogral.com');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
        if (user.role === UserRole.ADMIN) navigate('/admin');
        else if (user.role === UserRole.GUARD) navigate('/guard');
        else navigate('/user');
    }
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(email, password);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
      setLoading(true);
      setError('');
      try {
          await login('john@e9ogral.com', 'google-auth-token'); 
      } catch (err: any) {
          setError(err.message);
      } finally {
          setLoading(false);
      }
  };

  return (
    <div className="min-h-screen flex items-center justify-center relative bg-slate-900 overflow-hidden">
      <div className="absolute inset-0 z-0 bg-cover bg-center opacity-60 dark:opacity-40 transition-opacity" style={{ backgroundImage: 'url("https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&q=80")' }}>
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"></div>
      </div>
      <div className="absolute top-6 right-6 z-20"><ThemeToggle /></div>
      <div className="relative z-10 w-full max-w-md p-8">
        <div className="bg-white/10 backdrop-blur-md rounded-3xl shadow-2xl border border-white/20 p-8">
            <div className="text-center mb-10">
                <div className="inline-flex h-16 w-16 bg-indigo-600 rounded-2xl items-center justify-center mb-4 shadow-lg shadow-indigo-900/50">
                    <span className="text-white font-bold text-3xl">E</span>
                </div>
                <h1 className="text-4xl font-extrabold text-white tracking-tight mb-2">Simulanis</h1>
                <p className="text-indigo-200 text-sm font-medium tracking-wide">ENTERPRISE ASSET MANAGEMENT</p>
            </div>
            <form className="space-y-5" onSubmit={handleSubmit}>
                <div className="space-y-4">
                   <div>
                       <label className="text-indigo-100 text-xs font-bold uppercase ml-1 block mb-1">Email Address</label>
                       <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="block w-full rounded-xl border-white/10 bg-black/20 text-white placeholder-indigo-200/50 focus:border-indigo-400 focus:ring-indigo-400 py-3.5 px-4 transition-all" placeholder="name@company.com" />
                   </div>
                   <div>
                       <label className="text-indigo-100 text-xs font-bold uppercase ml-1 block mb-1">Password</label>
                       <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="block w-full rounded-xl border-white/10 bg-black/20 text-white placeholder-indigo-200/50 focus:border-indigo-400 focus:ring-indigo-400 py-3.5 px-4 transition-all" placeholder="••••••••" />
                   </div>
                </div>
                {error && <div className="bg-rose-500/20 border border-rose-500/50 rounded-lg p-3 text-rose-200 text-sm text-center">{error}</div>}
                <button type="submit" disabled={loading} className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold shadow-lg shadow-indigo-900/40 transition-all transform active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed">
                    {loading ? 'Authenticating...' : 'Sign In'}
                </button>
            </form>
            <div className="my-6 flex items-center">
                <div className="flex-1 border-t border-white/20"></div>
                <span className="px-3 text-indigo-200 text-xs font-medium">OR CONTINUE WITH</span>
                <div className="flex-1 border-t border-white/20"></div>
            </div>
            <button type="button" onClick={handleGoogleLogin} className="w-full py-3 px-4 bg-white hover:bg-slate-100 text-slate-800 rounded-xl font-bold shadow-lg transition-all flex items-center justify-center gap-3 active:scale-95">
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
                Google Account
            </button>
            <div className="mt-8 pt-6 border-t border-white/10 grid grid-cols-3 gap-2">
                <button type="button" onClick={() => { setEmail('admin@e9ogral.com'); setPassword('demo123'); }} className="px-2 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-indigo-100 transition-colors">Admin Demo</button>
                <button type="button" onClick={() => { setEmail('john@e9ogral.com'); setPassword('demo123'); }} className="px-2 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-indigo-100 transition-colors">User Demo</button>
                <button type="button" onClick={() => { setEmail('guard@e9ogral.com'); setPassword('demo123'); }} className="px-2 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-indigo-100 transition-colors">Guard Demo</button>
            </div>
        </div>
        <p className="text-center text-slate-400 text-xs mt-8">© 2024 Simulanis. Secure Access.</p>
      </div>
    </div>
  );
};

// --- USER PROFILE ---
const AVATAR_SIZE = 160;
const resizeImageToDataUrl = (file: File, maxSize: number): Promise<string> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            const canvas = document.createElement('canvas');
            let { width, height } = img;
            if (width > maxSize || height > maxSize) {
                if (width > height) { height = (height / width) * maxSize; width = maxSize; }
                else { width = (width / height) * maxSize; height = maxSize; }
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) { reject(new Error('Canvas not supported')); return; }
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to load image')); };
        img.src = url;
    });
};

const UserProfile: React.FC = () => {
    const { user, updateUserSession } = useContext(AuthContext);
    const [name, setName] = useState(user?.name || '');
    const [phone, setPhone] = useState(user?.phoneNumber || '');
    const [email, setEmail] = useState(user?.email || '');
    const [dept, setDept] = useState(user?.department || '');
    const [avatarUrl, setAvatarUrl] = useState<string | undefined>(user?.avatarUrl);
    const [loading, setLoading] = useState(false);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPasswords, setShowPasswords] = useState(false);
    const [passwordLoading, setPasswordLoading] = useState(false);
    const avatarInputRef = useRef<HTMLInputElement>(null);
    const { addToast } = useToast();

    useEffect(() => {
        if (user) {
            setName(user.name);
            setPhone(user.phoneNumber || '');
            setEmail(user.email);
            setDept(user.department || '');
            setAvatarUrl(user.avatarUrl);
        }
    }, [user]);

    const handleUpdate = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const updated = await api.updateUser(user!.id, { name, phoneNumber: phone, email, department: dept, avatarUrl: avatarUrl || undefined });
            updateUserSession(updated);
            addToast('Profile updated successfully', 'success');
        } catch (err: any) {
            addToast(err?.message || 'Failed to update profile', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !file.type.startsWith('image/')) {
            addToast('Please select an image file', 'error');
            return;
        }
        setAvatarUploading(true);
        try {
            const dataUrl = await resizeImageToDataUrl(file, 400);
            const updated = await api.updateUser(user!.id, { avatarUrl: dataUrl });
            updateUserSession(updated);
            setAvatarUrl(updated.avatarUrl);
            addToast('Photo updated', 'success');
        } catch (err: any) {
            addToast(err?.message || 'Failed to update photo', 'error');
        } finally {
            setAvatarUploading(false);
            if (avatarInputRef.current) avatarInputRef.current.value = '';
        }
    };

    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!currentPassword.trim()) {
            addToast('Enter your current password', 'error');
            return;
        }
        if (newPassword.length < 6) {
            addToast('New password must be at least 6 characters', 'error');
            return;
        }
        if (newPassword !== confirmPassword) {
            addToast('New passwords do not match', 'error');
            return;
        }
        setPasswordLoading(true);
        try {
            await api.updatePassword(user!.id, currentPassword, newPassword);
            addToast('Password updated successfully', 'success');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err: any) {
            addToast(err?.message || 'Failed to update password', 'error');
        } finally {
            setPasswordLoading(false);
        }
    };

    const initials = user ? (user.name || 'U').split(/\s+/).map(n => n[0]).slice(0, 2).join('').toUpperCase() : 'U';
    const roleLabel = user?.role === UserRole.ADMIN ? 'Admin' : user?.role === UserRole.GUARD ? 'Guard' : 'User';

    if (!user) return null;

    return (
        <div className="max-w-3xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
            <div className="mb-8">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Profile</h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Manage your account and how others see you.</p>
            </div>

            <div className="space-y-6">
                {/* Profile header — photo & identity */}
                <Card className="p-6 sm:p-8 overflow-hidden">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                        <div className="flex-shrink-0">
                            <input
                                ref={avatarInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleAvatarChange}
                                className="hidden"
                            />
                            <button
                                type="button"
                                onClick={() => avatarInputRef.current?.click()}
                                disabled={avatarUploading}
                                className="relative group block rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-slate-800"
                            >
                                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl flex items-center justify-center text-2xl sm:text-3xl font-bold text-slate-500 dark:text-slate-400 bg-slate-200 dark:bg-slate-600 overflow-hidden" style={{ minWidth: 96, minHeight: 96 }}>
                                    {avatarUrl ? (
                                        <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <span>{initials}</span>
                                    )}
                                </div>
                                <div className="absolute inset-0 rounded-2xl bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    {avatarUploading ? (
                                        <span className="text-white text-xs font-medium">Updating…</span>
                                    ) : (
                                        <span className="text-white text-xs font-medium text-center px-2">Change photo</span>
                                    )}
                                </div>
                            </button>
                        </div>
                        <div className="flex-1 min-w-0">
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white truncate">{user.name}</h2>
                            <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{user.email}</p>
                            <div className="flex flex-wrap items-center gap-2 mt-3">
                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                                    {roleLabel}
                                </span>
                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                    {user.isActive ? 'Active' : 'Inactive'}
                                </span>
                            </div>
                            <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">ID: {user.id}</p>
                        </div>
                    </div>
                </Card>

                {/* Personal & contact details */}
                <Card className="p-6 sm:p-8">
                    <div className="flex items-center gap-2 mb-6">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400">
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">Personal & contact</h3>
                    </div>
                    <form onSubmit={handleUpdate} className="space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                            <Input label="Full name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" required />
                            <Input label="Email address" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                            <Input label="Phone number" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+1 234 567 8900" />
                            <Input label="Department" value={dept} onChange={e => setDept(e.target.value)} placeholder="e.g. Engineering" />
                        </div>
                        <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex justify-end">
                            <Button type="submit" isLoading={loading}>Save changes</Button>
                        </div>
                    </form>
                </Card>

                {/* Change password */}
                <Card className="p-6 sm:p-8">
                    <div className="flex items-center gap-2 mb-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400">
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">Change password</h3>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">Update your login password. Use at least 6 characters.</p>
                    <form onSubmit={handleUpdatePassword} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Current password</label>
                            <div className="relative">
                                <input
                                    type={showPasswords ? 'text' : 'password'}
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    placeholder="Enter current password"
                                    className="block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 py-2.5 px-4 pr-10"
                                />
                                <button type="button" onClick={() => setShowPasswords(!showPasswords)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300" aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}>
                                    {showPasswords ? <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg> : <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">New password</label>
                            <input
                                type={showPasswords ? 'text' : 'password'}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="At least 6 characters"
                                className="block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 py-2.5 px-4"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Confirm new password</label>
                            <input
                                type={showPasswords ? 'text' : 'password'}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Repeat new password"
                                className="block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 py-2.5 px-4"
                            />
                        </div>
                        <div className="pt-2">
                            <Button type="submit" disabled={passwordLoading}>{passwordLoading ? 'Updating…' : 'Update password'}</Button>
                        </div>
                    </form>
                </Card>

                {/* Account summary (read-only) */}
                <Card className="p-6 sm:p-8 border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="flex items-center gap-2 mb-4">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-400">
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">Account</h3>
                    </div>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                        <div>
                            <dt className="text-slate-500 dark:text-slate-400 font-medium">Role</dt>
                            <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">{roleLabel}</dd>
                        </div>
                        <div>
                            <dt className="text-slate-500 dark:text-slate-400 font-medium">Status</dt>
                            <dd className="mt-0.5 font-medium text-slate-900 dark:text-white">{user.isActive ? 'Active' : 'Inactive'}</dd>
                        </div>
                        <div className="sm:col-span-2">
                            <dt className="text-slate-500 dark:text-slate-400 font-medium">User ID</dt>
                            <dd className="mt-0.5 font-mono text-slate-700 dark:text-slate-300 text-xs">{user.id}</dd>
                        </div>
                    </dl>
                </Card>
            </div>
        </div>
    );
};

// --- ADMIN DASHBOARD ---
const AdminDashboard: React.FC = () => {
    const [requests, setRequests] = useState<Request[]>([]);
    const [assets, setAssets] = useState<Asset[]>([]);
    const [deployments, setDeployments] = useState<Deployment[]>([]);
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [showSettings, setShowSettings] = useState(false);
    const [adminContact, setAdminContact] = useState('');
    const { addToast } = useToast();
    const navigate = useNavigate();
  
    useEffect(() => {
      const fetchData = async () => {
          setLoading(true);
          const [reqs, assts, deps, usrs, settings] = await Promise.all([
              api.getRequests(), 
              api.getAssets(), 
              api.getDeployments(),
              api.getUsers(),
              api.getSystemSettings()
          ]);
          setRequests(reqs);
          setAssets(assts);
          setDeployments(deps);
          setUsers(usrs);
          setAdminContact(settings.adminContactNumber);
          setLoading(false);
      };
      fetchData();
    }, []);

    const saveSettings = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await api.updateSystemSettings({ adminContactNumber: adminContact });
            addToast('System settings updated', 'success');
            setShowSettings(false);
        } catch (err: any) {
            addToast(err.message, 'error');
        }
    };

    const stats = useMemo(() => {
        const total = assets.length;
        const available = assets.filter(a => a.status === 'AVAILABLE').length;
        const inUse = assets.filter(a => a.status === 'IN_USE').length;
        const deployed = assets.filter(a => a.status === 'DEPLOYED').length;
        const pending = requests.filter(r => r.status === RequestStatus.PENDING).length;
        const overdue = requests.filter(r => 
            (r.status === RequestStatus.APPROVED || r.status === RequestStatus.CHECKED_OUT) && 
            new Date(r.returnDate) < new Date()
        ).length;
        const utilization = total > 0 ? Math.round(((total - available) / total) * 100) : 0;
        const requestStatusCounts = {
            [RequestStatus.PENDING]: requests.filter(r => r.status === RequestStatus.PENDING).length,
            [RequestStatus.APPROVED]: requests.filter(r => r.status === RequestStatus.APPROVED).length,
            [RequestStatus.CHECKED_OUT]: requests.filter(r => r.status === RequestStatus.CHECKED_OUT).length,
            [RequestStatus.RETURNED]: requests.filter(r => r.status === RequestStatus.RETURNED).length,
            [RequestStatus.REJECTED]: requests.filter(r => r.status === RequestStatus.REJECTED).length,
            [RequestStatus.CANCELLED]: requests.filter(r => r.status === RequestStatus.CANCELLED).length,
        };
        return { total, available, inUse, deployed, pending, overdue, utilization, requestStatusCounts };
    }, [assets, requests, deployments]);

    const userStats = useMemo(() => {
        const admin = users.filter(u => u.role === UserRole.ADMIN).length;
        const user = users.filter(u => u.role === UserRole.USER).length;
        const guard = users.filter(u => u.role === UserRole.GUARD).length;
        return { total: users.length, admin, user, guard };
    }, [users]);
  
    const recentRequests = [...requests].sort((a,b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime()).slice(0, 5);
  
    return (
      <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8 animate-fade-in">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Executive Dashboard</h1>
                <p className="text-slate-500 text-sm mt-1">Overview of enterprise assets and approval workflows.</p>
            </div>
            <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setShowSettings(true)} icon={<span>⚙️</span>}>Settings</Button>
                <Button size="sm" onClick={() => addToast("Report generated & downloaded", "success")} icon={<span>📥</span>}>Export Report</Button>
            </div>
        </div>
        
        {/* KPI Grid — compact, consistent alignment */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">
          {loading ? (Array(8).fill(0).map((_, i) => <Skeleton key={i} className="h-[140px] rounded-xl" />)) : (
              <>
                  <Card className="bg-gradient-to-br from-indigo-600 to-violet-600 text-white border-none shadow-md relative overflow-hidden group hover:shadow-lg transition-shadow flex flex-col min-h-[140px] p-4">
                      <div className="absolute right-0 top-0 p-2 opacity-10 pointer-events-none">
                          <svg className="w-16 h-16" fill="currentColor" viewBox="0 0 20 20"><path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z" /><path fillRule="evenodd" d="M4 5a2 2 0 012-2 3 3 0 003 3h2a3 3 0 003-3 2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 4a1 1 0 000 2h.01a1 1 0 100-2H7zm3 0a1 1 0 000 2h3a1 1 0 100-2h-3zm-3 4a1 1 0 100 2h.01a1 1 0 100-2H7zm3 0a1 1 0 100 2h3a1 1 0 100-2h-3z" clipRule="evenodd" /></svg>
                      </div>
                      <div className="relative z-10 flex flex-col flex-1">
                          <div className="text-indigo-100 text-xs font-bold uppercase tracking-wider mb-1">Pending Actions</div>
                          <div className="text-3xl font-extrabold tracking-tight">{stats.pending}</div>
                          <div className="mt-auto pt-2">
                              <span className="inline-flex items-center text-xs font-medium bg-white/10 px-2 py-1 rounded border border-white/10">
                                  {stats.pending > 0 ? 'Requires review' : 'All caught up'}
                              </span>
                          </div>
                      </div>
                  </Card>

                  <button type="button" onClick={() => navigate('/admin/inventory')} className="text-left w-full min-h-[140px] flex">
                      <Card className="hover:shadow-lg transition-all border-l-4 border-l-emerald-500 cursor-pointer flex flex-col flex-1 p-4 w-full">
                          <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Total Assets</div>
                          <div className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{stats.total}</div>
                          <div className="mt-auto pt-2 flex items-center justify-between text-xs">
                              <span className="text-slate-400">Items in inventory</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">View →</span>
                          </div>
                      </Card>
                  </button>

                  <Card className="hover:shadow-lg transition-all border-l-4 border-l-blue-500 flex flex-col min-h-[140px] p-4">
                      <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Asset Utilization</div>
                      <div className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{stats.utilization}%</div>
                      <div className="w-full bg-slate-100 dark:bg-slate-700 h-1.5 rounded-full mt-2 overflow-hidden">
                          <div className="bg-blue-500 h-full rounded-full transition-all duration-1000" style={{ width: `${stats.utilization}%` }}></div>
                      </div>
                      <div className="mt-1.5 text-xs text-slate-400 flex justify-between">
                          <span>{stats.inUse + stats.deployed} In Use</span>
                          <span>{stats.available} Available</span>
                      </div>
                  </Card>

                  <Card className={`hover:shadow-lg transition-all border-l-4 flex flex-col min-h-[140px] p-4 ${stats.overdue > 0 ? 'border-l-rose-500' : 'border-l-slate-300'}`}>
                      <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Overdue Returns</div>
                      <div className={`text-3xl font-extrabold tracking-tight ${stats.overdue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>{stats.overdue}</div>
                      <div className="mt-auto pt-2">
                          <p className="text-xs text-slate-500 dark:text-slate-400">{stats.overdue > 0 ? 'Past return date' : 'No overdue'}</p>
                          {stats.overdue > 0 && <Button size="sm" variant="danger" className="mt-2 w-full text-xs py-1.5" onClick={() => navigate('/admin/approvals')}>View Overdue</Button>}
                      </div>
                  </Card>

                  <Card className="hover:shadow-lg transition-all border-l-4 border-l-amber-500 flex flex-col min-h-[140px] p-4">
                      <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">Request Status Summary</div>
                      <div className="space-y-1 text-sm flex-1 min-h-0">
                          <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Pending</span><span className="font-bold tabular-nums">{stats.requestStatusCounts[RequestStatus.PENDING]}</span></div>
                          <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Approved</span><span className="font-bold tabular-nums">{stats.requestStatusCounts[RequestStatus.APPROVED]}</span></div>
                          <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Checked out</span><span className="font-bold tabular-nums">{stats.requestStatusCounts[RequestStatus.CHECKED_OUT]}</span></div>
                          <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Returned</span><span className="font-bold tabular-nums">{stats.requestStatusCounts[RequestStatus.RETURNED]}</span></div>
                          <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Rejected</span><span className="font-bold tabular-nums">{stats.requestStatusCounts[RequestStatus.REJECTED]}</span></div>
                          <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Cancelled</span><span className="font-bold tabular-nums">{stats.requestStatusCounts[RequestStatus.CANCELLED]}</span></div>
                      </div>
                      <Button size="sm" variant="outline" className="mt-2 w-full text-xs py-1.5 shrink-0" onClick={() => navigate('/admin/approvals')}>View Approvals</Button>
                  </Card>

                  <button type="button" onClick={() => navigate('/admin/deployments')} className="text-left w-full min-h-[140px] flex">
                      <Card className="hover:shadow-lg transition-all border-l-4 border-l-violet-500 cursor-pointer flex flex-col flex-1 p-4 w-full">
                          <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Active Deployments</div>
                          <div className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{deployments.length}</div>
                          <div className="mt-auto pt-2 flex items-center justify-between text-xs">
                              <span className="text-slate-400">Client deployments</span>
                              <span className="text-violet-600 dark:text-violet-400 font-semibold">View →</span>
                          </div>
                      </Card>
                  </button>

                  <button type="button" onClick={() => navigate('/admin/users')} className="text-left w-full min-h-[140px] flex">
                      <Card className="hover:shadow-lg transition-all border-l-4 border-l-sky-500 cursor-pointer flex flex-col flex-1 p-4 w-full">
                          <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Total Users by Role</div>
                          <div className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">{userStats.total}</div>
                          <div className="mt-1.5 space-y-1 text-sm">
                              <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Admin</span><span className="font-bold tabular-nums">{userStats.admin}</span></div>
                              <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">User</span><span className="font-bold tabular-nums">{userStats.user}</span></div>
                              <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Guard</span><span className="font-bold tabular-nums">{userStats.guard}</span></div>
                          </div>
                          <span className="mt-auto pt-2 text-sky-600 dark:text-sky-400 text-xs font-semibold inline-block">Manage users →</span>
                      </Card>
                  </button>

                  <Card className={`hover:shadow-lg transition-all border-l-4 flex flex-col min-h-[140px] p-4 ${(stats.pending > 0 || stats.overdue > 0) ? 'border-l-rose-500' : 'border-l-slate-300'}`}>
                      <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Action Summary</div>
                      <div className="space-y-1.5 text-sm flex-1">
                          <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Pending approvals</span><span className="font-bold tabular-nums">{stats.pending}</span></div>
                          <div className="flex justify-between"><span className="text-slate-600 dark:text-slate-400">Overdue returns</span><span className="font-bold tabular-nums">{stats.overdue}</span></div>
                      </div>
                      <div className="mt-auto pt-2 shrink-0">
                          {(stats.pending > 0 || stats.overdue > 0) ? (
                              <div className="flex gap-1.5">
                                  {stats.pending > 0 && <Button size="sm" variant="outline" className="flex-1 text-xs py-1.5" onClick={() => navigate('/admin/approvals')}>Approvals</Button>}
                                  {stats.overdue > 0 && <Button size="sm" variant="danger" className="flex-1 text-xs py-1.5" onClick={() => navigate('/admin/returns')}>Returns</Button>}
                              </div>
                          ) : (
                              <p className="text-xs text-slate-500 dark:text-slate-400">No actions required</p>
                          )}
                      </div>
                  </Card>
              </>
          )}
        </div>

        {/* Quick Actions Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
             <button onClick={() => navigate('/admin/inventory')} className="p-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 shadow-sm hover:shadow-md transition-all flex flex-col items-center gap-2 group">
                 <span className="text-2xl group-hover:scale-110 transition-transform">📦</span>
                 <span className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">Add Asset</span>
             </button>
             <button onClick={() => navigate('/admin/users')} className="p-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 shadow-sm hover:shadow-md transition-all flex flex-col items-center gap-2 group">
                 <span className="text-2xl group-hover:scale-110 transition-transform">👤</span>
                 <span className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">Manage Users</span>
             </button>
             <button onClick={() => navigate('/admin/deployments')} className="p-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 shadow-sm hover:shadow-md transition-all flex flex-col items-center gap-2 group">
                 <span className="text-2xl group-hover:scale-110 transition-transform">🚀</span>
                 <span className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">New Deployment</span>
             </button>
             <button onClick={() => navigate('/admin/returns')} className="p-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 shadow-sm hover:shadow-md transition-all flex flex-col items-center gap-2 group">
                 <span className="text-2xl group-hover:scale-110 transition-transform">📋</span>
                 <span className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">Audit Returns</span>
             </button>
        </div>

        {/* Activity & Stats Split */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">Recent Activity Stream</h2>
                    <button onClick={() => navigate('/admin/approvals')} className="text-indigo-600 text-xs font-bold hover:underline">View All</button>
                </div>
                <Card className="p-0 overflow-hidden min-h-[300px]">
                    <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                        <thead className="bg-slate-50 dark:bg-slate-700/50">
                            <tr><th className="px-6 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">User</th><th className="px-6 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Items</th><th className="px-6 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Status</th><th className="px-6 py-3 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Time</th></tr>
                        </thead>
                        <tbody className="bg-white dark:bg-slate-800 divide-y divide-slate-100 dark:divide-slate-700">
                            {loading ? (<tr><td colSpan={4} className="p-8 text-center text-slate-400">Loading data...</td></tr>) : recentRequests.map(req => (
                                <tr key={req.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center font-bold text-slate-500 text-xs">{req.user.name.charAt(0)}</div>
                                            <div className="text-sm font-medium text-slate-900 dark:text-white">{req.user.name}</div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap"><div className="text-sm text-slate-500 dark:text-slate-400">{req.items.length > 0 ? req.items[0].name : 'Unknown'} {req.items.length > 1 && `+${req.items.length-1}`}</div></td>
                                    <td className="px-6 py-4 whitespace-nowrap"><StatusBadge status={req.status} /></td>
                                    <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-400 font-mono">{new Date(req.requestDate).toLocaleDateString()}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>
                </Card>
            </div>
            
            <div className="space-y-6">
                 <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Inventory Breakdown</h2>
                    <Card className="flex flex-col items-center justify-center p-8">
                        <div className="relative w-48 h-48 rounded-full shadow-inner" style={{ 
                            background: `conic-gradient(
                                #10b981 0% ${Math.round((stats.available / stats.total) * 100)}%, 
                                #3b82f6 ${Math.round((stats.available / stats.total) * 100)}% ${Math.round(((stats.available + stats.inUse) / stats.total) * 100)}%, 
                                #8b5cf6 ${Math.round(((stats.available + stats.inUse) / stats.total) * 100)}% 100%
                            )`
                        }}>
                            <div className="absolute inset-0 m-8 bg-white dark:bg-slate-800 rounded-full flex flex-col items-center justify-center shadow-sm">
                                <span className="text-3xl font-bold text-slate-800 dark:text-white">{stats.total}</span>
                                <span className="text-[10px] uppercase text-slate-400 font-bold tracking-widest">Total Assets</span>
                            </div>
                        </div>
                        <div className="w-full mt-6 space-y-2">
                             <div className="flex justify-between text-xs">
                                 <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Available</span>
                                 <span className="font-bold">{stats.available}</span>
                             </div>
                             <div className="flex justify-between text-xs">
                                 <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-blue-500"></span> In Use (Internal)</span>
                                 <span className="font-bold">{stats.inUse}</span>
                             </div>
                             <div className="flex justify-between text-xs">
                                 <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-violet-500"></span> Deployed (Client)</span>
                                 <span className="font-bold">{stats.deployed}</span>
                             </div>
                        </div>
                    </Card>
                 </div>
            </div>
        </div>

        <Modal isOpen={showSettings} onClose={() => setShowSettings(false)} title="System Settings">
            <form onSubmit={saveSettings}>
                <Input 
                    label="Admin Contact Number (For Guard View)" 
                    value={adminContact} 
                    onChange={e => setAdminContact(e.target.value)} 
                    placeholder="+1-555-0000"
                />
                <div className="flex justify-end pt-4">
                    <Button type="submit">Save Settings</Button>
                </div>
            </form>
        </Modal>
      </div>
    );
};

// --- ADMIN APPROVALS ---
const AdminApprovals: React.FC = () => {
    const { user } = useContext(AuthContext);
    const [requests, setRequests] = useState<Request[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'pending' | 'history'>('pending');
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
    const [requestToReject, setRequestToReject] = useState<Request | null>(null);
    const [rejectionNote, setRejectionNote] = useState('');
    const [rejectSubmitting, setRejectSubmitting] = useState(false);
    const { addToast } = useToast();

    useEffect(() => {
        const load = async () => {
            const reqs = await api.getRequests();
            setRequests(reqs);
            setLoading(false);
        };
        load();
    }, []);

    const pendingRequests = useMemo(() => requests.filter(r => r.status === RequestStatus.PENDING), [requests]);
    const historyRequests = useMemo(() => requests.filter(r => r.status !== RequestStatus.PENDING), [requests]);

    const approvalKpis = useMemo(() => {
        const now = new Date();
        const pending = requests.filter(r => r.status === RequestStatus.PENDING).length;
        const approved = requests.filter(r => r.status === RequestStatus.APPROVED).length;
        const rejected = requests.filter(r => r.status === RequestStatus.REJECTED).length;
        const thisMonth = requests.filter(r => {
            if (r.status !== RequestStatus.APPROVED && r.status !== RequestStatus.REJECTED) return false;
            const d = r.approvedAt ? new Date(r.approvedAt) : new Date(r.requestDate);
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        }).length;
        return { pending, approved, rejected, thisMonth };
    }, [requests]);

    const matchSearch = (r: Request, q: string) => {
        if (!q.trim()) return true;
        const lower = q.trim().toLowerCase();
        const userMatch = r.user.name.toLowerCase().includes(lower) || (r.user.department || '').toLowerCase().includes(lower);
        const purposeMatch = r.purpose.toLowerCase().includes(lower);
        const itemsMatch = r.items.some(i => i.name.toLowerCase().includes(lower));
        return userMatch || purposeMatch || itemsMatch;
    };

    const filteredPending = useMemo(() => {
        return pendingRequests.filter(r => matchSearch(r, searchQuery));
    }, [pendingRequests, searchQuery]);

    const filteredHistory = useMemo(() => {
        let list = historyRequests.filter(r => matchSearch(r, searchQuery));
        if (statusFilter !== 'ALL') {
            list = list.filter(r => r.status === statusFilter);
        }
        return list.sort((a, b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime());
    }, [historyRequests, searchQuery, statusFilter]);

    const handleAction = async (id: string, action: 'approve' | 'reject', rejectionReason?: string) => {
        try {
            await api.updateRequestStatus(id, action === 'approve' ? RequestStatus.APPROVED : RequestStatus.REJECTED, action === 'reject' ? (rejectionReason?.trim() || 'No reason provided') : undefined, user?.id);
            const reqs = await api.getRequests();
            setRequests(reqs);
            addToast(`Request ${action}d`, 'success');
            if (selectedRequest?.id === id) setSelectedRequest(null);
            if (requestToReject?.id === id) {
                setRequestToReject(null);
                setRejectionNote('');
            }
        } catch (e: any) {
            addToast(e.message, 'error');
        }
    };

    const openRejectModal = (r: Request) => {
        setRequestToReject(r);
        setRejectionNote('');
    };

    const submitRejection = async () => {
        if (!requestToReject) return;
        if (!rejectionNote.trim()) {
            addToast('Please enter a rejection reason', 'error');
            return;
        }
        setRejectSubmitting(true);
        try {
            await handleAction(requestToReject.id, 'reject', rejectionNote.trim());
            setRequestToReject(null);
            setRejectionNote('');
        } finally {
            setRejectSubmitting(false);
        }
    };

    const hasActiveFilters = searchQuery.trim() !== '' || (activeTab === 'history' && statusFilter !== 'ALL');

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
                <Skeleton className="h-10 w-48 rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
                <div className="space-y-3"><Skeleton className="h-24 rounded-xl" /><Skeleton className="h-24 rounded-xl" /><Skeleton className="h-24 rounded-xl" /></div>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Approvals</h1>
                    <p className="mt-1 text-slate-500 dark:text-slate-400 text-sm">Review pending requests and view approval history.</p>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 p-5 text-white shadow-lg">
                    <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                    <div className="relative flex items-center gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        </div>
                        <div>
                            <p className="text-3xl font-bold">{approvalKpis.pending}</p>
                            <p className="text-sm text-amber-100 font-medium">Pending</p>
                        </div>
                    </div>
                </div>
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 p-5 text-white shadow-lg">
                    <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                    <div className="relative flex items-center gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        </div>
                        <div>
                            <p className="text-3xl font-bold">{approvalKpis.approved}</p>
                            <p className="text-sm text-emerald-100 font-medium">Approved</p>
                        </div>
                    </div>
                </div>
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-rose-500 to-red-500 p-5 text-white shadow-lg">
                    <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                    <div className="relative flex items-center gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        </div>
                        <div>
                            <p className="text-3xl font-bold">{approvalKpis.rejected}</p>
                            <p className="text-sm text-rose-100 font-medium">Rejected</p>
                        </div>
                    </div>
                </div>
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-600 p-5 text-white shadow-lg">
                    <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                    <div className="relative flex items-center gap-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        </div>
                        <div>
                            <p className="text-3xl font-bold">{approvalKpis.thisMonth}</p>
                            <p className="text-sm text-indigo-100 font-medium">This Month</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 w-fit">
                <button
                    type="button"
                    onClick={() => setActiveTab('pending')}
                    className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 'pending' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200 dark:border-slate-600' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
                >
                    Pending {pendingRequests.length > 0 && <span className="ml-1.5 text-xs font-bold px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400">{pendingRequests.length}</span>}
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 'history' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200 dark:border-slate-600' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
                >
                    History
                </button>
            </div>

            {/* Search & Filters */}
            <Card className="p-4">
                <div className="flex flex-col sm:flex-row gap-4">
                    <div className="flex-1 relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <svg className="h-5 w-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                        </div>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={activeTab === 'pending' ? 'Search by user, department, purpose, or items...' : 'Search history by user, purpose, or items...'}
                            className="block w-full pl-10 pr-3 py-2.5 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                        />
                    </div>
                    {activeTab === 'history' && (
                        <div className="sm:w-44">
                            <Select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="mb-0"
                                options={[
                                    { value: 'ALL', label: 'All statuses' },
                                    { value: RequestStatus.APPROVED, label: 'Approved' },
                                    { value: RequestStatus.REJECTED, label: 'Rejected' },
                                    { value: RequestStatus.CHECKED_OUT, label: 'Checked out' },
                                    { value: RequestStatus.RETURNED, label: 'Returned' },
                                    { value: RequestStatus.CANCELLED, label: 'Cancelled' }
                                ]}
                            />
                        </div>
                    )}
                    {hasActiveFilters && (
                        <button onClick={() => { setSearchQuery(''); setStatusFilter('ALL'); }} className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">Clear filters</button>
                    )}
                </div>
                {hasActiveFilters && (
                    <div className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                        {activeTab === 'pending' ? `Showing ${filteredPending.length} of ${pendingRequests.length} pending` : `Showing ${filteredHistory.length} of ${historyRequests.length} in history`}
                    </div>
                )}
            </Card>

            {/* Pending tab content */}
            {activeTab === 'pending' && (
                filteredPending.length === 0 ? (
                    <Card className="p-12 text-center">
                        <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-700/50 flex items-center justify-center text-slate-400 dark:text-slate-500 mx-auto mb-4">
                            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 font-medium">{pendingRequests.length === 0 ? 'No pending approvals at the moment.' : 'No pending requests match your search.'}</p>
                        {searchQuery.trim() && <button onClick={() => setSearchQuery('')} className="mt-2 text-sm text-indigo-600 dark:text-indigo-400 hover:underline">Clear search</button>}
                    </Card>
                ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {filteredPending.map(r => (
                            <Card key={r.id} className="p-4 border-l-4 border-l-indigo-500 dark:border-l-indigo-500 hover:shadow-lg transition-all">
                                <div className="flex flex-col h-full">
                                    <div className="flex items-start justify-between gap-2 mb-2">
                                        <div>
                                            <h3 className="font-bold text-slate-900 dark:text-white text-sm leading-tight">{r.user.name}</h3>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{r.user.department || '—'}</p>
                                        </div>
                                        <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0">{new Date(r.requestDate).toLocaleDateString()}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 mb-2">
                                        {r.items.slice(0, 3).map(item => (
                                            <span key={item.id} className="text-xs font-medium bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md">{item.name}</span>
                                        ))}
                                        {r.items.length > 3 && <span className="text-xs text-slate-400">+{r.items.length - 3}</span>}
                                    </div>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 flex-1 mb-3">"{r.purpose}"</p>
                                    <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                                        <Button size="sm" variant="secondary" className="flex-1 font-semibold" onClick={() => setSelectedRequest(r)}>View detail</Button>
                                        <Button size="sm" variant="danger" onClick={() => openRejectModal(r)}>Reject</Button>
                                        <Button size="sm" variant="success" onClick={() => handleAction(r.id, 'approve')}>Approve</Button>
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>
                )
            )}

            {/* History tab content */}
            {activeTab === 'history' && (
                filteredHistory.length === 0 ? (
                    <Card className="p-12 text-center">
                        <p className="text-slate-600 dark:text-slate-400 font-medium">{historyRequests.length === 0 ? 'No approval history yet.' : 'No history matches your search or filters.'}</p>
                        {hasActiveFilters && <button onClick={() => { setSearchQuery(''); setStatusFilter('ALL'); }} className="mt-2 text-sm text-indigo-600 dark:text-indigo-400 hover:underline">Clear filters</button>}
                    </Card>
                ) : (
                    <div className="space-y-3">
                        {filteredHistory.map(r => (
                            <Card key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:shadow-md transition-all">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2 mb-1">
                                        <h3 className="font-bold text-slate-900 dark:text-white text-sm">{r.user.name}</h3>
                                        <StatusBadge status={r.status} />
                                        <span className="text-xs text-slate-500 dark:text-slate-400">{new Date(r.requestDate).toLocaleDateString()}</span>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{r.user.department || '—'}</p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{r.items.map(i => i.name).join(', ')}</p>
                                </div>
                                <Button size="sm" variant="secondary" className="font-semibold" onClick={() => setSelectedRequest(r)}>View detail</Button>
                            </Card>
                        ))}
                    </div>
                )
            )}

            <Modal isOpen={!!selectedRequest} onClose={() => setSelectedRequest(null)} title="Request Detailed Review" size="lg">
                {selectedRequest && (
                    <div className="space-y-6">
                        {/* User Info Header */}
                        <div className="flex justify-between items-start border-b border-slate-100 dark:border-slate-700 pb-6">
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">User Info</p>
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white leading-tight">{selectedRequest.user.name}</h3>
                                <p className="text-sm text-slate-500 mt-0.5">{selectedRequest.user.department}</p>
                            </div>
                            <div className="text-right">
                                <StatusBadge status={selectedRequest.status} />
                                <p className="text-[10px] text-slate-400 mt-1.5 font-mono">Ref: {selectedRequest.id}</p>
                            </div>
                        </div>

                        {/* Requested Assets */}
                        <div>
                            <div className="flex items-center gap-2 mb-3">
                                <span className="text-lg">📦</span>
                                <h4 className="font-bold text-slate-900 dark:text-white text-base">Requested Assets</h4>
                            </div>
                            <div className="grid grid-cols-1 gap-2">
                                {selectedRequest.items.map(item => (
                                    <div key={item.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                                        <p className="font-bold text-slate-900 dark:text-white text-sm">{item.name}</p>
                                        <p className="text-[10px] font-mono text-slate-500 mt-1 uppercase">S/N: {item.serialNumber}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Evidence Gallery */}
                        <div>
                            <h4 className="font-bold text-slate-900 dark:text-white text-base mb-4">Evidence Gallery</h4>
                            <div className="grid grid-cols-2 gap-4">
                                {/* Checkout Photo */}
                                <div className="space-y-2">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center">Checkout Photo</p>
                                    <div className="aspect-square rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-center overflow-hidden relative">
                                        {selectedRequest.evidenceUrl ? (
                                            <img src={selectedRequest.evidenceUrl} className="w-full h-full object-cover" alt="Checkout Evidence" />
                                        ) : (
                                            <span className="text-xs text-slate-400 font-medium px-4 text-center">No Image Provided</span>
                                        )}
                                    </div>
                                </div>

                                {/* Return Photo */}
                                <div className="space-y-2">
                                    <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest text-center">Return Photo</p>
                                    <div className="aspect-square rounded-2xl border-2 border-dashed border-indigo-200 dark:border-indigo-900/30 bg-indigo-50/50 dark:bg-indigo-900/10 flex items-center justify-center overflow-hidden relative">
                                        {selectedRequest.returnEvidenceUrl ? (
                                            <img src={selectedRequest.returnEvidenceUrl} className="w-full h-full object-cover" alt="Return Evidence" />
                                        ) : (
                                            <span className="text-xs text-indigo-300 font-medium px-4 text-center">Not Returned Yet</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Footer Info Box */}
                        <div className="bg-slate-50 dark:bg-slate-800/80 rounded-xl p-4 border border-slate-100 dark:border-slate-700">
                            <div className="flex flex-col gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                                <p><span className="font-bold text-slate-500 dark:text-slate-400">Requested:</span> {new Date(selectedRequest.requestDate).toLocaleString()}</p>
                                <p><span className="font-bold text-slate-500 dark:text-slate-400">Purpose:</span> {selectedRequest.purpose}</p>
                            </div>
                        </div>

                        {/* Actions – only for pending */}
                        {selectedRequest.status === RequestStatus.PENDING && (
                            <div className="flex gap-3 pt-2">
                                <Button variant="danger" className="flex-1 py-3" onClick={() => { setRequestToReject(selectedRequest); setRejectionNote(''); setSelectedRequest(null); }}>Reject</Button>
                                <Button variant="success" className="flex-1 py-3" onClick={() => handleAction(selectedRequest.id, 'approve')}>Approve</Button>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Rejection reason modal */}
            <Modal isOpen={!!requestToReject} onClose={() => { setRequestToReject(null); setRejectionNote(''); }} title="Rejection reason">
                {requestToReject && (
                    <div className="space-y-4">
                        <p className="text-sm text-slate-600 dark:text-slate-400">Add a note for the requester. They will see this when their request is rejected.</p>
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Rejection note (required)</label>
                            <textarea
                                value={rejectionNote}
                                onChange={(e) => setRejectionNote(e.target.value)}
                                placeholder="e.g. Asset not available at this time. Please try again next week."
                                rows={4}
                                className="block w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white py-2.5 px-3 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                            />
                        </div>
                        <div className="flex gap-3 pt-2">
                            <Button variant="ghost" className="flex-1" onClick={() => { setRequestToReject(null); setRejectionNote(''); }}>Cancel</Button>
                            <Button variant="danger" className="flex-1" onClick={submitRejection} disabled={!rejectionNote.trim() || rejectSubmitting}>
                                {rejectSubmitting ? 'Submitting…' : 'Submit rejection'}
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
};

// --- ADMIN RETURNS ---
const AdminReturns: React.FC = () => {
    const [requests, setRequests] = useState<Request[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedReturn, setSelectedReturn] = useState<Request | null>(null);
    const [enlargedImage, setEnlargedImage] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [dateFilter, setDateFilter] = useState<string>('ALL');

    useEffect(() => {
        const load = async () => {
            const reqs = await api.getRequests();
            setRequests(reqs.filter(r => r.status === RequestStatus.CHECKED_OUT || r.status === RequestStatus.RETURNED));
            setLoading(false);
        };
        load();
    }, []);

    const getRequestDate = (r: Request) => r.actualReturnDate ? new Date(r.actualReturnDate).getTime() : new Date(r.requestDate).getTime();

    const filteredRequests = useMemo(() => {
        let list = requests;
        const q = searchQuery.trim().toLowerCase();
        if (q) {
            list = list.filter(r => {
                const name = r.user.name.toLowerCase();
                const dept = (r.user.department || '').toLowerCase();
                const items = r.items.map(i => i.name.toLowerCase()).join(' ');
                const purpose = (r.purpose || '').toLowerCase();
                return name.includes(q) || dept.includes(q) || items.includes(q) || purpose.includes(q);
            });
        }
        if (statusFilter !== 'ALL') {
            list = list.filter(r => r.status === statusFilter);
        }
        if (dateFilter !== 'ALL') {
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            list = list.filter(r => {
                const d = r.actualReturnDate ? new Date(r.actualReturnDate) : new Date(r.requestDate);
                if (dateFilter === 'THIS_MONTH') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
                if (dateFilter === 'LAST_3_MONTHS') {
                    const threeMonthsAgo = new Date(today);
                    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
                    return d.getTime() >= threeMonthsAgo.getTime() && d.getTime() <= today.getTime() + 86400000;
                }
                if (dateFilter === 'THIS_YEAR') return d.getFullYear() === now.getFullYear();
                return true;
            });
        }
        return [...list].sort((a, b) => getRequestDate(b) - getRequestDate(a));
    }, [requests, searchQuery, statusFilter, dateFilter]);

    const groupedByUser = useMemo(() => {
        const map = new Map<string, Request[]>();
        filteredRequests.forEach(r => {
            const key = r.user.name;
            if (!map.has(key)) map.set(key, []);
            map.get(key)!.push(r);
        });
        return map;
    }, [filteredRequests]);

    const returnKpis = useMemo(() => {
        const now = new Date();
        const total = requests.length;
        const checkedOut = requests.filter(r => r.status === RequestStatus.CHECKED_OUT).length;
        const returned = requests.filter(r => r.status === RequestStatus.RETURNED).length;
        const thisMonth = requests.filter(r => {
            const d = r.actualReturnDate ? new Date(r.actualReturnDate) : new Date(r.requestDate);
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        }).length;
        return { total, checkedOut, returned, thisMonth };
    }, [requests]);

    const hasActiveFilters = searchQuery.trim() !== '' || statusFilter !== 'ALL' || dateFilter !== 'ALL';

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
                <Skeleton className="h-10 w-56 rounded-xl" />
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Skeleton className="h-40 rounded-xl" /><Skeleton className="h-40 rounded-xl" /><Skeleton className="h-40 rounded-xl" /></div>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Returns & Active Loans</h1>
                <p className="mt-1 text-slate-500 dark:text-slate-400 text-sm">View checked-out and returned requests. Grouped by user. Open details to see evidence and missing items.</p>
            </div>

            {/* KPI Cards */}
            {requests.length > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{returnKpis.total}</p>
                                <p className="text-sm text-indigo-100 font-medium">Total Records</p>
                            </div>
                        </div>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500 to-violet-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{returnKpis.checkedOut}</p>
                                <p className="text-sm text-violet-100 font-medium">Checked Out</p>
                            </div>
                        </div>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{returnKpis.returned}</p>
                                <p className="text-sm text-emerald-100 font-medium">Returned</p>
                            </div>
                        </div>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{returnKpis.thisMonth}</p>
                                <p className="text-sm text-amber-100 font-medium">This Month</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Search & Filters */}
            <Card className="p-4">
                <div className="flex flex-col sm:flex-row gap-4">
                    <div className="flex-1 relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <svg className="h-5 w-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                        </div>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search by user, department, items, or purpose..."
                            className="block w-full pl-10 pr-3 py-2.5 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                        />
                    </div>
                    <div className="sm:w-40">
                        <Select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="mb-0"
                            options={[
                                { value: 'ALL', label: 'All statuses' },
                                { value: RequestStatus.CHECKED_OUT, label: 'Checked out' },
                                { value: RequestStatus.RETURNED, label: 'Returned' }
                            ]}
                        />
                    </div>
                    <div className="sm:w-40">
                        <Select
                            value={dateFilter}
                            onChange={(e) => setDateFilter(e.target.value)}
                            className="mb-0"
                            options={[
                                { value: 'ALL', label: 'All dates' },
                                { value: 'THIS_MONTH', label: 'This month' },
                                { value: 'LAST_3_MONTHS', label: 'Last 3 months' },
                                { value: 'THIS_YEAR', label: 'This year' }
                            ]}
                        />
                    </div>
                    {hasActiveFilters && (
                        <button onClick={() => { setSearchQuery(''); setStatusFilter('ALL'); setDateFilter('ALL'); }} className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">Clear filters</button>
                    )}
                </div>
                {hasActiveFilters && (
                    <div className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                        Showing {filteredRequests.length} of {requests.length} request{requests.length !== 1 ? 's' : ''}
                    </div>
                )}
            </Card>

            {requests.length === 0 ? (
                <Card className="p-12 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-700/50 flex items-center justify-center text-slate-400 dark:text-slate-500 mx-auto mb-4">
                        <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 font-medium">No active loans or returns at the moment.</p>
                </Card>
            ) : filteredRequests.length === 0 ? (
                <Card className="p-8 text-center">
                    <p className="text-slate-600 dark:text-slate-400 font-medium">No requests match your search or filters.</p>
                    <button onClick={() => { setSearchQuery(''); setStatusFilter('ALL'); setDateFilter('ALL'); }} className="mt-2 text-sm text-indigo-600 dark:text-indigo-400 hover:underline">Clear filters</button>
                </Card>
            ) : (
                <div className="space-y-8">
                    {Array.from(groupedByUser.entries()).map(([userName, userRequests]) => (
                        <div key={userName}>
                            <div className="flex items-center gap-3 mb-4">
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{userName}</h2>
                                <span className="text-sm text-slate-500 dark:text-slate-400">({userRequests.length} request{userRequests.length !== 1 ? 's' : ''})</span>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {userRequests.map(r => {
                        const thumbUrl = r.returnEvidenceUrl || r.evidenceUrl;
                        const isReturned = r.status === RequestStatus.RETURNED;
                        return (
                            <Card key={r.id} className="p-0 overflow-hidden hover:shadow-lg transition-all border-slate-200 dark:border-slate-700">
                                <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-700/50 relative overflow-hidden">
                                    {thumbUrl ? (
                                        <img src={thumbUrl} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-4xl text-slate-400 dark:text-slate-500">📦</div>
                                    )}
                                    <div className="absolute top-2 left-2">
                                        <StatusBadge status={r.status} />
                                    </div>
                                    {r.missingItemsReport && (
                                        <div className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-rose-500/90 text-white text-xs font-bold">⚠ Missing</div>
                                    )}
                                </div>
                                <div className="p-3">
                                    <h3 className="font-bold text-slate-900 dark:text-white text-sm leading-tight truncate">{r.user.name}</h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{r.user.department || '—'}</p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{r.items.map(i => i.name).join(', ')}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">
                                        {isReturned ? `Returned ${r.actualReturnDate ? new Date(r.actualReturnDate).toLocaleDateString() : '—'}` : `Due ${new Date(r.returnDate).toLocaleDateString()}`}
                                    </p>
                                    <Button size="sm" variant="secondary" className="w-full mt-2 font-semibold" onClick={() => setSelectedReturn(r)}>View detail</Button>
                                </div>
                            </Card>
                        );
                    })}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Detail modal */}
            <Modal isOpen={!!selectedReturn} onClose={() => { setSelectedReturn(null); setEnlargedImage(null); }} title="Return / Loan detail" size="lg">
                {selectedReturn && (
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">User</p>
                                <p className="font-bold text-slate-900 dark:text-white">{selectedReturn.user.name}</p>
                                <p className="text-sm text-slate-500 dark:text-slate-400">{selectedReturn.user.department || '—'}</p>
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">Status & dates</p>
                                <StatusBadge status={selectedReturn.status} />
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">Requested: {new Date(selectedReturn.requestDate).toLocaleDateString()}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">Due: {new Date(selectedReturn.returnDate).toLocaleDateString()}</p>
                                {selectedReturn.actualReturnDate && (
                                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Returned: {new Date(selectedReturn.actualReturnDate).toLocaleDateString()}</p>
                                )}
                            </div>
                        </div>

                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">Items</p>
                            <ul className="space-y-1.5">
                                {selectedReturn.items.map(item => (
                                    <li key={item.id} className="flex justify-between gap-2 text-sm text-slate-700 dark:text-slate-300 py-1.5 border-b border-slate-100 dark:border-slate-700 last:border-0">
                                        <span>{item.name}</span>
                                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{item.serialNumber}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">Evidence (click to enlarge)</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Checkout</p>
                                    {selectedReturn.evidenceUrl ? (
                                        <button type="button" onClick={() => setEnlargedImage(selectedReturn.evidenceUrl!)} className="block w-full rounded-xl overflow-hidden border-2 border-slate-200 dark:border-slate-600 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                            <img src={selectedReturn.evidenceUrl} alt="Checkout evidence" className="w-full aspect-video object-cover" />
                                        </button>
                                    ) : (
                                        <div className="rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 aspect-video flex items-center justify-center text-slate-400 dark:text-slate-500 text-sm">No image</div>
                                    )}
                                </div>
                                <div className="space-y-1.5">
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Return</p>
                                    {selectedReturn.returnEvidenceUrl ? (
                                        <button type="button" onClick={() => setEnlargedImage(selectedReturn.returnEvidenceUrl!)} className="block w-full rounded-xl overflow-hidden border-2 border-slate-200 dark:border-slate-600 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                            <img src={selectedReturn.returnEvidenceUrl} alt="Return evidence" className="w-full aspect-video object-cover" />
                                        </button>
                                    ) : (
                                        <div className="rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 aspect-video flex items-center justify-center text-slate-400 dark:text-slate-500 text-sm">Not yet returned</div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {selectedReturn.missingItemsReport && (
                            <div className="rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 p-4">
                                <p className="text-xs font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400 mb-1.5">Missing items / damage</p>
                                <p className="text-sm text-rose-800 dark:text-rose-200">{selectedReturn.missingItemsReport}</p>
                            </div>
                        )}

                        {selectedReturn.purpose && (
                            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 p-3">
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">Purpose</p>
                                <p className="text-sm text-slate-700 dark:text-slate-300">{selectedReturn.purpose}</p>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Enlarge image overlay */}
            {enlargedImage && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4" onClick={() => setEnlargedImage(null)} role="dialog" aria-modal="true">
                    <button type="button" onClick={() => setEnlargedImage(null)} className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white">
                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                    <img src={enlargedImage} alt="Enlarged evidence" className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl" onClick={e => e.stopPropagation()} />
                </div>
            )}
        </div>
    );
};

// --- ADMIN INVENTORY ---
const CATEGORY_ICONS: Record<string, string> = {
    Laptop: '💻',
    Camera: '📷',
    Equipment: '🖥️',
    Network: '🌐',
    Server: '🖧',
    Default: '📦'
};

// --- CATEGORY SELECT COMPONENT ---
interface CategorySelectProps {
    label?: string;
    value: string;
    onChange: (value: string) => void;
    existingCategories: string[];
    placeholder?: string;
    required?: boolean;
}

const CategorySelect: React.FC<CategorySelectProps> = ({ 
    label, 
    value, 
    onChange, 
    existingCategories, 
    placeholder = 'Select or create category...',
    required 
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const wrapperRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                setSearchTerm('');
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    useEffect(() => {
        setSearchTerm(value);
    }, [value]);

    const filteredCategories = existingCategories.filter(cat =>
        cat.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const exactMatch = existingCategories.some(cat => cat.toLowerCase() === searchTerm.toLowerCase().trim());
    const showCreateOption = searchTerm.trim() && !exactMatch && searchTerm.trim() !== value;

    const handleSelect = (selectedValue: string) => {
        onChange(selectedValue);
        setIsOpen(false);
        setSearchTerm('');
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newValue = e.target.value;
        setSearchTerm(newValue);
        onChange(newValue);
        setIsOpen(true);
    };

    const handleInputFocus = () => {
        setIsOpen(true);
    };

    return (
        <div className="mb-4 w-full relative" ref={wrapperRef}>
            {label && (
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {label}
                    {required && <span className="text-rose-500 ml-1">*</span>}
                </label>
            )}
            <div className="relative">
                <input
                    ref={inputRef}
                    type="text"
                    value={searchTerm}
                    onChange={handleInputChange}
                    onFocus={handleInputFocus}
                    placeholder={placeholder}
                    required={required}
                    className="block w-full rounded-xl border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm py-2.5 px-3 pr-10 border transition-colors placeholder-slate-400"
                />
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                    </svg>
                </div>
            </div>
            {isOpen && (filteredCategories.length > 0 || showCreateOption) && (
                <div className="absolute z-50 mt-1 w-full rounded-xl bg-white dark:bg-slate-800 shadow-lg border border-slate-200 dark:border-slate-700 max-h-60 overflow-auto focus:outline-none py-1">
                    {filteredCategories.map(cat => (
                        <div
                            key={cat}
                            className="cursor-pointer select-none py-2.5 px-3 hover:bg-indigo-50 dark:hover:bg-slate-700 text-sm text-slate-900 dark:text-slate-200 border-b border-slate-50 dark:border-slate-700/50 last:border-0 flex items-center gap-2"
                            onClick={() => handleSelect(cat)}
                        >
                            <span className="text-lg">{CATEGORY_ICONS[cat] || CATEGORY_ICONS.Default}</span>
                            <span className="flex-1">{cat}</span>
                            {value === cat && (
                                <svg className="h-4 w-4 text-indigo-600 dark:text-indigo-400" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                </svg>
                            )}
                        </div>
                    ))}
                    {showCreateOption && (
                        <div
                            className="cursor-pointer select-none py-2.5 px-3 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-sm text-emerald-700 dark:text-emerald-400 border-t border-slate-100 dark:border-slate-700 flex items-center gap-2 font-medium"
                            onClick={() => handleSelect(searchTerm.trim())}
                        >
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                            </svg>
                            <span>Create new category: <strong>"{searchTerm.trim()}"</strong></span>
                        </div>
                    )}
                    {filteredCategories.length === 0 && !showCreateOption && searchTerm && (
                        <div className="py-2.5 px-3 text-sm text-slate-500 dark:text-slate-400 text-center">
                            No matching categories
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

const AdminInventory: React.FC = () => {
    const [assets, setAssets] = useState<Asset[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newName, setNewName] = useState('');
    const [newCat, setNewCat] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [categoryThumbnail, setCategoryThumbnail] = useState<File | null>(null);
    const [categoryThumbnailPreview, setCategoryThumbnailPreview] = useState<string | null>(null);
    const [quantity, setQuantity] = useState<number>(1);
    const [serialNumbers, setSerialNumbers] = useState<string[]>(['']);
    const [qrCodeAsset, setQrCodeAsset] = useState<Asset | null>(null);
    const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
    const [bulkUploadFile, setBulkUploadFile] = useState<File | null>(null);
    const [bulkUploading, setBulkUploading] = useState(false);
    const bulkFileInputRef = useRef<HTMLInputElement>(null);
    const { addToast } = useToast();
    
    // Edit asset state
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
    const [editName, setEditName] = useState('');
    const [editSerialNumber, setEditSerialNumber] = useState('');
    const [editCategory, setEditCategory] = useState('');
    const [editStatus, setEditStatus] = useState<Asset['status']>('AVAILABLE');
    const [editDescription, setEditDescription] = useState('');
    const [editSubmitting, setEditSubmitting] = useState(false);
    
    // Add more (duplicate) state
    const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
    const [duplicateAsset, setDuplicateAsset] = useState<Asset | null>(null);
    const [duplicateQuantity, setDuplicateQuantity] = useState(1);
    const [duplicateSerialNumbers, setDuplicateSerialNumbers] = useState<string[]>(['']);
    const [duplicateSubmitting, setDuplicateSubmitting] = useState(false);

    useEffect(() => {
        api.getAssets().then(setAssets);
    }, []);

    // Store category thumbnails in localStorage
    const getCategoryThumbnails = (): Record<string, string> => {
        const stored = localStorage.getItem('e9ogral_category_thumbnails');
        return stored ? JSON.parse(stored) : {};
    };

    const setCategoryThumbnailUrl = (category: string, url: string) => {
        const thumbnails = getCategoryThumbnails();
        thumbnails[category] = url;
        localStorage.setItem('e9ogral_category_thumbnails', JSON.stringify(thumbnails));
    };

    const categories = useMemo(() => {
        const thumbnails = getCategoryThumbnails();
        const cats = [...new Set(assets.map(a => a.category))].filter(Boolean).sort();
        return cats.map(cat => ({
            name: cat,
            count: assets.filter(a => a.category === cat).length,
            thumbnailUrl: thumbnails[cat] || assets.find(a => a.category === cat)?.imageUrl
        }));
    }, [assets]);

    const existingCategories = useMemo(() => {
        return [...new Set(assets.map(a => a.category))].filter(Boolean).sort();
    }, [assets]);

    // KPI stats for Inventory
    const kpiStats = useMemo(() => {
        const total = assets.length;
        const available = assets.filter(a => a.status === 'AVAILABLE').length;
        const inUseOrDeployed = assets.filter(a => a.status === 'IN_USE' || a.status === 'DEPLOYED').length;
        const categoryCount = existingCategories.length;
        return { total, available, inUseOrDeployed, categoryCount };
    }, [assets, existingCategories.length]);

    const filteredAssets = useMemo(() => {
        let filtered = selectedCategory
            ? assets.filter(a => a.category === selectedCategory)
            : assets;

        // Apply search filter
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(a =>
                a.name.toLowerCase().includes(query) ||
                a.serialNumber.toLowerCase().includes(query) ||
                a.category.toLowerCase().includes(query)
            );
        }

        // Apply status filter
        if (statusFilter !== 'ALL') {
            filtered = filtered.filter(a => a.status === statusFilter);
        }

        return filtered;
    }, [assets, selectedCategory, searchQuery, statusFilter]);

    // Generate QR code data for an asset
    const generateQRData = (asset: Asset): string => {
        return JSON.stringify({
            id: asset.id,
            name: asset.name,
            serialNumber: asset.serialNumber,
            category: asset.category,
            status: asset.status,
            type: 'ASSET'
        });
    };

    // Generate PDF with QR codes for all assets in a category
    const downloadQRCodesPDF = async (categoryName?: string) => {
        const category = categoryName || selectedCategory;
        if (!category) return;

        const categoryAssets = assets.filter(a => a.category === category);
        if (categoryAssets.length === 0) {
            addToast('No assets to generate PDF', 'error');
            return;
        }

        try {
            addToast('Generating PDF...', 'info');
            
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const margin = 10;
            const qrSize = 35; // QR code size in mm
            const spacing = 8; // Spacing between items
            const itemsPerRow = 4;
            const itemsPerPage = 12; // 3 rows x 4 columns
            const itemWidth = (pageWidth - 2 * margin) / itemsPerRow;
            const itemHeight = qrSize + 25; // QR code + text

            let currentY = margin;
            let itemIndex = 0;

            // Add title
            pdf.setFontSize(18);
            pdf.setFont('helvetica', 'bold');
            pdf.text(`${category} - QR Codes`, pageWidth / 2, currentY, { align: 'center' });
            currentY += 8;

            // Add date
            pdf.setFontSize(10);
            pdf.setFont('helvetica', 'normal');
            pdf.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth / 2, currentY, { align: 'center' });
            currentY += 12;

            for (let i = 0; i < categoryAssets.length; i++) {
                const asset = categoryAssets[i];

                // Check if we need a new page
                if (itemIndex > 0 && itemIndex % itemsPerPage === 0) {
                    pdf.addPage();
                    currentY = margin;
                    pdf.setFontSize(18);
                    pdf.setFont('helvetica', 'bold');
                    pdf.text(`${category} - QR Codes (Page ${Math.floor(itemIndex / itemsPerPage) + 1})`, pageWidth / 2, currentY, { align: 'center' });
                    currentY += 8;
                    pdf.setFontSize(10);
                    pdf.setFont('helvetica', 'normal');
                    pdf.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth / 2, currentY, { align: 'center' });
                    currentY += 12;
                }

                const col = itemIndex % itemsPerRow;
                const row = Math.floor((itemIndex % itemsPerPage) / itemsPerRow);
                const x = margin + col * itemWidth + itemWidth / 2;
                const y = currentY + row * (itemHeight + spacing);

                // Generate QR code as data URL
                const qrDataUrl = await QRCode.toDataURL(generateQRData(asset), {
                    width: 300,
                    margin: 1,
                    color: {
                        dark: '#000000',
                        light: '#FFFFFF'
                    }
                });

                // Add QR code image to PDF
                pdf.addImage(qrDataUrl, 'PNG', x - qrSize / 2, y, qrSize, qrSize);

                // Add asset info below QR code
                pdf.setFontSize(8);
                pdf.setFont('helvetica', 'bold');
                const textY = y + qrSize + 4;
                
                // Asset name (truncate if too long)
                const name = asset.name.length > 22 ? asset.name.substring(0, 19) + '...' : asset.name;
                pdf.text(name, x, textY, { align: 'center', maxWidth: itemWidth - 4 });
                
                // Serial number
                pdf.setFontSize(7);
                pdf.setFont('courier', 'normal');
                const serialY = textY + 4;
                pdf.text(asset.serialNumber, x, serialY, { align: 'center', maxWidth: itemWidth - 4 });

                itemIndex++;
            }

            // Save PDF
            const fileName = `${category.replace(/[^a-z0-9]/gi, '_')}_QR_Codes_${new Date().toISOString().split('T')[0]}.pdf`;
            pdf.save(fileName);
            addToast(`PDF downloaded: ${fileName}`, 'success');
        } catch (error: any) {
            console.error('Error generating PDF:', error);
            addToast('Failed to generate PDF: ' + (error.message || 'Unknown error'), 'error');
        }
    };

    // Update serial numbers array when quantity changes
    useEffect(() => {
        setSerialNumbers(prev => {
            if (quantity > prev.length) {
                return [...prev, ...Array(quantity - prev.length).fill('')];
            } else if (quantity < prev.length) {
                return prev.slice(0, quantity);
            }
            return prev;
        });
    }, [quantity]);

    const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setCategoryThumbnail(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setCategoryThumbnailPreview(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            // Validate serial numbers
            const validSerials = serialNumbers.filter(sn => sn.trim() !== '');
            if (validSerials.length === 0) {
                addToast('Please enter at least one serial number', 'error');
                return;
            }
            if (validSerials.length !== quantity) {
                addToast(`Please enter ${quantity} serial number(s)`, 'error');
                return;
            }

            // Handle category thumbnail
            let thumbnailUrl = 'https://via.placeholder.com/150';
            if (categoryThumbnail) {
                thumbnailUrl = URL.createObjectURL(categoryThumbnail);
                setCategoryThumbnailUrl(newCat, thumbnailUrl);
            }

            const baseAsset: Omit<Asset, 'id' | 'serialNumber'> = {
                name: newName,
                category: newCat,
                status: 'AVAILABLE',
                imageUrl: thumbnailUrl,
                description: 'New Asset'
            };

            if (quantity === 1) {
                // Single asset
                await api.addAsset({ ...baseAsset, serialNumber: validSerials[0] });
                addToast('Asset added', 'success');
            } else {
                // Bulk add
                await api.bulkAddAssets(baseAsset, validSerials);
                addToast(`${quantity} assets added successfully`, 'success');
            }

            setIsModalOpen(false);
            setNewName(''); setNewCat('');
            setQuantity(1);
            setSerialNumbers(['']);
            setCategoryThumbnail(null);
            setCategoryThumbnailPreview(null);
            api.getAssets().then(setAssets);
        } catch (e: any) { addToast(e.message, 'error'); }
    };

    // Sample CSV format: Name,Category,SerialNumber,Description (matches backend importAssetsFromCSV)
    const SAMPLE_CSV_HEADER = 'Name,Category,SerialNumber,Description';
    const SAMPLE_CSV_ROWS = [
        'MacBook Pro 16,Laptop,MBP-001,Company laptop',
        'Dell Monitor 27,Monitor,MON-002,HDMI display',
        'USB-C Hub,Accessory,HUB-003,Multi-port adapter'
    ];
    const downloadSampleCSV = () => {
        const csv = [SAMPLE_CSV_HEADER, ...SAMPLE_CSV_ROWS].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'asset_bulk_upload_sample.csv';
        a.click();
        URL.revokeObjectURL(url);
        addToast('Sample CSV downloaded', 'success');
    };

    const handleBulkUpload = async () => {
        if (!bulkUploadFile) {
            addToast('Please select a CSV file', 'error');
            return;
        }
        setBulkUploading(true);
        try {
            const text = await bulkUploadFile.text();
            const count = await api.importAssetsFromCSV(text);
            addToast(`${count} asset(s) imported successfully`, 'success');
            setIsBulkUploadOpen(false);
            setBulkUploadFile(null);
            if (bulkFileInputRef.current) bulkFileInputRef.current.value = '';
            api.getAssets().then(setAssets);
        } catch (e: any) {
            addToast(e?.message || 'Failed to import CSV', 'error');
        } finally {
            setBulkUploading(false);
        }
    };

    // Open edit modal with asset data
    const openEditModal = (asset: Asset) => {
        setEditingAsset(asset);
        setEditName(asset.name);
        setEditSerialNumber(asset.serialNumber);
        setEditCategory(asset.category);
        setEditStatus(asset.status);
        setEditDescription(asset.description || '');
        setIsEditModalOpen(true);
    };

    // Close edit modal and reset state
    const closeEditModal = () => {
        setIsEditModalOpen(false);
        setEditingAsset(null);
        setEditName('');
        setEditSerialNumber('');
        setEditCategory('');
        setEditStatus('AVAILABLE');
        setEditDescription('');
    };

    // Handle edit form submission
    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingAsset) return;
        
        if (!editName.trim() || !editSerialNumber.trim() || !editCategory.trim()) {
            addToast('Please fill all required fields', 'error');
            return;
        }
        
        setEditSubmitting(true);
        try {
            await api.updateAsset(editingAsset.id, {
                name: editName.trim(),
                serialNumber: editSerialNumber.trim(),
                category: editCategory.trim(),
                status: editStatus,
                description: editDescription.trim() || undefined
            });
            addToast('Asset updated successfully', 'success');
            closeEditModal();
            api.getAssets().then(setAssets);
        } catch (err: any) {
            addToast(err?.message || 'Failed to update asset', 'error');
        } finally {
            setEditSubmitting(false);
        }
    };

    // Open duplicate modal
    const openDuplicateModal = (asset: Asset) => {
        setDuplicateAsset(asset);
        setDuplicateQuantity(1);
        setDuplicateSerialNumbers(['']);
        setIsDuplicateModalOpen(true);
    };

    // Close duplicate modal
    const closeDuplicateModal = () => {
        setIsDuplicateModalOpen(false);
        setDuplicateAsset(null);
        setDuplicateQuantity(1);
        setDuplicateSerialNumbers(['']);
    };

    // Handle adding duplicate assets
    const handleDuplicateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!duplicateAsset) return;
        
        const validSerials = duplicateSerialNumbers.filter(sn => sn.trim() !== '');
        if (validSerials.length !== duplicateQuantity) {
            addToast(`Please enter ${duplicateQuantity} serial number(s)`, 'error');
            return;
        }
        
        setDuplicateSubmitting(true);
        try {
            const baseAsset: Omit<Asset, 'id' | 'serialNumber'> = {
                name: duplicateAsset.name,
                category: duplicateAsset.category,
                status: 'AVAILABLE',
                imageUrl: duplicateAsset.imageUrl,
                description: duplicateAsset.description
            };
            
            if (duplicateQuantity === 1) {
                await api.addAsset({ ...baseAsset, serialNumber: validSerials[0] });
            } else {
                await api.bulkAddAssets(baseAsset, validSerials);
            }
            
            addToast(`${duplicateQuantity} asset(s) added successfully`, 'success');
            closeDuplicateModal();
            api.getAssets().then(setAssets);
        } catch (err: any) {
            addToast(err?.message || 'Failed to add assets', 'error');
        } finally {
            setDuplicateSubmitting(false);
        }
    };

    // Update duplicate serial numbers when quantity changes
    useEffect(() => {
        setDuplicateSerialNumbers(prev => {
            if (duplicateQuantity > prev.length) {
                return [...prev, ...Array(duplicateQuantity - prev.length).fill('')];
            } else if (duplicateQuantity < prev.length) {
                return prev.slice(0, duplicateQuantity);
            }
            return prev;
        });
    }, [duplicateQuantity]);

    // Handle delete asset with confirmation
    const handleDeleteAsset = async (asset: Asset) => {
        if (asset.status === 'IN_USE' || asset.status === 'DEPLOYED') {
            addToast('Cannot delete asset that is in use or deployed', 'error');
            return;
        }
        
        const confirmed = window.confirm(`Are you sure you want to delete "${asset.name}" (${asset.serialNumber})?\n\nThis action cannot be undone.`);
        if (!confirmed) return;
        
        try {
            await api.deleteAsset(asset.id);
            addToast('Asset deleted successfully', 'success');
            api.getAssets().then(setAssets);
        } catch (err: any) {
            addToast(err?.message || 'Failed to delete asset', 'error');
        }
    };

    return (
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-4">
                <div className="flex items-center gap-3">
                    {selectedCategory && (
                        <button
                            onClick={() => setSelectedCategory(null)}
                            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                            title="Back to categories"
                        >
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
                        </button>
                    )}
                    <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
                        {selectedCategory ? `${selectedCategory} – Assets` : 'Asset Inventory'}
                    </h1>
                </div>
                <div className="flex gap-2">
                    {selectedCategory && (
                        <Button 
                            variant="secondary" 
                            onClick={() => downloadQRCodesPDF()}
                            icon={
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                </svg>
                            }
                        >
                            Download QR Codes PDF
                        </Button>
                    )}
                    <Button variant="outline" onClick={() => setIsBulkUploadOpen(true)} icon={
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                    }>Bulk upload (CSV)</Button>
                    <Button onClick={() => setIsModalOpen(true)}>Add New Asset</Button>
                </div>
            </div>

            {/* KPI Cards */}
            {assets.length > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="absolute bottom-0 left-0 -mb-4 -ml-4 h-16 w-16 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{kpiStats.total}</p>
                                <p className="text-sm text-indigo-100 font-medium">Total Assets</p>
                            </div>
                        </div>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="absolute bottom-0 left-0 -mb-4 -ml-4 h-16 w-16 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{kpiStats.available}</p>
                                <p className="text-sm text-emerald-100 font-medium">Available</p>
                            </div>
                        </div>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500 to-violet-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="absolute bottom-0 left-0 -mb-4 -ml-4 h-16 w-16 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{kpiStats.inUseOrDeployed}</p>
                                <p className="text-sm text-violet-100 font-medium">In Use / Deployed</p>
                            </div>
                        </div>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="absolute bottom-0 left-0 -mb-4 -ml-4 h-16 w-16 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{kpiStats.categoryCount}</p>
                                <p className="text-sm text-amber-100 font-medium">Categories</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {!selectedCategory ? (
                <div>
                    <p className="text-slate-500 dark:text-slate-400 mb-6">Select a category to view its assets.</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
                        {categories.length === 0 ? (
                            <div className="col-span-full text-center py-16 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                                <span className="text-4xl block mb-3">📦</span>
                                <p className="font-medium">No categories yet.</p>
                                <p className="text-sm mt-1">Add an asset to create a category.</p>
                            </div>
                        ) : (
                            categories.map((cat) => (
                                <div
                                    key={cat.name}
                                    className="group flex flex-col rounded-xl overflow-hidden bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-lg hover:border-indigo-300 dark:hover:border-indigo-600 transition-all duration-200 relative"
                                >
                                    <button
                                        onClick={() => setSelectedCategory(cat.name)}
                                        className="flex flex-col w-full text-left focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
                                    >
                                        <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-700/50 relative overflow-hidden">
                                            {cat.thumbnailUrl ? (
                                                <img
                                                    src={cat.thumbnailUrl}
                                                    alt={cat.name}
                                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center text-4xl sm:text-5xl">
                                                    {CATEGORY_ICONS[cat.name] || CATEGORY_ICONS.Default}
                                                </div>
                                            )}
                                            <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                                        </div>
                                        <div className="p-2.5 sm:p-3 border-t border-slate-100 dark:border-slate-700">
                                            <span className="font-bold text-slate-900 dark:text-white block truncate text-sm">{cat.name}</span>
                                            <span className="text-xs text-slate-500 dark:text-slate-400">{cat.count} asset{cat.count !== 1 ? 's' : ''}</span>
                                        </div>
                                    </button>
                                    {/* Download QR Codes PDF – always visible, QR icon */}
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            downloadQRCodesPDF(cat.name);
                                        }}
                                        className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 shadow-md text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:text-indigo-700 dark:hover:text-indigo-300 z-10 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 dark:focus:ring-offset-slate-900"
                                        title={`Download QR codes PDF for ${cat.name}`}
                                    >
                                        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                            <rect x="3" y="3" width="7" height="7" rx="1" />
                                            <rect x="5" y="5" width="3" height="3" rx="0.5" />
                                            <rect x="14" y="3" width="7" height="7" rx="1" />
                                            <rect x="16" y="5" width="3" height="3" rx="0.5" />
                                            <rect x="3" y="14" width="4" height="4" rx="0.5" />
                                            <rect x="8" y="14" width="4" height="4" rx="0.5" />
                                            <rect x="14" y="14" width="2" height="2" rx="0.5" />
                                            <rect x="18" y="14" width="2" height="2" rx="0.5" />
                                        </svg>
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            ) : (
                <>
                    {/* Search and Filters Bar */}
                    <Card className="p-4">
                        <div className="flex flex-col sm:flex-row gap-4">
                            <div className="flex-1 relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <svg className="h-5 w-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                    </svg>
                                </div>
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search by name, serial number, or category..."
                                    className="block w-full pl-10 pr-3 py-2.5 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                                />
                            </div>
                            <div className="sm:w-48">
                                <Select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                    className="mb-0"
                                    options={[
                                        { value: 'ALL', label: 'All Statuses' },
                                        { value: 'AVAILABLE', label: 'Available' },
                                        { value: 'IN_USE', label: 'In Use' },
                                        { value: 'DEPLOYED', label: 'Deployed' },
                                        { value: 'MAINTENANCE', label: 'Maintenance' }
                                    ]}
                                />
                            </div>
                            {(searchQuery || statusFilter !== 'ALL') && (
                                <button
                                    onClick={() => { setSearchQuery(''); setStatusFilter('ALL'); }}
                                    className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                                >
                                    Clear Filters
                                </button>
                            )}
                        </div>
                        {filteredAssets.length !== assets.filter(a => selectedCategory ? a.category === selectedCategory : true).length && (
                            <div className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                                Showing {filteredAssets.length} of {assets.filter(a => selectedCategory ? a.category === selectedCategory : true).length} assets
                            </div>
                        )}
                    </Card>

                    <Card className="p-0 overflow-hidden">
                        <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                            <thead className="bg-slate-50 dark:bg-slate-700/50">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Asset</th>
                                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Category</th>
                                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Serial</th>
                                    <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Status</th>
                                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">QR Code</th>
                                    <th className="px-6 py-3 text-center text-xs font-bold text-slate-500 uppercase">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white dark:bg-slate-800 divide-y divide-slate-200 dark:divide-slate-700">
                                {filteredAssets.length === 0 ? (
                                    <tr><td colSpan={6} className="px-6 py-12 text-center text-slate-500 dark:text-slate-400">
                                        {searchQuery || statusFilter !== 'ALL' ? 'No assets match your filters.' : 'No assets in this category.'}
                                    </td></tr>
                                ) : (
                                    filteredAssets.map(a => (
                                        <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                                            <td className="px-6 py-4 font-bold text-slate-900 dark:text-white">{a.name}</td>
                                            <td className="px-6 py-4 text-slate-600 dark:text-slate-300">{a.category}</td>
                                            <td className="px-6 py-4 font-mono text-xs text-slate-600 dark:text-slate-400">{a.serialNumber}</td>
                                            <td className="px-6 py-4"><span className={`px-2 py-1 rounded-lg text-xs font-bold ${a.status === 'AVAILABLE' ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-400' : a.status === 'DEPLOYED' ? 'bg-violet-100 dark:bg-violet-900/30 text-violet-800 dark:text-violet-400' : a.status === 'IN_USE' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-400' : 'bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-300'}`}>{a.status}</span></td>
                                            <td className="px-6 py-4 text-center">
                                                <div className="flex items-center justify-center gap-2">
                                                    <div className="w-12 h-12 bg-white dark:bg-slate-900 p-1 rounded border border-slate-200 dark:border-slate-700">
                                                        <QRCodeCanvas 
                                                            value={generateQRData(a)} 
                                                            size={40} 
                                                            level="M"
                                                            className="w-full h-full"
                                                        />
                                                    </div>
                                                    <button
                                                        onClick={() => setQrCodeAsset(a)}
                                                        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors"
                                                        title="View QR Code"
                                                    >
                                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                        </svg>
                                                    </button>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center justify-center gap-2">
                                                    <button
                                                        onClick={() => openEditModal(a)}
                                                        className="p-2.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors"
                                                        title="Edit Asset"
                                                    >
                                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                                        </svg>
                                                    </button>
                                                    <button
                                                        onClick={() => openDuplicateModal(a)}
                                                        className="p-2.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors"
                                                        title="Add More of This Asset"
                                                    >
                                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                                                        </svg>
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteAsset(a)}
                                                        className="p-2.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
                                                        title="Delete Asset"
                                                        disabled={a.status === 'IN_USE' || a.status === 'DEPLOYED'}
                                                    >
                                                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                        </svg>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </Card>
                </>
            )}

            {/* QR Code Modal */}
            <Modal isOpen={!!qrCodeAsset} onClose={() => setQrCodeAsset(null)} title="Asset QR Code">
                {qrCodeAsset && (
                    <div className="space-y-6">
                        <div className="text-center">
                            <div className="inline-block p-4 bg-white dark:bg-slate-900 rounded-2xl border-2 border-slate-200 dark:border-slate-700 shadow-lg">
                                <QRCodeCanvas 
                                    value={generateQRData(qrCodeAsset)} 
                                    size={256} 
                                    level="H"
                                />
                            </div>
                        </div>
                        <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-700">
                            <div className="flex justify-between items-center">
                                <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Asset Name:</span>
                                <span className="text-sm font-bold text-slate-900 dark:text-white">{qrCodeAsset.name}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Serial Number:</span>
                                <span className="text-sm font-mono font-bold text-slate-900 dark:text-white">{qrCodeAsset.serialNumber}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Category:</span>
                                <span className="text-sm font-bold text-slate-900 dark:text-white">{qrCodeAsset.category}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Status:</span>
                                <StatusBadge status={qrCodeAsset.status} />
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">Asset ID:</span>
                                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{qrCodeAsset.id}</span>
                            </div>
                        </div>
                        <div className="pt-4 border-t border-slate-100 dark:border-slate-700">
                            <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                                Scan this QR code to view asset details. The QR code contains asset information in JSON format.
                            </p>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal isOpen={isModalOpen} onClose={() => {
                setIsModalOpen(false);
                setNewName(''); setNewCat('');
                setQuantity(1);
                setSerialNumbers(['']);
                setCategoryThumbnail(null);
                setCategoryThumbnailPreview(null);
            }} title="Add Asset" size="lg">
                <form onSubmit={handleAdd} className="space-y-6">
                    {/* Section: Basic Info */}
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 p-5">
                        <div className="flex items-center gap-2 mb-4">
                            <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            </span>
                            <h4 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Basic details</h4>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <Input
                                label="Asset name"
                                value={newName}
                                onChange={e => setNewName(e.target.value)}
                                required
                                placeholder="e.g. MacBook Pro 16 inch"
                                className="!mb-0"
                            />
                            <CategorySelect
                                label="Category"
                                value={newCat}
                                onChange={setNewCat}
                                existingCategories={existingCategories}
                                placeholder="Select or create category..."
                                required
                            />
                        </div>
                    </div>

                    {/* Section: Quantity & Serial numbers */}
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 p-5">
                        <div className="flex items-center gap-2 mb-4">
                            <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
                            </span>
                            <h4 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Quantity & serial numbers</h4>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-4">
                            <QuantityStepper
                                label="Number of assets"
                                value={quantity}
                                onChange={(val) => {
                                    setQuantity(val);
                                    if (val > serialNumbers.length) {
                                        setSerialNumbers([...serialNumbers, ...Array(val - serialNumbers.length).fill('')]);
                                    } else if (val < serialNumbers.length) {
                                        setSerialNumbers(serialNumbers.slice(0, val));
                                    }
                                }}
                                min={1}
                                max={50}
                            />
                            <div className="flex items-end pb-1">
                                <p className="text-sm text-slate-500 dark:text-slate-400">Enter one serial number per asset below.</p>
                            </div>
                        </div>
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1 [&>div]:!mb-0">
                            {serialNumbers.map((serial, index) => (
                                <div key={index} className="flex items-center gap-2 [&>div]:!mb-0">
                                    <span className="text-xs font-medium text-slate-400 dark:text-slate-500 w-8 shrink-0">#{index + 1}</span>
                                    <Input
                                        value={serial}
                                        onChange={(e) => {
                                            const updated = [...serialNumbers];
                                            updated[index] = e.target.value;
                                            setSerialNumbers(updated);
                                        }}
                                        placeholder={`Serial number ${index + 1}`}
                                        required
                                        className="!mb-0 flex-1"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Section: Category thumbnail (optional) */}
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 p-5">
                        <div className="flex items-center gap-2 mb-4">
                            <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                            </span>
                            <h4 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Category thumbnail <span className="font-normal normal-case text-slate-400 dark:text-slate-500">(optional)</span></h4>
                        </div>
                        <label className="block cursor-pointer">
                            <div className="flex flex-wrap items-center gap-4">
                                <div className="flex-1 min-w-[200px] rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900/50 p-6 text-center transition-colors hover:border-indigo-300 dark:hover:border-indigo-600 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                    <svg className="mx-auto w-10 h-10 text-slate-400 dark:text-slate-500 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                                    <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Click to upload image</span>
                                    <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Used as category thumbnail</p>
                                    <input type="file" accept="image/*" onChange={handleThumbnailChange} className="hidden" />
                                </div>
                                {categoryThumbnailPreview && (
                                    <div className="relative shrink-0">
                                        <img src={categoryThumbnailPreview} alt="Preview" className="w-24 h-24 object-cover rounded-xl border-2 border-slate-200 dark:border-slate-700 shadow-sm" />
                                        <button
                                            type="button"
                                            onClick={(e) => { e.preventDefault(); setCategoryThumbnail(null); setCategoryThumbnailPreview(null); }}
                                            className="absolute -top-1.5 -right-1.5 w-6 h-6 bg-rose-500 text-white rounded-full flex items-center justify-center text-sm hover:bg-rose-600 shadow-md"
                                        >
                                            ×
                                        </button>
                                    </div>
                                )}
                            </div>
                        </label>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                        <Button type="button" variant="ghost" onClick={() => { setIsModalOpen(false); setNewName(''); setNewCat(''); setQuantity(1); setSerialNumbers(['']); setCategoryThumbnail(null); setCategoryThumbnailPreview(null); }}>
                            Cancel
                        </Button>
                        <Button type="submit" className="min-w-[140px]">
                            {quantity > 1 ? `Add ${quantity} assets` : 'Add asset'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Bulk upload CSV modal */}
            <Modal isOpen={isBulkUploadOpen} onClose={() => { setIsBulkUploadOpen(false); setBulkUploadFile(null); if (bulkFileInputRef.current) bulkFileInputRef.current.value = ''; }} title="Bulk upload (CSV)" size="lg">
                <div className="space-y-6">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        Upload a CSV file with columns: <strong>Name</strong>, <strong>Category</strong>, <strong>SerialNumber</strong>, <strong>Description</strong>. First row must be the header.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                        <Button variant="secondary" onClick={downloadSampleCSV} icon={
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                        }>
                            Download sample CSV
                        </Button>
                        <span className="text-xs text-slate-500 dark:text-slate-400 sm:self-center">Use this format for your file.</span>
                    </div>
                    <div className="rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 p-6">
                        <input
                            ref={bulkFileInputRef}
                            type="file"
                            accept=".csv,text/csv"
                            onChange={(e) => setBulkUploadFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-sm text-slate-600 dark:text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-indigo-50 file:text-indigo-700 dark:file:bg-indigo-900/30 dark:file:text-indigo-400 hover:file:bg-indigo-100 dark:hover:file:bg-indigo-900/50"
                        />
                        {bulkUploadFile && (
                            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                                Selected: <strong>{bulkUploadFile.name}</strong>
                            </p>
                        )}
                    </div>
                    <div className="flex justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                        <Button variant="ghost" onClick={() => { setIsBulkUploadOpen(false); setBulkUploadFile(null); if (bulkFileInputRef.current) bulkFileInputRef.current.value = ''; }}>Cancel</Button>
                        <Button onClick={handleBulkUpload} disabled={!bulkUploadFile || bulkUploading}>
                            {bulkUploading ? 'Importing…' : 'Upload & import'}
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Edit Asset Modal */}
            <Modal isOpen={isEditModalOpen} onClose={closeEditModal} title="Edit Asset" size="lg">
                <form onSubmit={handleEditSubmit} className="space-y-5">
                    {/* Asset Info */}
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 p-5">
                        <div className="flex items-center gap-2 mb-4">
                            <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                            </span>
                            <h4 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Asset Details</h4>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input
                                label="Asset Name"
                                value={editName}
                                onChange={e => setEditName(e.target.value)}
                                required
                                placeholder="e.g. MacBook Pro 16 inch"
                                className="!mb-0"
                            />
                            <Input
                                label="Serial Number"
                                value={editSerialNumber}
                                onChange={e => setEditSerialNumber(e.target.value)}
                                required
                                placeholder="e.g. MBP-2024-001"
                                className="!mb-0"
                            />
                            <CategorySelect
                                label="Category"
                                value={editCategory}
                                onChange={setEditCategory}
                                existingCategories={existingCategories}
                                placeholder="Select or create category..."
                                required
                            />
                            <div>
                                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Status</label>
                                <Select
                                    value={editStatus}
                                    onChange={(e) => setEditStatus(e.target.value as Asset['status'])}
                                    className="mb-0"
                                    options={[
                                        { value: 'AVAILABLE', label: 'Available' },
                                        { value: 'IN_USE', label: 'In Use' },
                                        { value: 'DEPLOYED', label: 'Deployed' },
                                        { value: 'MAINTENANCE', label: 'Maintenance' }
                                    ]}
                                />
                            </div>
                            <div className="md:col-span-2">
                                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Description (Optional)</label>
                                <textarea
                                    value={editDescription}
                                    onChange={e => setEditDescription(e.target.value)}
                                    placeholder="Add notes about this asset..."
                                    rows={2}
                                    className="block w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white py-2.5 px-3 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Asset ID Info */}
                    {editingAsset && (
                        <div className="px-4 py-3 bg-slate-100 dark:bg-slate-800 rounded-lg">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Asset ID: <span className="font-mono text-slate-600 dark:text-slate-300">{editingAsset.id}</span>
                            </p>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                        <Button type="button" variant="ghost" onClick={closeEditModal}>Cancel</Button>
                        <Button type="submit" disabled={editSubmitting}>
                            {editSubmitting ? 'Saving…' : 'Save Changes'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Add More (Duplicate) Modal */}
            <Modal isOpen={isDuplicateModalOpen} onClose={closeDuplicateModal} title="Add More Assets" size="lg">
                {duplicateAsset && (
                    <form onSubmit={handleDuplicateSubmit} className="space-y-5">
                        {/* Asset Being Duplicated */}
                        <div className="rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-900/20 dark:to-teal-900/20 border border-emerald-100 dark:border-emerald-800/50 p-4">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 text-xl">
                                    {CATEGORY_ICONS[duplicateAsset.category] || CATEGORY_ICONS.Default}
                                </div>
                                <div>
                                    <h4 className="font-bold text-slate-900 dark:text-white">{duplicateAsset.name}</h4>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">{duplicateAsset.category}</p>
                                </div>
                            </div>
                        </div>

                        {/* Quantity & Serial Numbers */}
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 p-5">
                            <div className="flex items-center gap-2 mb-4">
                                <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400">
                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                                </span>
                                <h4 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Add More Units</h4>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-4">
                                <QuantityStepper
                                    label="Number of new assets"
                                    value={duplicateQuantity}
                                    onChange={setDuplicateQuantity}
                                    min={1}
                                    max={50}
                                />
                                <div className="flex items-end pb-1">
                                    <p className="text-sm text-slate-500 dark:text-slate-400">Enter unique serial number for each new asset.</p>
                                </div>
                            </div>
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                {duplicateSerialNumbers.map((serial, index) => (
                                    <div key={index} className="flex items-center gap-2">
                                        <span className="text-xs font-medium text-slate-400 dark:text-slate-500 w-8 shrink-0">#{index + 1}</span>
                                        <Input
                                            value={serial}
                                            onChange={(e) => {
                                                const updated = [...duplicateSerialNumbers];
                                                updated[index] = e.target.value;
                                                setDuplicateSerialNumbers(updated);
                                            }}
                                            placeholder={`Serial number ${index + 1}`}
                                            required
                                            className="!mb-0 flex-1"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>

                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            New assets will be created with status "Available" using the same name, category, and image as the original.
                        </p>

                        {/* Actions */}
                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                            <Button type="button" variant="ghost" onClick={closeDuplicateModal}>Cancel</Button>
                            <Button type="submit" disabled={duplicateSubmitting}>
                                {duplicateSubmitting ? 'Adding…' : `Add ${duplicateQuantity} Asset${duplicateQuantity > 1 ? 's' : ''}`}
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
};

// --- ADMIN DEPLOYMENTS ---
// Moved to ./components/AdminDeployments.tsx (imported at top of file)

// --- ADMIN USERS ---
const USER_CSV_SAMPLE = 'Name,Email,Role,Department,Phone\nJohn Doe,john@example.com,USER,Engineering,+1234567890\nJane Admin,jane@example.com,ADMIN,IT,+0987654321';

const AdminUsers: React.FC = () => {
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterRole, setFilterRole] = useState<string>('ALL');
    const [filterStatus, setFilterStatus] = useState<string>('ALL');
    const [addModalOpen, setAddModalOpen] = useState(false);
    const [csvModalOpen, setCsvModalOpen] = useState(false);
    const [csvFile, setCsvFile] = useState<File | null>(null);
    const [csvUploading, setCsvUploading] = useState(false);
    const [addName, setAddName] = useState('');
    const [addEmail, setAddEmail] = useState('');
    const [addRole, setAddRole] = useState<UserRole>(UserRole.USER);
    const [addDepartment, setAddDepartment] = useState('');
    const [addPhone, setAddPhone] = useState('');
    const [addPassword, setAddPassword] = useState('');
    const [addConfirmPassword, setAddConfirmPassword] = useState('');
    const [addShowPassword, setAddShowPassword] = useState(false);
    const [addSubmitting, setAddSubmitting] = useState(false);
    const csvInputRef = useRef<HTMLInputElement>(null);
    const { addToast } = useToast();

    useEffect(() => { api.getUsers().then(u => { setUsers(u); setLoading(false); }); }, []);

    const filteredUsers = useMemo(() => {
        let list = users;
        const q = search.trim().toLowerCase();
        if (q) {
            list = list.filter(u =>
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                (u.department ?? '').toLowerCase().includes(q) ||
                (u.phoneNumber ?? '').toLowerCase().includes(q)
            );
        }
        if (filterRole !== 'ALL') list = list.filter(u => u.role === filterRole);
        if (filterStatus === 'ACTIVE') list = list.filter(u => u.isActive);
        if (filterStatus === 'INACTIVE') list = list.filter(u => !u.isActive);
        return list;
    }, [users, search, filterRole, filterStatus]);

    const userKpis = useMemo(() => {
        const total = users.length;
        const active = users.filter(u => u.isActive).length;
        const inactive = users.filter(u => !u.isActive).length;
        const admins = users.filter(u => u.role === UserRole.ADMIN).length;
        return { total, active, inactive, admins };
    }, [users]);

    const hasActiveFilters = search.trim() !== '' || filterRole !== 'ALL' || filterStatus !== 'ALL';

    const clearFilters = () => {
        setSearch('');
        setFilterRole('ALL');
        setFilterStatus('ALL');
    };

    const handleRoleChange = async (userId: string, newRole: UserRole) => {
        try {
            const updated = await api.updateUserRole(userId, newRole);
            setUsers(prev => prev.map(u => u.id === userId ? updated : u));
            addToast('Role updated', 'success');
        } catch (e) { addToast((e as Error).message || 'Failed to update role', 'error'); }
    };

    const handleToggleActive = async (user: User) => {
        try {
            const updated = await api.updateUser(user.id, { isActive: !user.isActive });
            setUsers(prev => prev.map(u => u.id === user.id ? updated : u));
            addToast(updated.isActive ? 'User activated' : 'User deactivated', 'success');
        } catch (e) { addToast((e as Error).message || 'Failed to update', 'error'); }
    };

    const handleAddUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!addName.trim() || !addEmail.trim()) {
            addToast('Name and email are required', 'error');
            return;
        }
        if (addPassword.trim()) {
            if (addPassword.length < 6) {
                addToast('Password must be at least 6 characters', 'error');
                return;
            }
            if (addPassword !== addConfirmPassword) {
                addToast('Passwords do not match', 'error');
                return;
            }
        }
        setAddSubmitting(true);
        try {
            const newUser = await api.createUser({
                name: addName.trim(),
                email: addEmail.trim(),
                role: addRole,
                department: addDepartment.trim() || undefined,
                phoneNumber: addPhone.trim() || undefined
            }, addPassword.trim() || undefined);
            setUsers(prev => [...prev, newUser]);
            addToast('User added successfully', 'success');
            setAddModalOpen(false);
            setAddName(''); setAddEmail(''); setAddDepartment(''); setAddPhone('');
            setAddPassword(''); setAddConfirmPassword('');
            setAddRole(UserRole.USER);
        } catch (e) {
            addToast((e as Error).message || 'Failed to add user', 'error');
        } finally {
            setAddSubmitting(false);
        }
    };

    const closeAddModal = () => {
        setAddModalOpen(false);
        setAddName(''); setAddEmail(''); setAddDepartment(''); setAddPhone('');
        setAddPassword(''); setAddConfirmPassword('');
        setAddRole(UserRole.USER);
    };

    const handleDownloadSampleCsv = () => {
        const blob = new Blob([USER_CSV_SAMPLE], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'users_sample.csv';
        a.click();
        URL.revokeObjectURL(url);
        addToast('Sample CSV downloaded', 'success');
    };

    const handleCsvUpload = async () => {
        if (!csvFile) return;
        setCsvUploading(true);
        try {
            const text = await csvFile.text();
            const count = await api.importUsersFromCSV(text);
            const fresh = await api.getUsers();
            setUsers(fresh);
            addToast(`${count} user(s) imported`, 'success');
            setCsvModalOpen(false);
            setCsvFile(null);
            if (csvInputRef.current) csvInputRef.current.value = '';
        } catch (e) {
            addToast((e as Error).message || 'CSV import failed', 'error');
        } finally {
            setCsvUploading(false);
        }
    };

    if (loading) return <div className="max-w-7xl mx-auto py-8 px-4"><Skeleton className="h-64 w-full rounded-xl" /></div>;

    return (
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Users</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {filteredUsers.length} of {users.length} user{users.length !== 1 ? 's' : ''}
                        {hasActiveFilters && ' (filtered)'}
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => setCsvModalOpen(true)}>Upload CSV</Button>
                    <Button size="sm" onClick={() => setAddModalOpen(true)}>Add user</Button>
                </div>
            </div>

            {/* KPI Cards (Option B: Total, Active, Inactive, Admins) */}
            {users.length > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{userKpis.total}</p>
                                <p className="text-sm text-indigo-100 font-medium">Total Users</p>
                            </div>
                        </div>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{userKpis.active}</p>
                                <p className="text-sm text-emerald-100 font-medium">Active</p>
                            </div>
                        </div>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-500 to-slate-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{userKpis.inactive}</p>
                                <p className="text-sm text-slate-200 font-medium">Inactive</p>
                            </div>
                        </div>
                    </div>
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500 to-violet-600 p-5 text-white shadow-lg">
                        <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-white/10"></div>
                        <div className="relative flex items-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
                            </div>
                            <div>
                                <p className="text-3xl font-bold">{userKpis.admins}</p>
                                <p className="text-sm text-violet-100 font-medium">Admins</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Search & filters toolbar */}
            <div className="flex flex-col gap-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 px-4 py-4 sm:px-5 sm:py-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-5">
                    <div className="flex-1 min-w-0">
                        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Search</label>
                        <div className="relative">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500">
                                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                            </span>
                            <input
                                type="text"
                                placeholder="Name, email, department, phone…"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="block w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 dark:focus:border-indigo-400 transition-colors"
                            />
                        </div>
                    </div>
                    <div className="flex flex-wrap items-end gap-4 sm:gap-5">
                        <div className="w-full sm:w-auto sm:min-w-[160px]">
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Role</label>
                            <Select
                                value={filterRole}
                                onChange={(e) => setFilterRole(e.target.value)}
                                className="w-full text-sm rounded-lg"
                                options={[
                                    { value: 'ALL', label: 'All roles' },
                                    { value: UserRole.ADMIN, label: 'Admin' },
                                    { value: UserRole.USER, label: 'User' },
                                    { value: UserRole.GUARD, label: 'Guard' },
                                ]}
                            />
                        </div>
                        <div className="w-full sm:w-auto sm:min-w-[160px]">
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">Status</label>
                            <Select
                                value={filterStatus}
                                onChange={(e) => setFilterStatus(e.target.value)}
                                className="w-full text-sm rounded-lg"
                                options={[
                                    { value: 'ALL', label: 'All status' },
                                    { value: 'ACTIVE', label: 'Active' },
                                    { value: 'INACTIVE', label: 'Inactive' },
                                ]}
                            />
                        </div>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 underline-offset-2 hover:underline py-2"
                            >
                                Clear filters
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <Card className="p-0 overflow-hidden rounded-xl shadow-sm">
                {filteredUsers.length === 0 ? (
                    <div className="py-16 px-6 text-center">
                        <p className="text-slate-500 dark:text-slate-400 mb-2">
                            {users.length === 0 ? 'No users yet.' : 'No users match your search or filters.'}
                        </p>
                        {hasActiveFilters && <Button size="sm" variant="outline" onClick={clearFilters}>Clear filters</Button>}
                        {users.length === 0 && (
                            <Button size="sm" className="mt-2" onClick={() => setAddModalOpen(true)}>Add first user</Button>
                        )}
                    </div>
                ) : (
                    <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                        <thead className="bg-slate-50 dark:bg-slate-700/50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Name</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Email</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Role</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Department</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Status</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-500 uppercase">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-slate-800 divide-y divide-slate-200 dark:divide-slate-700">
                            {filteredUsers.map(u => (
                                <tr key={u.id}>
                                    <td className="px-6 py-4 font-medium text-slate-900 dark:text-white">{u.name}</td>
                                    <td className="px-6 py-4 text-slate-600 dark:text-slate-300">{u.email}</td>
                                    <td className="px-6 py-4">
                                        <Select
                                            value={u.role}
                                            onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                                            className="min-w-[120px] text-sm mb-0"
                                            options={[
                                                { value: UserRole.ADMIN, label: 'Admin' },
                                                { value: UserRole.USER, label: 'User' },
                                                { value: UserRole.GUARD, label: 'Guard' },
                                            ]}
                                        />
                                    </td>
                                    <td className="px-6 py-4 text-slate-600 dark:text-slate-300">{u.department ?? '—'}</td>
                                    <td className="px-6 py-4">
                                        <StatusBadge status={u.isActive ? 'APPROVED' : 'REJECTED'} />
                                    </td>
                                    <td className="px-6 py-4">
                                        <Button size="sm" variant="outline" onClick={() => handleToggleActive(u)}>
                                            {u.isActive ? 'Deactivate' : 'Activate'}
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Card>

            {/* Add user modal — modern layout with password & sections */}
            <Modal isOpen={addModalOpen} onClose={closeAddModal} title="Add user" size="lg">
                <form onSubmit={handleAddUser} className="space-y-0">
                    {/* Basic information */}
                    <div className="mb-6">
                        <div className="flex items-center gap-2 mb-4">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400">
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                            </div>
                            <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wider">Basic information</h4>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input label="Full name" value={addName} onChange={(e) => setAddName(e.target.value)} placeholder="e.g. Jane Smith" required />
                            <Input label="Email" type="email" value={addEmail} onChange={(e) => setAddEmail(e.target.value)} placeholder="jane@example.com" required />
                        </div>
                        <div className="mt-4">
                            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Role</label>
                            <Select value={addRole} onChange={(e) => setAddRole(e.target.value as UserRole)} className="w-full sm:max-w-[200px]" options={[
                                { value: UserRole.ADMIN, label: 'Admin' },
                                { value: UserRole.USER, label: 'User' },
                                { value: UserRole.GUARD, label: 'Guard' },
                            ]} />
                        </div>
                    </div>

                    {/* Security — password (optional) */}
                    <div className="mb-6 pt-6 border-t border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-2 mb-4">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400">
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                            </div>
                            <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wider">Security</h4>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-normal normal-case">(optional)</span>
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">Set a login password. Leave blank if the user will set it later or use SSO.</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Password</label>
                                <div className="relative">
                                    <input
                                        type={addShowPassword ? 'text' : 'password'}
                                        value={addPassword}
                                        onChange={(e) => setAddPassword(e.target.value)}
                                        placeholder="Min 6 characters"
                                        className="block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 py-2.5 px-4 pr-10"
                                    />
                                    <button type="button" onClick={() => setAddShowPassword(!addShowPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300" aria-label={addShowPassword ? 'Hide password' : 'Show password'}>
                                        {addShowPassword ? <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg> : <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Confirm password</label>
                                <input
                                    type={addShowPassword ? 'text' : 'password'}
                                    value={addConfirmPassword}
                                    onChange={(e) => setAddConfirmPassword(e.target.value)}
                                    placeholder="Repeat password"
                                    className="block w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 py-2.5 px-4"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Contact details */}
                    <div className="mb-6 pt-6 border-t border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-2 mb-4">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400">
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                            </div>
                            <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200 uppercase tracking-wider">Contact details</h4>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input label="Department" value={addDepartment} onChange={(e) => setAddDepartment(e.target.value)} placeholder="e.g. Engineering" />
                            <Input label="Phone" value={addPhone} onChange={(e) => setAddPhone(e.target.value)} placeholder="+1 234 567 8900" />
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-6 border-t border-slate-200 dark:border-slate-700">
                        <Button type="button" variant="ghost" onClick={closeAddModal}>Cancel</Button>
                        <Button type="submit" disabled={addSubmitting}>{addSubmitting ? 'Adding…' : 'Add user'}</Button>
                    </div>
                </form>
            </Modal>

            {/* CSV upload modal */}
            <Modal isOpen={csvModalOpen} onClose={() => { setCsvModalOpen(false); setCsvFile(null); if (csvInputRef.current) csvInputRef.current.value = ''; }} title="Upload users (CSV)">
                <div className="space-y-4">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        Upload a CSV with columns: <strong>Name, Email, Role, Department, Phone</strong>. Header row is optional. Duplicate emails are skipped.
                    </p>
                    <Button type="button" size="sm" variant="outline" onClick={handleDownloadSampleCsv}>Download sample CSV</Button>
                    <div>
                        <input
                            ref={csvInputRef}
                            type="file"
                            accept=".csv"
                            onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-indigo-50 dark:file:bg-indigo-900/30 file:text-indigo-700 dark:file:text-indigo-300"
                        />
                        {csvFile && <p className="mt-1 text-sm text-slate-500">{csvFile.name}</p>}
                    </div>
                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                        <Button variant="ghost" size="sm" onClick={() => { setCsvModalOpen(false); setCsvFile(null); if (csvInputRef.current) csvInputRef.current.value = ''; }}>Cancel</Button>
                        <Button size="sm" onClick={handleCsvUpload} disabled={!csvFile || csvUploading}>{csvUploading ? 'Importing…' : 'Upload & import'}</Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

// --- USER DASHBOARD ---
const UserDashboard: React.FC = () => {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();
    const [requests, setRequests] = useState<Request[]>([]);
    const [assets, setAssets] = useState<Asset[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
    const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
    const [purpose, setPurpose] = useState('');
    const [returnDate, setReturnDate] = useState('');
    const [cameraMode, setCameraMode] = useState<'scan' | 'request_evidence' | 'return_evidence' | 'override_evidence' | null>(null);
    const [selectedQR, setSelectedQR] = useState<string | null>(null);
    const [returnModalOpen, setReturnModalOpen] = useState(false);
    const [requestToReturn, setRequestToReturn] = useState<string | null>(null);
    const [isMissingItems, setIsMissingItems] = useState(false);
    const [missingItemsReport, setMissingItemsReport] = useState('');
    const [selectedHistoryItem, setSelectedHistoryItem] = useState<Request | null>(null);
    const [adminContact, setAdminContact] = useState('');
    
    // Cancellation State
    const [cancelModalOpen, setCancelModalOpen] = useState(false);
    const [requestToCancel, setRequestToCancel] = useState<string | null>(null);
    const [cancelNote, setCancelNote] = useState('');

    // Override (Help/Message) State
    const [overrideModalOpen, setOverrideModalOpen] = useState(false);
    const [requestForOverride, setRequestForOverride] = useState<Request | null>(null);
    const [overrideCategory, setOverrideCategory] = useState<'GUARD_OPERATIONAL' | 'PROCESS_EXCEPTION' | null>(null);
    const [overrideDetail, setOverrideDetail] = useState('');
    const [overrideProofFile, setOverrideProofFile] = useState<File | null>(null);
    const [overrideProofPreview, setOverrideProofPreview] = useState<string | null>(null);
    const [overrideSubmitting, setOverrideSubmitting] = useState(false);
    const overrideProofInputRef = useRef<HTMLInputElement>(null);

    const [returnEvidenceFile, setReturnEvidenceFile] = useState<File | null>(null);
    const [returnEvidencePreview, setReturnEvidencePreview] = useState<string | null>(null);

    const [requestEvidenceFile, setRequestEvidenceFile] = useState<File | null>(null);
    const [requestEvidencePreview, setRequestEvidencePreview] = useState<string | null>(null);

    const { addToast } = useToast();
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const assetsRef = useRef<Asset[]>([]);
    const selectedIdsRef = useRef<string[]>([]);
    const scanningRef = useRef(false);
    const lastDeployedWarnRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });

    useEffect(() => { assetsRef.current = assets; }, [assets]);
    useEffect(() => { selectedIdsRef.current = selectedAssetIds; }, [selectedAssetIds]);

    useEffect(() => { 
        if (user) {
            const init = async () => {
                const [reqs, assts, settings] = await Promise.all([
                    api.getRequests(), 
                    api.getAssets(),
                    api.getSystemSettings()
                ]);
                setRequests(reqs.filter(r => r.userId === user.id));
                setAssets(assts.filter(a => a.status === 'AVAILABLE'));
                setAdminContact(settings.adminContactNumber);
                setLoading(false);
            };
            init();
        }
    }, [user]);

    const stopCamera = () => {
        setCameraMode(null);
        scanningRef.current = false;
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) videoRef.current.srcObject = null;
    };

    const startCamera = async (mode: 'scan' | 'request_evidence' | 'return_evidence' | 'override_evidence') => {
        stopCamera();
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            streamRef.current = stream;
            setCameraMode(mode);
        } catch (err) { addToast("Camera access failed", "error"); }
    };

    useEffect(() => {
        if (cameraMode && videoRef.current && streamRef.current) {
            videoRef.current.srcObject = streamRef.current;
            if (cameraMode === 'scan') {
                scanningRef.current = true;
                requestAnimationFrame(tick);
            }
        }
    }, [cameraMode]);

    const capturePhoto = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState >= 2) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => {
                    if (blob) {
                        const file = new File([blob], `evidence-${Date.now()}.jpg`, { type: 'image/jpeg' });
                        if (cameraMode === 'return_evidence') {
                            setReturnEvidenceFile(file);
                            setReturnEvidencePreview(URL.createObjectURL(file));
                        } else if (cameraMode === 'request_evidence') {
                            setRequestEvidenceFile(file);
                            setRequestEvidencePreview(URL.createObjectURL(file));
                        } else if (cameraMode === 'override_evidence') {
                            setOverrideProofFile(file);
                            setOverrideProofPreview(URL.createObjectURL(file));
                        }
                        stopCamera();
                        addToast("Photo captured successfully!", "success");
                    }
                }, 'image/jpeg', 0.9);
            }
        }
    };

    const tick = () => {
        if (!scanningRef.current || !videoRef.current || !canvasRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
                const size = Math.min(video.videoWidth, video.videoHeight);
                canvas.width = size;
                canvas.height = size;
                ctx.drawImage(video, 0, 0, size, size);
                const imageData = ctx.getImageData(0, 0, size, size);
                const code = jsQR(imageData.data, imageData.width, imageData.height);
                if (code && code.data) {
                    let assetId: string | null = null;
                    let serialNumber: string | null = null;
                    try {
                        const parsed = JSON.parse(code.data);
                        if (parsed && (parsed.type === 'ASSET' || parsed.id)) {
                            assetId = parsed.id || null;
                            serialNumber = parsed.serialNumber || null;
                        }
                    } catch {
                        assetId = code.data;
                        serialNumber = code.data;
                    }
                    const foundAsset = assetsRef.current.find(a => (assetId && a.id === assetId) || (serialNumber && a.serialNumber === serialNumber));
                    if (foundAsset) {
                        if (foundAsset.status === 'DEPLOYED') {
                            const now = Date.now();
                            if (lastDeployedWarnRef.current.id !== foundAsset.id || now - lastDeployedWarnRef.current.time > 2500) {
                                lastDeployedWarnRef.current = { id: foundAsset.id, time: now };
                                addToast(`This asset is currently deployed and cannot be requested. Please scan an available asset.`, "warning");
                            }
                            return;
                        }
                        if (selectedIdsRef.current.includes(foundAsset.id)) return;
                        selectedIdsRef.current = [...selectedIdsRef.current, foundAsset.id];
                        setSelectedAssetIds(selectedIdsRef.current);
                        addToast(`Added: ${foundAsset.name}`, "success");
                    }
                }
            }
        }
        if (scanningRef.current) requestAnimationFrame(tick);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await api.createRequest(user!.id, selectedAssetIds, purpose, returnDate, requestEvidenceFile || undefined);
            addToast('Request submitted successfully', 'success');
            setIsModalOpen(false); 
            stopCamera(); 
            setSelectedAssetIds([]);
            setRequestEvidenceFile(null);
            setRequestEvidencePreview(null);
            const reqs = await api.getRequests(); 
            setRequests(reqs.filter(r => r.userId === user!.id));
        } catch (err: any) { addToast(err.message, 'error'); }
    };

    const handleReturnAsset = async () => {
        try {
            await api.submitAssetReturn(requestToReturn!, returnEvidenceFile || undefined, isMissingItems ? missingItemsReport : undefined);
            addToast("Return confirmed successfully", "success");
            setReturnModalOpen(false);
            setReturnEvidenceFile(null);
            setReturnEvidencePreview(null);
            setIsMissingItems(false);
            setMissingItemsReport('');
            const reqs = await api.getRequests(); setRequests(reqs.filter(r => r.userId === user!.id));
        } catch (err: any) { addToast(err.message, 'error'); }
    };

    const handleCancelRequest = async () => {
        if (!cancelNote.trim()) {
            addToast("Please provide a reason for cancellation", "error");
            return;
        }
        try {
            await api.cancelRequest(requestToCancel!, cancelNote);
            addToast("Request cancelled successfully", "success");
            setCancelModalOpen(false);
            setCancelNote('');
            setRequestToCancel(null);
            const reqs = await api.getRequests(); setRequests(reqs.filter(r => r.userId === user!.id));
        } catch (err: any) { addToast(err.message, 'error'); }
    };

    const getRequestDisplayStatus = (req: Request): string => {
        if (req.overrideStatus === 'PENDING') return 'OVERRIDE_REQUESTED';
        if (req.overrideStatus === 'APPROVED') return 'OVERRIDE_APPROVED';
        if (req.overrideStatus === 'REJECTED') return 'OVERRIDE_REJECTED';
        if (req.gateVerified) return 'GATE_VERIFIED';
        return req.status;
    };

    const openOverrideModal = (req: Request) => {
        setRequestForOverride(req);
        setOverrideCategory(null);
        setOverrideDetail('');
        setOverrideProofFile(null);
        setOverrideProofPreview(null);
        setOverrideModalOpen(true);
    };

    const closeOverrideModal = () => {
        if (cameraMode === 'override_evidence') stopCamera();
        setOverrideModalOpen(false);
        setRequestForOverride(null);
        setOverrideCategory(null);
        setOverrideDetail('');
        setOverrideProofFile(null);
        setOverrideProofPreview(null);
        if (overrideProofInputRef.current) overrideProofInputRef.current.value = '';
    };

    const handleOverrideSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!requestForOverride || !overrideCategory || !overrideDetail.trim()) {
            addToast('Please select a reason category and a specific reason', 'error');
            return;
        }
        const options = overrideCategory === 'GUARD_OPERATIONAL' ? OVERRIDE_REASON_OPTIONS.GUARD_OPERATIONAL : OVERRIDE_REASON_OPTIONS.PROCESS_EXCEPTION;
        const label = options.find(o => o.value === overrideDetail)?.label || overrideDetail;
        setOverrideSubmitting(true);
        try {
            await api.requestOverrideRequest(requestForOverride.id, overrideCategory, label, overrideProofFile || undefined);
            addToast('Override request submitted. Admin will review shortly.', 'success');
            closeOverrideModal();
            const reqs = await api.getRequests(); setRequests(reqs.filter(r => r.userId === user!.id));
        } catch (err: any) { addToast(err?.message || 'Failed to submit override request', 'error'); }
        finally { setOverrideSubmitting(false); }
    };

    const displayList = activeTab === 'active' 
        ? requests.filter(r => [RequestStatus.PENDING, RequestStatus.APPROVED, RequestStatus.CHECKED_OUT].includes(r.status))
        : requests.filter(r => [RequestStatus.REJECTED, RequestStatus.RETURNED, RequestStatus.CANCELLED].includes(r.status));

    const activeRequests = requests.filter(r => [RequestStatus.PENDING, RequestStatus.APPROVED, RequestStatus.CHECKED_OUT].includes(r.status));
    const pendingCount = requests.filter(r => r.status === RequestStatus.PENDING).length;

    const requestStats = useMemo(() => ({
        total: requests.length,
        pending: requests.filter(r => r.status === RequestStatus.PENDING).length,
        approved: requests.filter(r => r.status === RequestStatus.APPROVED).length,
        checkedOut: requests.filter(r => r.status === RequestStatus.CHECKED_OUT).length,
        returned: requests.filter(r => r.status === RequestStatus.RETURNED).length,
        rejected: requests.filter(r => r.status === RequestStatus.REJECTED).length,
        cancelled: requests.filter(r => r.status === RequestStatus.CANCELLED).length,
    }), [requests]);

    return (
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
            {/* Welcome + Profile */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                        Hi, {user?.name?.split(' ')[0] || 'there'}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Request equipment or view your requests below.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => navigate('/profile')}
                    className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors shrink-0"
                >
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                    Profile
                </button>
            </div>

            {/* Hero CTA — New Request (primary action) */}
            <Card className="overflow-hidden border-2 border-indigo-200 dark:border-indigo-800 bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-950/40 dark:to-slate-800/80 shadow-lg hover:shadow-xl transition-shadow">
                <div className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
                    <div className="flex-1">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Request equipment</h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            Select assets, add purpose and return date, then submit for approval.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsModalOpen(true)}
                        className="flex items-center justify-center gap-3 w-full sm:w-auto min-w-[200px] px-8 py-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-lg shadow-lg hover:shadow-indigo-500/30 transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
                    >
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20">
                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                        </span>
                        New Request
                    </button>
                </div>
            </Card>

            {/* Quick stats */}
            <div className="flex flex-wrap items-center gap-4 text-sm">
                <span className="text-slate-600 dark:text-slate-400">
                    <strong className="text-slate-900 dark:text-white">{activeRequests.length}</strong> active request{activeRequests.length !== 1 ? 's' : ''}
                </span>
                {pendingCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 font-medium">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                        {pendingCount} pending approval
                    </span>
                )}
                {adminContact && (
                    <span className="text-slate-500 dark:text-slate-500 ml-auto">
                        Need help? <a href={`tel:${adminContact}`} className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline">Contact admin</a>
                    </span>
                )}
            </div>

            {/* Your request summary */}
            <Card className="p-5 border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/30">
                <div className="flex items-center gap-2 mb-4">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400">
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
                    </div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">Your request summary</h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">How many requests you raised and their outcomes (all time).</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
                    <div className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 p-3 text-center">
                        <div className="text-xl font-bold text-slate-900 dark:text-white">{requestStats.total}</div>
                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">Total</div>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 p-3 text-center">
                        <div className="text-xl font-bold text-amber-600 dark:text-amber-400">{requestStats.pending}</div>
                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">Pending</div>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 p-3 text-center">
                        <div className="text-xl font-bold text-blue-600 dark:text-blue-400">{requestStats.approved}</div>
                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">Approved</div>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 p-3 text-center">
                        <div className="text-xl font-bold text-indigo-600 dark:text-indigo-400">{requestStats.checkedOut}</div>
                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">Checked out</div>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 p-3 text-center">
                        <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{requestStats.returned}</div>
                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">Returned</div>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 p-3 text-center">
                        <div className="text-xl font-bold text-rose-600 dark:text-rose-400">{requestStats.rejected}</div>
                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">Rejected</div>
                    </div>
                    <div className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 p-3 text-center">
                        <div className="text-xl font-bold text-slate-600 dark:text-slate-400">{requestStats.cancelled}</div>
                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">Cancelled</div>
                    </div>
                </div>
            </Card>

            {/* Tabs + list */}
            <div>
                <div className="flex items-center gap-2 mb-4">
                    <button
                        onClick={() => setActiveTab('active')}
                        className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 'active' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
                    >
                        Active
                    </button>
                    <button
                        onClick={() => setActiveTab('history')}
                        className={`px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 'history' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
                    >
                        History
                    </button>
                </div>
                <div className="space-y-4">
                {displayList.map(req => (
                    <Card key={req.id}>
                        <div className="flex justify-between items-start">
                            <div className="cursor-pointer group flex-1 mr-4" onClick={() => setSelectedHistoryItem(req)}>
                                <div className="font-bold text-slate-800 dark:text-white group-hover:text-indigo-600 transition-colors">{req.items.map(i => i.name).join(', ')}</div>
                                <div className="text-xs text-slate-500 mt-1">Requested: {new Date(req.requestDate).toLocaleDateString()}</div>
                                
                                {req.status === RequestStatus.PENDING && (
                                    <div className="mt-3 inline-flex items-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
                                        <div className="h-2 w-2 rounded-full bg-slate-400 animate-pulse"></div>
                                        <div className="flex items-center gap-3">
                                            <div>
                                                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Pending Admin Approval</p>
                                                <p className="text-[10px] text-slate-500 dark:text-slate-400">Request is waiting for review.</p>
                                            </div>
                                            {adminContact && (
                                                <a href={`tel:${adminContact}`} onClick={(e) => e.stopPropagation()} className="p-1.5 bg-white dark:bg-slate-700 rounded-full text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/50 border border-slate-200 dark:border-slate-600 transition-colors shadow-sm" title="Call Admin">
                                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {req.status === RequestStatus.APPROVED && !req.gateVerified && (
                                    <div className="mt-3 inline-flex items-center gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                                        <div className="h-2 w-2 rounded-full bg-amber-500 animate-pulse"></div>
                                        <div>
                                            <p className="text-xs font-bold text-amber-700 dark:text-amber-400">Admin Approved</p>
                                            <p className="text-[10px] text-amber-600 dark:text-amber-500">Pending Guard Verification. Show QR Code at Gate.</p>
                                        </div>
                                    </div>
                                )}

                                {(req.gateVerified || req.status === RequestStatus.CHECKED_OUT) && req.status !== RequestStatus.RETURNED && !req.overrideStatus && (
                                    <div className="mt-3 inline-flex items-center gap-2 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2">
                                        <div className="h-2 w-2 rounded-full bg-emerald-500"></div>
                                        <div>
                                            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Active & Verified</p>
                                            <p className="text-[10px] text-emerald-600 dark:text-emerald-500">Gate passed successfully. Return by due date.</p>
                                        </div>
                                    </div>
                                )}
                                {req.overrideStatus === 'PENDING' && (
                                    <div className="mt-3 inline-flex items-center gap-2 bg-violet-50 dark:bg-violet-900/20 border border-violet-200 dark:border-violet-800 rounded-lg px-3 py-2">
                                        <div className="h-2 w-2 rounded-full bg-violet-500 animate-pulse"></div>
                                        <div>
                                            <p className="text-xs font-bold text-violet-700 dark:text-violet-400">Override Requested</p>
                                            <p className="text-[10px] text-violet-600 dark:text-violet-500">Admin will review. You will be notified.</p>
                                        </div>
                                    </div>
                                )}
                                {req.overrideStatus === 'APPROVED' && (
                                    <div className="mt-3 inline-flex items-center gap-2 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2">
                                        <div className="h-2 w-2 rounded-full bg-emerald-500"></div>
                                        <div>
                                            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Exit approved by Admin</p>
                                            <p className="text-[10px] text-emerald-600 dark:text-emerald-500">You may exit with the assets.</p>
                                        </div>
                                    </div>
                                )}
                                {req.overrideStatus === 'REJECTED' && (
                                    <div className="mt-3 inline-flex items-center gap-2 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2">
                                        <div className="h-2 w-2 rounded-full bg-rose-500"></div>
                                        <div>
                                            <p className="text-xs font-bold text-rose-700 dark:text-rose-400">Override Rejected</p>
                                            <p className="text-[10px] text-rose-600 dark:text-rose-500">Please wait or contact admin.</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-col items-end gap-2 shrink-0">
                                <StatusBadge status={getRequestDisplayStatus(req)} />
                                {req.gatePassCode && <Button size="sm" variant="outline" onClick={() => setSelectedQR(req.gatePassCode!)}>View Pass</Button>}
                                <div className="flex gap-2 flex-wrap justify-end">
                                    {(req.status === RequestStatus.APPROVED || req.status === RequestStatus.CHECKED_OUT) && !req.overrideStatus && (
                                        <Button size="sm" variant="outline" className="text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-900/20 border-violet-200" onClick={(e) => { e.stopPropagation(); openOverrideModal(req); }} title="Help / Request override">
                                            <svg className="w-4 h-4 mr-1 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                            Help / Message
                                        </Button>
                                    )}
                                    {req.status === RequestStatus.PENDING && (
                                        <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20" onClick={() => { setRequestToCancel(req.id); setCancelModalOpen(true); }}>Cancel Request</Button>
                                    )}
                                    {req.gateVerified && (
                                        <Button size="sm" variant="success" onClick={() => { setRequestToReturn(req.id); setReturnModalOpen(true); }}>Confirm Return</Button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </Card>
                ))}
                {displayList.length === 0 && (
                    <Card className="py-16 px-6 text-center">
                        <p className="text-slate-500 dark:text-slate-400 font-medium mb-2">
                            {activeTab === 'active' ? 'No active requests.' : 'No requests in history.'}
                        </p>
                        <p className="text-sm text-slate-400 dark:text-slate-500 mb-6">
                            {activeTab === 'active' ? 'Start by creating a new request.' : 'Completed and cancelled requests will appear here.'}
                        </p>
                        <Button size="sm" onClick={() => setIsModalOpen(true)} className="min-w-[180px]">
                            New Request
                        </Button>
                    </Card>
                )}
                </div>
            </div>

            {/* Return Modal */}
            <Modal isOpen={returnModalOpen} onClose={() => { setReturnModalOpen(false); stopCamera(); }} title="Return asset">
                <div className="space-y-5">
                    <canvas ref={canvasRef} className="hidden" />
                    <div>
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Capture an image as evidence</p>
                        <div className="bg-indigo-50 dark:bg-indigo-900/30 p-4 rounded-xl text-xs text-indigo-700 dark:text-indigo-300">
                            Take a clear photo of all assets being returned for verification.
                        </div>
                    </div>
                    {returnEvidencePreview ? (
                        <div className="relative rounded-2xl overflow-hidden border-2 border-indigo-400 group aspect-video">
                            <img src={returnEvidencePreview} className="w-full h-full object-cover" alt="Captured Evidence" />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Button size="sm" variant="secondary" onClick={() => { setReturnEvidencePreview(null); startCamera('return_evidence'); }}>Retake Photo</Button>
                            </div>
                        </div>
                    ) : cameraMode === 'return_evidence' ? (
                        <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border-2 border-indigo-600 shadow-xl">
                            <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
                            <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-2">
                                <Button type="button" variant="success" size="sm" onClick={capturePhoto}>Capture Proof Now</Button>
                                <Button type="button" variant="ghost" className="text-white" size="sm" onClick={stopCamera}>Cancel</Button>
                            </div>
                        </div>
                    ) : (
                        <Button variant="outline" className="w-full h-32 border-dashed flex flex-col gap-3 group hover:border-indigo-500" onClick={() => startCamera('return_evidence')}>
                            <span className="text-3xl grayscale group-hover:grayscale-0 transition-all">📸</span>
                            <span className="font-bold text-slate-500 group-hover:text-indigo-600">Click to Open Camera</span>
                        </Button>
                    )}

                    <div className="pt-2">
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Missing items (if any)</p>
                        <label className="flex items-center gap-3 cursor-pointer select-none">
                            <input type="checkbox" className="w-5 h-5 rounded text-indigo-600 border-slate-300" checked={isMissingItems} onChange={e => setIsMissingItems(e.target.checked)} />
                            <span className="font-medium text-sm text-slate-700 dark:text-slate-300">Items missing or damaged?</span>
                        </label>
                        {isMissingItems && (
                            <textarea 
                                className="w-full mt-3 border border-rose-200 dark:border-rose-900 rounded-xl p-3 bg-rose-50/30 dark:bg-rose-900/10 text-sm focus:ring-rose-500 transition-all placeholder-slate-500" 
                                rows={3}
                                placeholder="Describe missing items or damage details..." 
                                value={missingItemsReport} 
                                onChange={e => setMissingItemsReport(e.target.value)} 
                            />
                        )}
                    </div>
                    <Button onClick={handleReturnAsset} className="w-full py-4 text-lg" variant="success" disabled={!returnEvidencePreview || (isMissingItems && !missingItemsReport.trim())}>Submit return</Button>
                </div>
            </Modal>

            {/* Cancellation Modal */}
            <Modal isOpen={cancelModalOpen} onClose={() => { setCancelModalOpen(false); setCancelNote(''); }} title="Cancel Asset Request">
                <div className="space-y-4">
                    <div className="bg-rose-50 dark:bg-rose-900/20 p-4 rounded-xl text-xs text-rose-700 dark:text-rose-300 border border-rose-100 dark:border-rose-800">
                        <p className="font-bold mb-1">Warning</p>
                        Are you sure you want to cancel this request? This action cannot be undone.
                    </div>
                    <div className="space-y-2">
                        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Reason for cancellation <span className="text-rose-500">*</span></label>
                        <textarea 
                            className="w-full border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-white dark:bg-slate-900 text-sm focus:ring-indigo-500 transition-all" 
                            rows={4}
                            placeholder="Please provide a reason for cancelling this request..." 
                            value={cancelNote} 
                            onChange={e => setCancelNote(e.target.value)} 
                            required
                        />
                    </div>
                    <div className="flex gap-3 pt-2">
                        <Button variant="ghost" className="flex-1" onClick={() => { setCancelModalOpen(false); setCancelNote(''); }}>Don't Cancel</Button>
                        <Button variant="danger" className="flex-1" onClick={handleCancelRequest} disabled={!cancelNote.trim()}>Confirm Cancellation</Button>
                    </div>
                </div>
            </Modal>

            {/* Override Request (Help / Message) Modal */}
            <Modal isOpen={overrideModalOpen} onClose={closeOverrideModal} title="Request Override" size="lg">
                {requestForOverride && (
                    <form onSubmit={handleOverrideSubmit} className="space-y-6">
                        <div className="rounded-2xl bg-gradient-to-br from-violet-50 to-indigo-50 dark:from-violet-950/30 dark:to-indigo-950/30 border border-violet-100 dark:border-violet-800/50 p-4">
                            <p className="text-sm text-slate-700 dark:text-slate-300">
                                Facing a guard or process issue? Request an admin override. Select a reason below and optionally add a photo as proof.
                            </p>
                        </div>

                        <div>
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Select reason type</p>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <label className={`rounded-2xl border-2 p-4 cursor-pointer transition-all ${overrideCategory === 'GUARD_OPERATIONAL' ? 'border-violet-500 bg-violet-50 dark:bg-violet-900/20 dark:border-violet-500 shadow-md' : 'border-slate-200 dark:border-slate-700 hover:border-violet-300 dark:hover:border-violet-600 bg-white dark:bg-slate-800/50'}`}>
                                    <div className="flex items-start gap-3">
                                        <input type="radio" name="overrideCategory" checked={overrideCategory === 'GUARD_OPERATIONAL'} onChange={() => setOverrideCategory('GUARD_OPERATIONAL')} className="mt-1 h-4 w-4 text-violet-600 border-slate-300 focus:ring-violet-500" />
                                        <div>
                                            <span className="font-semibold text-slate-900 dark:text-white block">Guard or site issue</span>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Guard away, device down, login issue, power outage</p>
                                        </div>
                                    </div>
                                    {overrideCategory === 'GUARD_OPERATIONAL' && (
                                        <div className="mt-4 pl-7 space-y-2.5 border-t border-violet-100 dark:border-violet-800/50 pt-3">
                                            {OVERRIDE_REASON_OPTIONS.GUARD_OPERATIONAL.map(opt => (
                                                <label key={opt.value} className="flex items-center gap-2 cursor-pointer group">
                                                    <input type="radio" name="overrideDetail" value={opt.value} checked={overrideDetail === opt.value} onChange={() => setOverrideDetail(opt.value)} className="h-3.5 w-3.5 text-violet-600 border-slate-300 focus:ring-violet-500" />
                                                    <span className="text-sm text-slate-700 dark:text-slate-300 group-hover:text-violet-600 dark:group-hover:text-violet-400">{opt.label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                </label>
                                <label className={`rounded-2xl border-2 p-4 cursor-pointer transition-all ${overrideCategory === 'PROCESS_EXCEPTION' ? 'border-violet-500 bg-violet-50 dark:bg-violet-900/20 dark:border-violet-500 shadow-md' : 'border-slate-200 dark:border-slate-700 hover:border-violet-300 dark:hover:border-violet-600 bg-white dark:bg-slate-800/50'}`}>
                                    <div className="flex items-start gap-3">
                                        <input type="radio" name="overrideCategory" checked={overrideCategory === 'PROCESS_EXCEPTION'} onChange={() => setOverrideCategory('PROCESS_EXCEPTION')} className="mt-1 h-4 w-4 text-violet-600 border-slate-300 focus:ring-violet-500" />
                                        <div>
                                            <span className="font-semibold text-slate-900 dark:text-white block">Urgent / process exception</span>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Immediate exit, policy confusion, verification mismatch</p>
                                        </div>
                                    </div>
                                    {overrideCategory === 'PROCESS_EXCEPTION' && (
                                        <div className="mt-4 pl-7 space-y-2.5 border-t border-violet-100 dark:border-violet-800/50 pt-3">
                                            {OVERRIDE_REASON_OPTIONS.PROCESS_EXCEPTION.map(opt => (
                                                <label key={opt.value} className="flex items-center gap-2 cursor-pointer group">
                                                    <input type="radio" name="overrideDetail" value={opt.value} checked={overrideDetail === opt.value} onChange={() => setOverrideDetail(opt.value)} className="h-3.5 w-3.5 text-violet-600 border-slate-300 focus:ring-violet-500" />
                                                    <span className="text-sm text-slate-700 dark:text-slate-300 group-hover:text-violet-600 dark:group-hover:text-violet-400">{opt.label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                </label>
                            </div>
                        </div>

                        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 p-4">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Proof (optional)</p>
                            {overrideProofPreview ? (
                                <div className="flex flex-wrap items-start gap-3">
                                    <div className="relative rounded-xl overflow-hidden border-2 border-violet-200 dark:border-violet-700 shadow-inner">
                                        <img src={overrideProofPreview} alt="Proof" className="h-28 w-28 object-cover" />
                                        <button type="button" onClick={() => { setOverrideProofFile(null); setOverrideProofPreview(null); if (cameraMode === 'override_evidence') stopCamera(); overrideProofInputRef.current && (overrideProofInputRef.current.value = ''); }} className="absolute top-1 right-1 h-6 w-6 rounded-full bg-rose-500 text-white text-sm flex items-center justify-center hover:bg-rose-600 shadow">×</button>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 self-center">Photo attached. You can remove or replace.</p>
                                </div>
                            ) : cameraMode === 'override_evidence' ? (
                                <div className="space-y-3">
                                    <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border-2 border-violet-500">
                                        <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
                                        <canvas ref={canvasRef} className="hidden" />
                                    </div>
                                    <div className="flex gap-2">
                                        <Button type="button" variant="success" size="sm" onClick={capturePhoto}>Capture photo</Button>
                                        <Button type="button" variant="ghost" size="sm" onClick={() => { stopCamera(); }}>Cancel</Button>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex flex-wrap gap-3">
                                    <input ref={overrideProofInputRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) { setOverrideProofFile(f); setOverrideProofPreview(URL.createObjectURL(f)); } }} />
                                    <Button type="button" size="sm" variant="outline" className="inline-flex items-center gap-2" onClick={() => startCamera('override_evidence')}>
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /></svg>
                                        Take photo
                                    </Button>
                                    <Button type="button" size="sm" variant="outline" className="inline-flex items-center gap-2" onClick={() => overrideProofInputRef.current?.click()}>
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m0-5v8a2 2 0 002 2h4a2 2 0 002-2V3a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                        Upload photo
                                    </Button>
                                </div>
                            )}
                        </div>

                        <div className="flex gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                            <Button type="button" variant="ghost" className="flex-1" onClick={closeOverrideModal}>Cancel</Button>
                            <Button type="submit" className="flex-1 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white shadow-lg disabled:opacity-50" disabled={!overrideCategory || !overrideDetail.trim() || overrideSubmitting}>
                                {overrideSubmitting ? 'Submitting…' : 'Submit override request'}
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* Details Modal */}
            <Modal isOpen={!!selectedHistoryItem} onClose={() => setSelectedHistoryItem(null)} title="Request Details">
                {selectedHistoryItem && (
                    <div className="space-y-4 text-sm">
                        <div className="flex justify-between items-start">
                             <div>
                                 <p className="text-xs text-slate-500 font-bold uppercase tracking-wider mb-1">Purpose</p>
                                 <p className="text-slate-800 dark:text-white font-medium">{selectedHistoryItem.purpose}</p>
                             </div>
                             <StatusBadge status={getRequestDisplayStatus(selectedHistoryItem)} />
                        </div>
                        
                        {/* Detail Modal Status Message */}
                        {selectedHistoryItem.status === RequestStatus.PENDING && (
                            <div className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-xl flex gap-3 items-start">
                                <span className="text-xl">⏳</span>
                                <div>
                                    <p className="font-bold text-slate-800 dark:text-slate-300">Pending Admin Review</p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">This request is waiting for approval from an administrator.</p>
                                    {adminContact && (
                                        <a href={`tel:${adminContact}`} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
                                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                                            Call Admin
                                        </a>
                                    )}
                                </div>
                            </div>
                        )}
                        {selectedHistoryItem.status === RequestStatus.CANCELLED && (
                            <div className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-xl flex gap-3 items-start">
                                <span className="text-xl">🚫</span>
                                <div>
                                    <p className="font-bold text-slate-800 dark:text-slate-300">Request Cancelled</p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">You cancelled this request on {new Date(selectedHistoryItem.cancelledAt!).toLocaleDateString()}.</p>
                                    {selectedHistoryItem.cancellationNote && (
                                        <p className="text-xs italic text-slate-500 mt-2">Note: {selectedHistoryItem.cancellationNote}</p>
                                    )}
                                </div>
                            </div>
                        )}
                        {selectedHistoryItem.status === RequestStatus.APPROVED && !selectedHistoryItem.gateVerified && (
                            <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 p-3 rounded-xl flex gap-3 items-start">
                                <span className="text-xl">👮‍♂️</span>
                                <div>
                                    <p className="font-bold text-amber-800 dark:text-amber-300">Guard Verification Required</p>
                                    <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">This request is approved by Admin. Please present the Gate Pass QR Code to security to leave the premises.</p>
                                </div>
                            </div>
                        )}
                        {selectedHistoryItem.overrideStatus === 'PENDING' && (
                            <div className="bg-violet-50 dark:bg-violet-900/30 border border-violet-200 dark:border-violet-800 p-3 rounded-xl flex gap-3 items-start">
                                <span className="text-xl">📩</span>
                                <div>
                                    <p className="font-bold text-violet-800 dark:text-violet-300">Override Requested</p>
                                    <p className="text-xs text-violet-700 dark:text-violet-400 mt-1">Admin will review your override request. You will be notified.</p>
                                </div>
                            </div>
                        )}
                        {selectedHistoryItem.overrideStatus === 'APPROVED' && (
                            <div className="bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 p-3 rounded-xl flex gap-3 items-start">
                                <span className="text-xl">✅</span>
                                <div>
                                    <p className="font-bold text-emerald-800 dark:text-emerald-300">Exit approved by Admin</p>
                                    <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">You may exit with the assets. {selectedHistoryItem.overrideReviewedAt && <>Approved at {new Date(selectedHistoryItem.overrideReviewedAt).toLocaleString()}.</>}</p>
                                </div>
                            </div>
                        )}
                        {selectedHistoryItem.overrideStatus === 'REJECTED' && (
                            <div className="bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 p-3 rounded-xl flex gap-3 items-start">
                                <span className="text-xl">❌</span>
                                <div>
                                    <p className="font-bold text-rose-800 dark:text-rose-300">Override Rejected</p>
                                    <p className="text-xs text-rose-700 dark:text-rose-400 mt-1">Please wait or contact admin. {selectedHistoryItem.overrideRejectionReason && <>Reason: {selectedHistoryItem.overrideRejectionReason}</>}</p>
                                </div>
                            </div>
                        )}
                        {(selectedHistoryItem.gateVerified || selectedHistoryItem.status === RequestStatus.CHECKED_OUT) && selectedHistoryItem.status !== RequestStatus.RETURNED && !selectedHistoryItem.overrideStatus && (
                            <div className="bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 p-3 rounded-xl flex gap-3 items-start">
                                <span className="text-xl">✅</span>
                                <div>
                                    <p className="font-bold text-emerald-800 dark:text-emerald-300">Verified & Active</p>
                                    <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">Assets successfully checked out. Verification logged.</p>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
                            <div>
                                <p className="text-xs text-slate-500 font-bold uppercase">Requested</p>
                                <p>{new Date(selectedHistoryItem.requestDate).toLocaleDateString()}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 font-bold uppercase">Planned Return</p>
                                <p>{new Date(selectedHistoryItem.returnDate).toLocaleDateString()}</p>
                            </div>
                        </div>
                        {selectedHistoryItem.missingItemsReport && (
                            <div className="bg-rose-50 p-3 text-rose-800 rounded-xl border border-rose-100">
                                <p className="font-bold mb-1 text-xs uppercase tracking-widest">⚠️ Missing/Damaged Report</p>
                                <p className="font-medium">{selectedHistoryItem.missingItemsReport}</p>
                            </div>
                        )}
                        <div>
                             <p className="text-xs text-slate-500 font-bold uppercase mb-2">Requested Items</p>
                             <ul className="space-y-2">
                                 {selectedHistoryItem.items.map(i => (
                                     <li key={i.id} className="flex justify-between items-center bg-white dark:bg-slate-700 p-2 rounded-lg border border-slate-100 dark:border-slate-600">
                                         <span className="font-bold">{i.name}</span>
                                         <span className="font-mono text-[10px] text-slate-400">{i.serialNumber}</span>
                                     </li>
                                 ))}
                             </ul>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal isOpen={isModalOpen} onClose={() => { setIsModalOpen(false); stopCamera(); }} title="Request Asset Checkout">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <Button type="button" variant="secondary" onClick={() => startCamera('scan')} className="w-full h-12" icon={<span>📸</span>}>Scan Asset QR Code</Button>
                    <canvas ref={canvasRef} className="hidden" />
                    {cameraMode === 'scan' && (
                        <div className="relative rounded-2xl overflow-hidden bg-black aspect-square max-w-[280px] mx-auto border-4 border-indigo-500">
                            <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
                            <div className="absolute inset-0 border-2 border-indigo-400/50 m-12 pointer-events-none animate-pulse"></div>
                        </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                        {selectedAssetIds.map(id => (
                            <span key={id} className="bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300 px-3 py-1 text-xs rounded-full font-bold flex items-center gap-1">
                                {assets.find(a => a.id === id)?.name}
                                <button type="button" onClick={() => setSelectedAssetIds(prev => prev.filter(p => p !== id))}>×</button>
                            </span>
                        ))}
                    </div>

                    <div className="border-t border-slate-100 dark:border-slate-700 pt-4">
                        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Checkout Evidence Photo</label>
                        {requestEvidencePreview ? (
                            <div className="relative rounded-2xl overflow-hidden border-2 border-indigo-400 group aspect-video">
                                <img src={requestEvidencePreview} className="w-full h-full object-cover" alt="Captured Request Evidence" />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                    <Button size="sm" variant="secondary" onClick={() => { setRequestEvidencePreview(null); setRequestEvidenceFile(null); startCamera('request_evidence'); }}>Retake Photo</Button>
                                </div>
                            </div>
                        ) : cameraMode === 'request_evidence' ? (
                            <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border-2 border-indigo-600 shadow-xl">
                                <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
                                <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-2">
                                    <Button type="button" variant="success" size="sm" onClick={capturePhoto}>Capture Now</Button>
                                    <Button type="button" variant="ghost" className="text-white" size="sm" onClick={stopCamera}>Cancel</Button>
                                </div>
                            </div>
                        ) : (
                            <Button variant="outline" className="w-full py-6 border-dashed flex flex-col gap-2 group hover:border-indigo-500 transition-all" type="button" onClick={() => startCamera('request_evidence')}>
                                <span className="text-2xl group-hover:scale-110 transition-transform">📸</span>
                                <span className="text-xs font-bold text-slate-500 group-hover:text-indigo-600">Add Evidence Photo</span>
                            </Button>
                        )}
                    </div>

                    <Input label="Purpose of Use" value={purpose} onChange={e => setPurpose(e.target.value)} placeholder="e.g. Presentation at Client Office" required />
                    <Input label="Return Expectation Date" type="date" value={returnDate} onChange={e => setReturnDate(e.target.value)} required />
                    <Button type="submit" className="w-full py-4 shadow-lg" disabled={selectedAssetIds.length === 0}>Submit IT Request</Button>
                </form>
            </Modal>

            <Modal isOpen={!!selectedQR} onClose={() => setSelectedQR(null)} title="Gate Pass QR Code">
                <div className="flex flex-col items-center gap-6 py-4">
                    <div className="bg-white p-4 rounded-3xl shadow-xl border border-slate-100">
                        <QRCodeCanvas value={selectedQR!} size={200} level="H" />
                    </div>
                    <div className="text-center">
                        <p className="font-mono text-2xl font-black text-slate-900 dark:text-white tracking-widest">{selectedQR}</p>
                        <p className="text-xs text-slate-500 mt-2 font-bold uppercase tracking-tighter">Present this at the security gate</p>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

// --- GUARD DASHBOARD ---
const isToday = (d: Date) => d.toDateString() === new Date().toDateString();

const GuardDashboard: React.FC = () => {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();
    const [request, setRequest] = useState<Request | null>(null);
    const [recentActivities, setRecentActivities] = useState<Request[]>([]);
    const [verificationQueue, setVerificationQueue] = useState<Request[]>([]);
    const [verifiedTodayCount, setVerifiedTodayCount] = useState(0);
    const [isScanning, setIsScanning] = useState(false);
    const [selectedHistoryItem, setSelectedHistoryItem] = useState<Request | null>(null);
    const [enlargedImage, setEnlargedImage] = useState<string | null>(null);
    const [manualCode, setManualCode] = useState('');
    const [scanModalOpen, setScanModalOpen] = useState(false);
    const { addToast } = useToast();
    
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const scanningRef = useRef(false);

    const fetchData = async () => {
        const allRequests = await api.getRequests();
        const verified = allRequests
            .filter(r => r.gateVerified)
            .sort((a, b) => new Date(b.gateVerifiedAt!).getTime() - new Date(a.gateVerifiedAt!).getTime())
            .slice(0, 5);
        setRecentActivities(verified);

        const queue = allRequests
            .filter(r => r.status === RequestStatus.APPROVED && !r.gateVerified)
            .sort((a, b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime());
        setVerificationQueue(queue);

        const todayCount = allRequests.filter(r => r.gateVerified && r.gateVerifiedAt && isToday(new Date(r.gateVerifiedAt))).length;
        setVerifiedTodayCount(todayCount);
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 30000);
        return () => clearInterval(interval);
    }, []);

    const stopScanner = () => {
        scanningRef.current = false;
        if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
        setIsScanning(false);
    };

    const startScanner = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            streamRef.current = stream;
            setIsScanning(true);
        } catch (err) { addToast("Camera failed", "error"); }
    };

    useEffect(() => {
        if (isScanning && videoRef.current) {
            videoRef.current.srcObject = streamRef.current;
            scanningRef.current = true;
            requestAnimationFrame(tick);
        }
    }, [isScanning]);

    const handleManualCheck = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!manualCode.trim()) return;
        
        const allRequests = await api.getRequests();
        const found = allRequests.find(r => r.gatePassCode === manualCode.trim() || r.id === manualCode.trim());
        if (found) {
            setRequest(found);
            setManualCode('');
            stopScanner();
        } else {
            addToast("Gate Pass not found.", "error");
        }
    };

    const tick = async () => {
        if (!scanningRef.current || !videoRef.current || !canvasRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
                const size = Math.min(video.videoWidth, video.videoHeight);
                canvas.width = size; canvas.height = size;
                ctx.drawImage(video, 0, 0, size, size);
                const imageData = ctx.getImageData(0, 0, size, size);
                const code = jsQR(imageData.data, imageData.width, imageData.height);
                if (code) {
                    const allRequests = await api.getRequests();
                    const found = allRequests.find(r => r.gatePassCode === code.data || r.id === code.data);
                    if (found) { 
                        setRequest(found); 
                        stopScanner(); 
                        if ('vibrate' in navigator) navigator.vibrate(100);
                    }
                }
            }
        }
        if (scanningRef.current) requestAnimationFrame(tick);
    };

    const handleVerify = async (reqId?: string) => {
        const idToVerify = reqId || request?.id;
        if (!idToVerify) return;
        
        try {
            await api.verifyGatePass(idToVerify, user!.id, "Verified at gate");
            addToast("Gate Pass Verified", "success");
            if (request && request.id === idToVerify) {
                const reqs = await api.getRequests(); 
                const updated = reqs.find(r => r.id === idToVerify)!;
                setRequest(updated);
                setRequest(null);
                setScanModalOpen(false);
            }
            fetchData();
        } catch (err: any) { addToast(err.message, "error"); }
    };

    const closeScanModal = () => {
        setScanModalOpen(false);
        stopScanner();
        setRequest(null);
    };

    return (
        <div className="max-w-3xl mx-auto py-6 px-4 sm:px-6 lg:px-8 space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Gate Verification</h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Overview and recent gate logs. Use Scan Gate Pass to verify exit.</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" onClick={() => setScanModalOpen(true)} className="inline-flex items-center gap-2">
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                        Scan Gate Pass
                    </Button>
                    <button type="button" onClick={() => navigate('/profile')} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                        Profile
                    </button>
                </div>
            </div>

            {/* KPI row — always visible */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="flex flex-col min-h-[100px] p-4 border-l-4 border-l-amber-500 bg-amber-50/30 dark:bg-amber-900/10 dark:border-amber-600">
                    <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Pending verification</div>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">{verificationQueue.length}</div>
                    <p className="mt-auto pt-2 text-xs text-slate-500 dark:text-slate-400">Awaiting at gate</p>
                </Card>
                <Card className="flex flex-col min-h-[100px] p-4 border-l-4 border-l-emerald-500 bg-emerald-50/30 dark:bg-emerald-900/10 dark:border-emerald-600">
                    <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Verified today</div>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">{verifiedTodayCount}</div>
                    <p className="mt-auto pt-2 text-xs text-slate-500 dark:text-slate-400">Exits cleared</p>
                </Card>
                <Card className="flex flex-col min-h-[100px] p-4 border-l-4 border-l-indigo-500 bg-indigo-50/30 dark:bg-indigo-900/10 dark:border-indigo-600">
                    <div className="text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">Recent logs</div>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">{recentActivities.length}</div>
                    <p className="mt-auto pt-2 text-xs text-slate-500 dark:text-slate-400">Last 5 verified</p>
                </Card>
            </div>

            {/* Verification queue */}
            {verificationQueue.length > 0 && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400">
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            </span>
                            Pending at gate
                        </h2>
                        <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/30 px-2.5 py-1 rounded-lg">{verificationQueue.length} waiting</span>
                    </div>
                    <div className="space-y-3">
                        {verificationQueue.map(item => (
                            <Card key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-4 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors">
                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center font-bold text-slate-600 dark:text-slate-300 text-sm shrink-0">{item.user.name.charAt(0)}</div>
                                    <div className="min-w-0">
                                        <div className="font-semibold text-slate-900 dark:text-white truncate">{item.user.name}</div>
                                        <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                            <span className="truncate">{item.user.department}</span>
                                            <span className="font-mono text-indigo-600 dark:text-indigo-400">{item.gatePassCode}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex gap-2 shrink-0">
                                    <Button size="sm" variant="outline" className="text-xs font-semibold" onClick={() => setSelectedHistoryItem(item)}>View proof</Button>
                                    <Button size="sm" variant="success" className="text-xs font-semibold" onClick={() => handleVerify(item.id)}>Allow exit</Button>
                                </div>
                            </Card>
                        ))}
                    </div>
                </div>
            )}

            {/* Recent gate logs — always visible; scan flow is in modal */}
            <div className="space-y-4">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400">
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
                        </span>
                        Recent gate logs
                    </h2>
                    {recentActivities.length === 0 ? (
                        <Card className="py-10 text-center border border-dashed border-slate-200 dark:border-slate-700">
                            <p className="text-sm text-slate-500 dark:text-slate-400">No verification logs yet.</p>
                        </Card>
                    ) : (
                        <div className="space-y-2">
                            {recentActivities.map(activity => (
                                <Card key={activity.id} className="p-4 flex items-center justify-between border border-slate-200 dark:border-slate-700 hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                                    <div className="flex items-center gap-3 overflow-hidden">
                                        <div className={`w-9 h-9 rounded-lg flex items-center justify-center font-semibold text-sm shrink-0 ${activity.overrideStatus === 'APPROVED' ? 'bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-400' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400'}`}>{activity.user.name.charAt(0)}</div>
                                        <div className="min-w-0">
                                            <div className="font-medium text-slate-900 dark:text-white text-sm truncate">{activity.user.name}</div>
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                {activity.overrideStatus === 'APPROVED' ? (
                                                    <>
                                                        <span className="text-violet-600 dark:text-violet-400 font-semibold">Exit approved by Admin</span>
                                                        <span>·</span>
                                                        <span className="truncate max-w-[180px]" title={activity.overrideReasonDetail}>{activity.overrideReasonDetail || 'Override'}</span>
                                                        <span>·</span>
                                                    </>
                                                ) : (
                                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Verified</span>
                                                )}
                                                <span>{new Date(activity.gateVerifiedAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <Button size="sm" variant="ghost" className="text-xs font-semibold shrink-0" onClick={() => setSelectedHistoryItem(activity)}>Details</Button>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>

            {/* Scan Gate Pass modal — scanner, manual entry, pass details, verify/reset */}
            <Modal isOpen={scanModalOpen} onClose={closeScanModal} title="Scan Gate Pass" size="lg">
                {request ? (
                    <div className="space-y-6">
                        <div className="grid grid-cols-2 gap-4 border-b border-slate-100 dark:border-slate-700 pb-5">
                            <div>
                                <div className="text-[10px] text-slate-400 uppercase font-black tracking-widest mb-1">Employee</div>
                                <div className="font-black text-slate-900 dark:text-white uppercase leading-tight text-lg">{request.user.name}</div>
                                <div className="text-[10px] font-bold text-indigo-600 uppercase mt-0.5 tracking-tighter">{request.user.department}</div>
                            </div>
                            <div className="text-right">
                                <div className="text-[10px] text-slate-400 uppercase font-black tracking-widest mb-1">Gate Pass Code</div>
                                <div className="font-mono text-xl font-black text-indigo-600 dark:text-indigo-400 tracking-tighter">{request.gatePassCode}</div>
                                <div className="mt-1"><StatusBadge status={request.overrideStatus === 'PENDING' ? 'OVERRIDE_REQUESTED' : request.overrideStatus === 'APPROVED' ? 'OVERRIDE_APPROVED' : request.overrideStatus === 'REJECTED' ? 'OVERRIDE_REJECTED' : request.gateVerified ? 'GATE_VERIFIED' : request.status} /></div>
                            </div>
                        </div>
                        {request.overrideStatus === 'APPROVED' && (
                            <div className="bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4">
                                <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">Exit approved by Admin</p>
                                <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">Reason: {request.overrideReasonDetail || request.overrideReasonCategory || 'Override'}</p>
                                {request.overrideReviewedAt && <p className="text-xs text-emerald-600 dark:text-emerald-500 mt-1">At: {new Date(request.overrideReviewedAt).toLocaleString()}</p>}
                            </div>
                        )}
                        <div className="space-y-2">
                            <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Authorized items</h4>
                            <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                                {request.items.map(item => (
                                    <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex justify-between items-center gap-4">
                                        <div className="flex flex-col">
                                            <span className="font-black text-slate-800 dark:text-slate-200 uppercase text-xs">{item.name}</span>
                                            <span className="text-[9px] font-bold text-slate-400 uppercase mt-0.5">{item.category}</span>
                                        </div>
                                        <span className="font-mono text-indigo-500 text-[10px] font-bold bg-white dark:bg-slate-800 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700">{item.serialNumber}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="flex gap-3 pt-2">
                            <Button variant="outline" className="flex-1" onClick={() => { setRequest(null); startScanner(); }}>Reset & scan again</Button>
                            {!request.gateVerified && (
                                <Button variant="success" className="flex-1" onClick={() => handleVerify()}>Allow exit</Button>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-6">
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Camera</span>
                                {isScanning ? (
                                    <Button size="sm" variant="outline" onClick={stopScanner}>Stop camera</Button>
                                ) : (
                                    <Button size="sm" variant="primary" onClick={startScanner}>Start camera</Button>
                                )}
                            </div>
                            <div className="relative aspect-square max-h-[320px] w-full mx-auto rounded-2xl overflow-hidden bg-slate-900 border-2 border-slate-200 dark:border-slate-700">
                                {isScanning ? (
                                    <>
                                        <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
                                        <canvas ref={canvasRef} className="hidden" />
                                    </>
                                ) : (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 p-4 text-center">
                                        <svg className="h-14 w-14 mb-2 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                                        <span className="text-sm font-medium">Start camera to scan QR</span>
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="border-t border-slate-100 dark:border-slate-700 pt-5">
                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Or enter gate pass code</label>
                            <form onSubmit={handleManualCheck} className="flex gap-2">
                                <Input
                                    value={manualCode}
                                    onChange={(e) => setManualCode(e.target.value)}
                                    placeholder="Gate pass code or ID"
                                    className="flex-1"
                                />
                                <Button type="submit" variant="primary">Check</Button>
                            </form>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Detailed Verification Proof Modal */}
            <Modal isOpen={!!selectedHistoryItem} onClose={() => setSelectedHistoryItem(null)} title="Gate Verification Proof">
                {selectedHistoryItem && (
                    <div className="space-y-6 max-h-[75vh] overflow-y-auto pr-1 scrollbar-hide">
                        <div className="grid grid-cols-2 gap-4 border-b border-slate-100 dark:border-slate-700 pb-5">
                            <div>
                                <div className="text-[10px] text-slate-400 uppercase font-black tracking-widest mb-1">Employee Info</div>
                                <div className="font-black text-slate-900 dark:text-white uppercase leading-tight text-lg">{selectedHistoryItem.user.name}</div>
                                <div className="text-[10px] font-bold text-indigo-600 uppercase mt-0.5 tracking-tighter">{selectedHistoryItem.user.department}</div>
                            </div>
                            <div className="text-right">
                                <div className="text-[10px] text-slate-400 uppercase font-black tracking-widest mb-1">Gate Pass Code</div>
                                <div className="font-mono text-xl font-black text-indigo-600 dark:text-indigo-400 tracking-tighter">{selectedHistoryItem.gatePassCode}</div>
                                <div className="mt-1"><StatusBadge status={selectedHistoryItem.overrideStatus === 'APPROVED' ? 'OVERRIDE_APPROVED' : selectedHistoryItem.gateVerified ? 'GATE_VERIFIED' : selectedHistoryItem.status} /></div>
                            </div>
                        </div>
                        {selectedHistoryItem.overrideStatus === 'APPROVED' && (
                            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 p-4">
                                <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">Exit approved by Admin</p>
                                <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">Reason: {selectedHistoryItem.overrideReasonDetail || selectedHistoryItem.overrideReasonCategory || 'Override'}</p>
                                {selectedHistoryItem.overrideReviewedAt && <p className="text-xs text-emerald-600 dark:text-emerald-500 mt-1">At: {new Date(selectedHistoryItem.overrideReviewedAt).toLocaleString()}</p>}
                            </div>
                        )}

                        <div>
                            <div className="flex justify-between items-center mb-4">
                                <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Evidence Visuals</h4>
                                <span className="text-[8px] bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded text-slate-500 uppercase font-bold">Inspect for match</span>
                            </div>
                            <div className="grid grid-cols-2 gap-6">
                                <div className="space-y-2.5">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5 px-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span> Request Photo
                                    </span>
                                    {selectedHistoryItem.evidenceUrl ? (
                                        <div className="relative group cursor-zoom-in overflow-hidden rounded-3xl border-2 border-slate-100 dark:border-slate-700 aspect-square shadow-sm transition-all hover:shadow-lg" onClick={() => setEnlargedImage(selectedHistoryItem.evidenceUrl!)}>
                                            <img src={selectedHistoryItem.evidenceUrl} className="w-full h-full object-cover grayscale-[0.1] transition-transform duration-500 group-hover:scale-110" alt="Request Visual" />
                                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1">
                                                <span className="bg-white/90 text-slate-900 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest shadow-xl">Enlarge</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="aspect-square bg-slate-50 dark:bg-slate-800 rounded-3xl flex flex-col items-center justify-center text-slate-300 text-[10px] font-black uppercase tracking-widest border-2 border-dashed border-slate-200 dark:border-slate-700">No Image Provided</div>
                                    )}
                                </div>
                                <div className="space-y-2.5">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500 flex items-center gap-1.5 px-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Return Photo
                                    </span>
                                    {selectedHistoryItem.returnEvidenceUrl ? (
                                        <div className="relative group cursor-zoom-in overflow-hidden rounded-3xl border-2 border-emerald-400 aspect-square shadow-md transition-all hover:shadow-lg" onClick={() => setEnlargedImage(selectedHistoryItem.returnEvidenceUrl!)}>
                                            <img src={selectedHistoryItem.returnEvidenceUrl} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" alt="Return Proof" />
                                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                <span className="bg-emerald-500 text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest shadow-xl border border-emerald-400">Match Photo</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="aspect-square bg-slate-50 dark:bg-slate-800/40 rounded-3xl flex flex-col items-center justify-center text-slate-400 text-[10px] font-black uppercase tracking-widest border-2 border-dashed border-slate-200 dark:border-slate-700 p-4 text-center leading-tight">Return proof not yet captured</div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3">
                             <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-1">Authorized List</h4>
                             <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                                 {selectedHistoryItem.items.map(item => (
                                     <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex justify-between items-center gap-4">
                                         <div className="flex flex-col">
                                             <span className="font-black text-slate-800 dark:text-slate-200 uppercase text-xs">{item.name}</span>
                                             <span className="text-[9px] font-bold text-slate-400 uppercase mt-0.5">{item.category}</span>
                                         </div>
                                         <span className="font-mono text-indigo-500 text-[10px] font-bold bg-white dark:bg-slate-800 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm">{item.serialNumber}</span>
                                     </div>
                                 ))}
                             </div>
                        </div>

                        {selectedHistoryItem.missingItemsReport && (
                            <div className="bg-rose-50 dark:bg-rose-900/20 p-5 rounded-2xl border-2 border-rose-100 dark:border-rose-900/40 animate-pulse">
                                <p className="text-[10px] font-black uppercase text-rose-500 tracking-widest mb-1.5 flex items-center gap-1.5">
                                    <span className="text-sm">⚠️</span> DISCREPANCY REPORTED
                                </p>
                                <p className="text-rose-700 dark:text-rose-300 font-bold text-sm leading-snug">"{selectedHistoryItem.missingItemsReport}"</p>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-900/10 border border-indigo-100 dark:border-indigo-900/30 text-center">
                            <div>
                                <div className="text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">Entry Date</div>
                                <div className="font-black text-slate-800 dark:text-white text-xs">{new Date(selectedHistoryItem.requestDate).toLocaleDateString()}</div>
                            </div>
                            <div>
                                <div className="text-[9px] font-black text-slate-400 uppercase mb-1 tracking-widest">Planned Return</div>
                                <div className="font-black text-slate-800 dark:text-white text-xs">{new Date(selectedHistoryItem.returnDate).toLocaleDateString()}</div>
                            </div>
                        </div>

                        {!selectedHistoryItem.gateVerified && (
                             <Button onClick={() => handleVerify(selectedHistoryItem.id)} className="w-full py-4 text-lg font-black uppercase tracking-widest rounded-2xl shadow-xl shadow-emerald-100" variant="success">Final Approve Exit ✅</Button>
                        )}
                    </div>
                )}
            </Modal>

            {/* Global Photo Zoom for Guard */}
            {enlargedImage && (
                <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 bg-slate-900/98 backdrop-blur-xl animate-fade-in" onClick={() => setEnlargedImage(null)}>
                    <div className="max-w-5xl w-full relative group">
                        <img src={enlargedImage} className="w-full max-h-[85vh] object-contain rounded-3xl shadow-[0_0_50px_rgba(0,0,0,0.5)] border-4 border-white/5 transition-all duration-300" alt="Enlarged Visual" onClick={(e) => e.stopPropagation()} />
                        <button className="absolute -top-14 right-0 text-white bg-white/10 hover:bg-white/30 rounded-full p-4 transition-all hover:rotate-90 duration-300" onClick={() => setEnlargedImage(null)}>
                            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                    </div>
                    <div className="mt-8 px-10 py-3 bg-indigo-600 rounded-full text-white text-xs font-black uppercase tracking-widest shadow-2xl animate-bounce-short">Evidence Verification View</div>
                </div>
            )}

            <style>{`
                @keyframes bounce-short {
                    0%, 100% { transform: translateY(0); }
                    50% { transform: translateY(-5px); }
                }
                .animate-bounce-short { animation: bounce-short 2s infinite ease-in-out; }
                .scrollbar-hide::-webkit-scrollbar { display: none; }
                .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
            `}</style>
        </div>
    );
};

// --- APP ---
const ProtectedRoute: React.FC<{ children: React.ReactNode; roles?: UserRole[] }> = ({ children, roles }) => {
    const { user, isLoading } = useContext(AuthContext);
    if (isLoading) return <div className="min-h-screen flex items-center justify-center dark:bg-slate-900"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div></div>;
    if (!user) return <Navigate to="/login" replace />;
    if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
    return <>{children}</>;
};

const App: React.FC = () => {
    return (
        <ThemeProvider>
            <ToastProvider>
                <AuthProvider>
                    <HashRouter>
                        <GlobalLoadingBar />
                        <AdminChatBotGate>
                        <div className="min-h-screen bg-slate-50 dark:bg-slate-900 transition-colors duration-200">
                            <Routes>
                                <Route path="/login" element={<Login />} />
                                <Route path="/admin" element={<ProtectedRoute roles={[UserRole.ADMIN]}><><Navbar /><AdminDashboard /></></ProtectedRoute>} />
                                <Route path="/admin/approvals" element={<ProtectedRoute roles={[UserRole.ADMIN]}><><Navbar /><AdminApprovals /></></ProtectedRoute>} />
                                <Route path="/admin/returns" element={<ProtectedRoute roles={[UserRole.ADMIN]}><><Navbar /><AdminReturns /></></ProtectedRoute>} />
                                <Route path="/admin/inventory" element={<ProtectedRoute roles={[UserRole.ADMIN]}><><Navbar /><AdminInventory /></></ProtectedRoute>} />
                                <Route path="/admin/deployments" element={<ProtectedRoute roles={[UserRole.ADMIN]}><><Navbar /><AdminDeployments /></></ProtectedRoute>} />
                                <Route path="/admin/users" element={<ProtectedRoute roles={[UserRole.ADMIN]}><><Navbar /><AdminUsers /></></ProtectedRoute>} />
                                <Route path="/user" element={<ProtectedRoute roles={[UserRole.USER]}><><Navbar /><UserDashboard /></></ProtectedRoute>} />
                                <Route path="/guard" element={<ProtectedRoute roles={[UserRole.GUARD]}><><Navbar /><GuardDashboard /></></ProtectedRoute>} />
                                <Route path="/profile" element={<ProtectedRoute><><Navbar /><UserProfile /></></ProtectedRoute>} />
                                <Route path="/" element={<ProtectedRoute><Navigate to="/login" replace /></ProtectedRoute>} />
                            </Routes>
                        </div>
                        </AdminChatBotGate>
                    </HashRouter>
                </AuthProvider>
            </ToastProvider>
        </ThemeProvider>
    );
};

export default App;
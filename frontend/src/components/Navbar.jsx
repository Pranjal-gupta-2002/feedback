import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStaffAuth } from '../context/useStaffAuth';
import { APP_CONFIG, ROUTES, SEARCH_CONFIG, STAFF_CONFIG } from '../constants';

export default function Navbar({ onSearch, searchQuery }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const navigate = useNavigate();
  const { isAuthenticated, logout } = useStaffAuth();

  useEffect(() => {
    function handleClickOutside(e) {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="fixed top-3 sm:top-4 inset-x-0 mx-auto max-w-5xl w-[calc(100%-1.5rem)] sm:w-[calc(100%-2.5rem)] z-50">
      <div className="bg-white/95 backdrop-blur-xl border border-purple-200/90 shadow-[0_8px_30px_rgba(81,34,254,0.08)] rounded-full px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 transition-all">
        
        {/* Logo (Directs to Feed) */}
        <button 
          type="button"
          onClick={() => navigate(ROUTES.HOME)}
          className="flex items-center gap-2.5 select-none text-left focus:outline-none pl-1 group cursor-pointer"
        >
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden shrink-0 bg-[#5122fe] shadow-xs group-hover:scale-105 transition-transform">
            <img
              src={APP_CONFIG.logoUrl}
              alt={APP_CONFIG.fullName}
              className="w-full h-full object-cover scale-[1.04]"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-headline font-bold text-sm sm:text-base text-slate-900 tracking-tight">
              {APP_CONFIG.namePrimary} <span className="text-[#5122fe] font-extrabold">{APP_CONFIG.nameAccent}</span>
            </span>
            {APP_CONFIG.tagline && (
              <span className="text-[10px] font-bold text-[#5122fe] bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
                {APP_CONFIG.tagline}
              </span>
            )}
          </div>
        </button>

        {/* Right Action Area: Search & Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          
          {/* Reviews Search Input */}
          <div className="relative">
            {searchOpen ? (
              <div className="flex items-center relative animate-in fade-in zoom-in-95 duration-150">
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => onSearch?.(e.target.value)}
                  placeholder={SEARCH_CONFIG.navbarPlaceholder}
                  onBlur={() => !searchQuery && setSearchOpen(false)}
                  className="w-44 sm:w-64 h-8 pl-8 pr-8 rounded-full bg-purple-50/80 border border-purple-200 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-[#5122fe] transition-all placeholder:text-purple-300 font-medium"
                />
                <span className="material-symbols-outlined absolute left-2.5 text-purple-400 text-[15px] pointer-events-none select-none">
                  search
                </span>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onSearch?.('');
                    setSearchOpen(false);
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onSearch?.('');
                    setSearchOpen(false);
                  }}
                  className="absolute right-1 w-7 h-7 flex items-center justify-center text-purple-400 hover:text-purple-700 cursor-pointer z-30 rounded-full hover:bg-purple-100 transition-colors"
                  title="Clear search"
                >
                  <span className="material-symbols-outlined text-[15px] pointer-events-none select-none">close</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-50/80 hover:bg-purple-100/70 border border-purple-200/70 text-purple-900/70 hover:text-purple-950 transition-colors cursor-pointer text-xs font-semibold"
                title={SEARCH_CONFIG.navbarPlaceholder}
              >
                <span className="material-symbols-outlined text-[16px] text-[#5122fe]">search</span>
                <span className="hidden sm:inline">{SEARCH_CONFIG.navbarPlaceholder}</span>
              </button>
            )}
          </div>

          {/* Profile Button (FC Logo) with Sign Out menu when staff is active */}
          <div className="relative" ref={profileRef}>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                className={`w-8 h-8 rounded-full overflow-hidden shrink-0 bg-[#5122fe] shadow-xs border transition-all cursor-pointer select-none ${
                  profileOpen
                    ? 'border-[#5122fe] ring-2 ring-[#5122fe]/25'
                    : 'border-purple-300/60 hover:border-[#5122fe]'
                }`}
                title="Staff Moderator menu"
              >
                <img
                  src={APP_CONFIG.profileLogoUrl}
                  alt={APP_CONFIG.fullName}
                  className="w-full h-full object-cover scale-[1.04]"
                />
              </button>
            ) : (
              <div
                className="w-8 h-8 rounded-full overflow-hidden shrink-0 bg-[#5122fe] shadow-xs border border-purple-300/40 select-none"
                title={APP_CONFIG.fullName}
              >
                <img
                  src={APP_CONFIG.profileLogoUrl}
                  alt={APP_CONFIG.fullName}
                  className="w-full h-full object-cover scale-[1.04]"
                />
              </div>
            )}

            {isAuthenticated && profileOpen && (
              <div className="absolute right-0 mt-2.5 w-48 p-1.5 bg-white rounded-2xl border border-purple-200 shadow-xl shadow-purple-500/15 z-50 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3 py-2 border-b border-purple-100 mb-1">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span className="text-xs font-bold text-purple-950">{STAFF_CONFIG.activeLabel}</span>
                  </div>
                  <p className="text-[10px] text-purple-900/50 mt-0.5">{STAFF_CONFIG.sessionSubtitle}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    logout();
                    navigate(ROUTES.HOME);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">lock</span>
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>

        </div>

      </div>
    </header>
  );
}

import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES, STAFF_CONFIG } from '../constants';

export default function StaffToolbar({ pendingCount = 0 }) {
  const location = useLocation();
  const navigate = useNavigate();

  const isModeration = location.pathname.startsWith(ROUTES.MODERATION);
  const isAnalytics = location.pathname.startsWith(ROUTES.ANALYTICS);
  const isFeed = !isModeration && !isAnalytics;

  const tabClass = (active) =>
    `h-9 sm:h-8.5 px-2.5 sm:px-3.5 rounded-xl text-[11px] sm:text-xs font-bold leading-none transition-all inline-flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-gradient-to-r from-[#5122fe] to-[#7b4eff] text-white shadow-sm shadow-[#5122fe]/30'
        : 'text-purple-900/75 hover:text-purple-950 hover:bg-purple-50'
    }`;

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2 pb-1 flex justify-start">
      <div className="w-full sm:w-fit bg-white/95 backdrop-blur-md p-1.5 rounded-2xl border border-purple-200/90 shadow-[0_4px_18px_rgba(81,34,254,0.08)] flex flex-col sm:flex-row sm:items-center gap-1.5">
        {/* Staff Portal Label */}
        <div className="hidden sm:inline-flex items-center gap-2 px-2.5 h-8.5 rounded-xl bg-purple-50/80 text-purple-950 shrink-0">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#5122fe] opacity-55" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#5122fe]" />
          </span>
          <span className="text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap">
            {STAFF_CONFIG.portalLabel}
          </span>
        </div>

        <span className="hidden sm:block h-5 w-px bg-purple-200/80 mx-0.5 shrink-0" />

        {/* Unified Navigation Tabs */}
        <nav className="grid grid-cols-3 sm:inline-flex items-center gap-1" aria-label="Staff navigation">
          <button
            type="button"
            onClick={() => navigate(ROUTES.MODERATION)}
            className={tabClass(isModeration)}
          >
            <span className="material-symbols-outlined text-[15px] leading-none">admin_panel_settings</span>
            <span>Admin</span>
            {pendingCount > 0 && (
              <span
                className={`min-w-[17px] h-[17px] px-1 inline-flex items-center justify-center rounded-full text-[9px] font-bold leading-none ${
                  isModeration ? 'bg-white/25 text-white' : 'bg-purple-100 text-[#5122fe]'
                }`}
              >
                {pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate(ROUTES.ANALYTICS)}
            className={tabClass(isAnalytics)}
          >
            <span className="material-symbols-outlined text-[15px] leading-none">insights</span>
            <span>Analytics</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(ROUTES.HOME)}
            className={tabClass(isFeed)}
          >
            <span className="material-symbols-outlined text-[15px] leading-none">storefront</span>
            <span className="hidden sm:inline">Public Feed</span>
            <span className="sm:hidden">Feed</span>
          </button>
        </nav>
      </div>
    </div>
  );
}

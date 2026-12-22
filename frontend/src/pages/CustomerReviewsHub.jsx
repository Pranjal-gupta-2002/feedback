import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../api/client';
import SubmitReview from './SubmitReview';
import CustomDropdown from '../components/CustomDropdown';
import { useDebounce } from '../hooks/useDebounce';
import { PAGINATION, REVIEW_LIMITS, SEARCH_CONFIG, UI_TEXT } from '../constants';

const PAGE_SIZE = PAGINATION.feedPageSize;

export default function CustomerReviewsHub({ showToast, searchQuery = '', onSearch }) {
  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const sentinelRef = useRef(null);
  const [selectedRating, setSelectedRating] = useState(null);
  const [sortBy, setSortBy] = useState('recent');
  const [photosOnly, setPhotosOnly] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [lightbox, setLightbox] = useState(null);
  const [writeModalOpen, setWriteModalOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const handleClearSearch = () => {
    setLocalSearch('');
    onSearch?.('');
  };

  const handleSelectRating = (nextRating) => {
    setLoading(true);
    setSelectedRating(nextRating);
  };

  const handleSortChange = (nextSort) => {
    setLoading(true);
    setSortBy(nextSort);
  };

  const handleTogglePhotosOnly = (nextVal) => {
    setLoading(true);
    setPhotosOnly(nextVal);
  };

  const handleResetAllFilters = () => {
    setLoading(true);
    setSelectedRating(null);
    setPhotosOnly(false);
    handleClearSearch();
  };

  const effectiveSearch = searchQuery || localSearch;
  const debouncedSearch = useDebounce(effectiveSearch, SEARCH_CONFIG.debounceMs);

  // 1. Fetch aggregate review summary
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sum = await api.getReviewsSummary();
        if (!cancelled) setSummary(sum);
      } catch (err) {
        console.error('Failed to load review summary:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  // 2. Fetch reviews list whenever rating, sort, photosOnly, or search changes (debounced)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const revs = await api.getReviews({
          status: 'approved',
          rating: selectedRating || undefined,
          photosOnly: photosOnly || undefined,
          sort: sortBy,
          search: debouncedSearch || undefined,
          limit: PAGE_SIZE,
          offset: 0
        });
        if (cancelled) return;
        const items = revs || [];
        setReviews(items);
        setHasMore(items.length >= PAGE_SIZE);
      } catch (err) {
        console.error(err);
        if (!cancelled) showToast?.('Error loading customer feedback', 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedRating, sortBy, photosOnly, debouncedSearch, refreshTick, showToast]);

  // Load next batch of reviews (Infinite Scroll)
  const loadMoreReviews = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;
    try {
      setLoadingMore(true);
      const currentOffset = reviews.length;
      const nextBatch = await api.getReviews({
        status: 'approved',
        rating: selectedRating || undefined,
        photosOnly: photosOnly || undefined,
        sort: sortBy,
        search: debouncedSearch || undefined,
        limit: PAGE_SIZE,
        offset: currentOffset
      });

      if (!nextBatch || nextBatch.length === 0) {
        setHasMore(false);
      } else {
        setReviews(prev => {
          const existingIds = new Set(prev.map(r => r.id));
          const filteredNew = nextBatch.filter(r => !existingIds.has(r.id));
          return [...prev, ...filteredNew];
        });
        if (nextBatch.length < PAGE_SIZE) {
          setHasMore(false);
        }
      }
    } catch (err) {
      console.error('Failed to load more reviews:', err);
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, hasMore, reviews.length, selectedRating, photosOnly, sortBy, debouncedSearch]);

  // IntersectionObserver on sentinel for infinite scroll
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading || loadingMore) return;

    let lastTriggerTime = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first.isIntersecting) {
          const now = Date.now();
          if (now - lastTriggerTime > 300) {
            lastTriggerTime = now;
            loadMoreReviews();
          }
        }
      },
      { rootMargin: '300px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, loadMoreReviews]);

  // Keyboard support for photo lightbox
  useEffect(() => {
    if (!lightbox) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightbox(null);
      } else if (e.key === 'ArrowLeft' && lightbox.images.length > 1) {
        setLightbox((prev) =>
          prev ? { ...prev, currentIndex: (prev.currentIndex - 1 + prev.images.length) % prev.images.length } : null
        );
      } else if (e.key === 'ArrowRight' && lightbox.images.length > 1) {
        setLightbox((prev) =>
          prev ? { ...prev, currentIndex: (prev.currentIndex + 1) % prev.images.length } : null
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightbox]);

  // 3. Full refresh triggered by the manual Refresh button
  const handleFullRefresh = () => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
    showToast?.('Reviews refreshed', 'success');
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 space-y-4">

      {/* Upfront Community Wear-Test Callout with Resembling UI */}
      <div className="bg-gradient-to-r from-purple-50/90 via-white to-purple-50/60 rounded-2xl border border-purple-200/90 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#5122fe] to-[#7b4eff] text-white flex items-center justify-center shadow-md shadow-[#5122fe]/25 shrink-0">
            <span className="material-symbols-outlined text-[20px]">rate_review</span>
          </div>
          <div>
            <h2 className="font-headline text-sm sm:text-base font-bold text-purple-950">
              {UI_TEXT.feed.calloutTitle}
            </h2>
            <p className="text-xs text-purple-900/60 mt-0.5">
              {UI_TEXT.feed.calloutSubtitle}
            </p>
          </div>
        </div>

        <button
          onClick={() => setWriteModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#5122fe] to-[#7b4eff] hover:from-[#4316df] hover:to-[#6830ff] text-white text-xs sm:text-sm font-bold shadow-md shadow-[#5122fe]/25 hover:shadow-lg hover:shadow-[#5122fe]/40 hover:-translate-y-0.5 transition-all cursor-pointer whitespace-nowrap active:scale-98"
        >
          <span className="material-symbols-outlined text-[17px]">add_a_photo</span>
          <span>{UI_TEXT.feed.writeCta}</span>
        </button>
      </div>

      {/* Overview Card: Full Graceful Coverage across max-w-6xl */}
      <div className="bg-white rounded-2xl border border-purple-200/80 shadow-[0_4px_24px_rgba(81,34,254,0.06)] p-5 sm:p-6 transition-all">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">

          {/* Left Rating Block (Col 1-4) */}
          <div className="md:col-span-5 flex flex-col space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 bg-purple-100/80 px-2.5 py-0.5 rounded-full border border-purple-200">
                {UI_TEXT.feed.headerBadge}
              </span>
              <span className="text-[11px] text-purple-400">&bull; {UI_TEXT.feed.headerSubtitle}</span>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="font-headline text-3xl sm:text-4xl font-extrabold text-purple-950 tracking-tight">
                {summary && summary.total_reviews > 0 ? summary.average_rating.toFixed(1) : '0.0'}
              </span>
              <div className="flex flex-col">
                <div className="flex items-center">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <span
                      key={star}
                      className={`material-symbols-outlined text-[18px] ${
                        star <= Math.round(summary?.average_rating || 0)
                          ? 'material-symbols-filled text-amber-400'
                          : 'text-purple-200'
                      }`}
                    >
                      star
                    </span>
                  ))}
                </div>
                <span className="text-[11px] text-purple-900/70 mt-0.5">
                  Based on {summary?.total_reviews ?? reviews.length} customer review{(summary?.total_reviews ?? reviews.length) === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          </div>

          {/* Center Rating Distribution (Col 5-8) */}
          <div className="md:col-span-4 space-y-1.5 md:border-l border-purple-100 md:pl-6">
            <div className="text-[11px] font-semibold text-purple-900 mb-1">
              Rating Distribution
            </div>
            {[5, 4, 3, 2, 1].map((star) => {
              const key = `${star}_star`;
              const data = summary?.rating_distribution?.[key] || { count: 0, percentage: 0 };
              const barColor = star >= 4
                ? 'bg-gradient-to-r from-purple-600 to-violet-500'
                : star === 3
                  ? 'bg-purple-400'
                  : 'bg-rose-400';
              return (
                <button
                  key={star}
                  onClick={() => handleSelectRating(selectedRating === star ? null : star)}
                  className={`w-full flex items-center gap-2 text-xs transition-colors p-1 rounded-lg hover:bg-purple-50/70 ${selectedRating === star ? 'font-semibold text-purple-900 bg-purple-100/60' : 'text-slate-600'
                    }`}
                >
                  <span className="w-6 text-left flex items-center gap-0.5 text-[11px]">
                    <span>{star}</span>
                    <span className="material-symbols-outlined text-[12px] material-symbols-filled text-amber-400">star</span>
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-purple-100/80 overflow-hidden">
                    <div
                      className={`h-full ${barColor} rounded-full transition-all duration-500`}
                      style={{ width: `${data.percentage}%` }}
                    ></div>
                  </div>
                  <span className="w-8 text-right font-medium text-purple-900/60 text-[10px]">{data.percentage}%</span>
                </button>
              );
            })}
          </div>

          {/* Right Highlights & Category Telemetry (Col 9-12) */}
          <div className="md:col-span-3 space-y-2.5 md:border-l border-purple-100 md:pl-6 text-xs">
            <div className="text-[11px] font-semibold text-purple-900 mb-1">
              {UI_TEXT.feed.indicatorsTitle}
            </div>
            <div className="p-2.5 rounded-xl bg-purple-50/60 border border-purple-100 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-purple-700/80 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-purple-600">photo_camera</span>
                  With Photos
                </span>
                <span className="font-bold text-purple-950">{summary ? summary.photo_percentage : 0}%</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-purple-700/80 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-purple-600">photo_library</span>
                  Photo Reviews
                </span>
                <span className="font-bold text-purple-950">{summary?.photo_count ?? 0}</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-purple-700/80 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-[#5122fe]">reviews</span>
                  Total Reviews
                </span>
                <span className="font-bold text-purple-950">{summary?.total_reviews ?? 0}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Control Toolbar */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-purple-200/80 shadow-2xs space-y-2.5 sm:space-y-3">
        {/* Row 1: Sort Selector & Refresh */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* Sort Selector */}
          <CustomDropdown
            value={sortBy}
            onChange={handleSortChange}
            options={[
              { value: 'recent', label: 'Most Recent' },
              { value: 'highest_rating', label: 'Highest Rating' },
              { value: 'lowest_rating', label: 'Lowest Rating' }
            ]}
            icon="sort"
            className="flex-1 sm:flex-initial sm:w-auto"
          />

          {/* Refresh Button */}
          <button
            type="button"
            onClick={handleFullRefresh}
            disabled={loading}
            title="Refresh latest reviews"
            className="h-8.5 sm:h-9 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 text-[11px] sm:text-xs font-semibold border border-purple-200 flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50 shrink-0"
          >
            <span className={`material-symbols-outlined text-[15px] text-[#5122fe] ${loading ? 'animate-spin' : ''}`}>
              refresh
            </span>
            <span>Refresh</span>
          </button>
        </div>

        {/* Subtle Separator */}
        <div className="border-t border-purple-100/90" />

        {/* Row 2: Star Rating Filter Pills & Photo Proof Filter (Single Swipeable Strip) */}
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden py-0.5 w-full">
          <span className="text-[10px] sm:text-[11px] font-semibold text-purple-900/60 uppercase tracking-wider shrink-0 mr-0.5">
            Rating:
          </span>
          <button
            onClick={() => handleSelectRating(null)}
            className={[
              'h-8 sm:h-8.5 px-3 rounded-xl border text-[11px] sm:text-xs font-semibold leading-none whitespace-nowrap shrink-0 inline-flex items-center justify-center transition-all cursor-pointer',
              selectedRating === null
                ? 'bg-gradient-to-r from-purple-600 to-violet-600 text-white border-transparent shadow-xs'
                : 'text-purple-900/70 hover:bg-purple-50 bg-purple-50/40 border-purple-200/70'
            ].join(' ')}
          >
            All
          </button>
          {[5, 4, 3, 2, 1].map((s) => (
            <button
              key={s}
              onClick={() => handleSelectRating(selectedRating === s ? null : s)}
              className={`h-8 sm:h-8.5 px-3 rounded-xl border text-[11px] sm:text-xs font-semibold leading-none whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1 transition-all cursor-pointer ${selectedRating === s
                ? 'bg-gradient-to-r from-purple-600 to-violet-600 text-white border-transparent shadow-xs'
                : 'text-purple-900/70 hover:bg-purple-50 bg-purple-50/40 border-purple-200/70'
              }`}
            >
              <span>{s}</span>
              <span className="material-symbols-outlined text-[14px] leading-none material-symbols-filled text-amber-400">star</span>
            </button>
          ))}

          <div className="h-5 w-px bg-purple-200/80 shrink-0 mx-1" />

          {/* Toggle Photos Only Button */}
          <button
            onClick={() => handleTogglePhotosOnly(!photosOnly)}
            className={`h-8 sm:h-8.5 px-3 rounded-xl border text-[11px] sm:text-xs font-semibold leading-none whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${photosOnly
              ? 'bg-gradient-to-r from-purple-600 to-violet-600 text-white border-transparent shadow-sm'
              : 'bg-purple-50/80 text-purple-800 border-purple-200/80 hover:bg-purple-100'
            }`}
          >
            <span className="material-symbols-outlined text-[15px] leading-none">photo_camera</span>
            <span>With Photos ({summary?.photo_count ?? 0})</span>
          </button>
        </div>

        {/* Active Filters Bar */}
        {(selectedRating !== null || photosOnly || effectiveSearch) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-purple-100 text-xs w-full">
            <span className="text-purple-900/60 text-[11px] font-medium mr-1">Active filters:</span>
            {selectedRating !== null && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-purple-100 text-purple-900 font-medium text-[11px]">
                <span>Rating: {selectedRating}★</span>
                <button onClick={() => handleSelectRating(null)} className="hover:text-purple-600 font-bold cursor-pointer">×</button>
              </span>
            )}
            {photosOnly && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-purple-100 text-purple-900 font-medium text-[11px]">
                <span>With Photos</span>
                <button onClick={() => handleTogglePhotosOnly(false)} className="hover:text-purple-600 font-bold cursor-pointer">×</button>
              </span>
            )}
            {effectiveSearch && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-purple-100 text-purple-900 font-medium text-[11px]">
                <span>Search: "{effectiveSearch}"</span>
                <button onClick={handleClearSearch} className="hover:text-purple-600 font-bold cursor-pointer">×</button>
              </span>
            )}
            <button
              onClick={handleResetAllFilters}
              className="text-[11px] text-purple-700 hover:text-purple-950 underline ml-1 cursor-pointer font-medium"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Reviews List */}
      <div className="space-y-3">
        {loading ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-purple-100">
            <span className="material-symbols-outlined text-purple-600 text-3xl animate-spin">refresh</span>
            <p className="text-xs text-purple-900/60 mt-2 font-medium">Loading customer feedback and photos...</p>
          </div>
        ) : reviews.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-purple-100 p-6">
            <span className="material-symbols-outlined text-purple-300 text-4xl">inventory_2</span>
            <h3 className="text-sm font-semibold text-purple-950 mt-2">No feedback matches current filters</h3>
            <p className="text-xs text-purple-900/60 mt-1">
              Try resetting your filters or search terms.
            </p>
            <button
              onClick={handleResetAllFilters}
              className="mt-3 px-4 py-1.5 rounded-xl bg-purple-700 text-white text-xs font-semibold hover:bg-purple-800 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          reviews.map((r) => {
            const initials = r.customer_name ? r.customer_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : 'CU';
            const formattedDate = new Date(r.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            });

            // Extract photo list: supports array or legacy image_url
            const photoList = (r.images && r.images.length > 0)
              ? r.images
              : (r.image_url ? [r.image_url] : []);

            return (
              <div
                key={r.id}
                className="bg-white rounded-2xl p-5 sm:p-6 border border-purple-100 hover:border-purple-300 shadow-[0_1px_3px_rgba(81,34,254,0.03)] hover:shadow-[0_4px_20px_rgba(81,34,254,0.08)] transition-all flex flex-col space-y-3"
              >
                {/* Header row: Name, Date, Rating */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-700 to-violet-600 text-white font-bold flex items-center justify-center text-xs shadow-xs">
                      {initials}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-bold text-purple-950">{r.customer_name}</span>
                      <span className="text-[11px] text-purple-900/40">&bull; {formattedDate}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <span
                          key={star}
                          className={`material-symbols-outlined text-[15px] ${
                            star <= r.rating
                              ? 'material-symbols-filled text-amber-400'
                              : 'text-purple-200'
                          }`}
                        >
                          star
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Review Feedback */}
                <div className="space-y-1.5">
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {r.body}
                  </p>
                </div>

                {/* Customer Shoe Photo Gallery (Up to 6 photos with interactive preview) */}
                {photoList.length > 0 && (
                  <div className="pt-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-purple-950 mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[15px] text-purple-600">photo_library</span>
                        <span>Customer Photos ({photoList.length} of {REVIEW_LIMITS.maxPhotos})</span>
                      </div>
                      <span className="text-[10px] text-purple-500 font-medium hidden sm:inline-block">Click photo to zoom</span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {photoList.map((imgUrl, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setLightbox({
                            images: photoList,
                            currentIndex: idx,
                            customer: r.customer_name
                          })}
                          className="relative group aspect-square rounded-xl overflow-hidden border border-purple-200/80 bg-purple-50/50 shadow-2xs hover:shadow-md hover:border-purple-600 transition-all cursor-pointer focus:outline-none"
                        >
                          <img
                            src={imgUrl}
                            alt={`Feedback photo ${idx + 1}`}
                            className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-300"
                            loading="lazy"
                          />
                          <span className="absolute bottom-1 right-1 bg-black/60 backdrop-blur-xs text-white text-[9px] px-1.5 py-0.2 rounded font-mono font-medium">
                            {idx + 1}
                          </span>
                          <div className="absolute inset-0 bg-purple-900/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <span className="material-symbols-outlined text-[20px]">zoom_in</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Loading More Spinner (Throttled Infinite Scroll) */}
        {loadingMore && (
          <div className="flex items-center justify-center py-6 gap-2 text-xs text-purple-700 font-semibold bg-white/70 rounded-2xl border border-purple-100 shadow-2xs animate-pulse">
            <span className="material-symbols-outlined text-base animate-spin text-[#5122fe]">progress_activity</span>
            <span>Loading more feedback...</span>
          </div>
        )}

        {/* Infinite Scroll Sentinel element */}
        <div ref={sentinelRef} className="h-4 w-full pointer-events-none opacity-0" />

        {/* End of list confirmation */}
        {!hasMore && !loading && reviews.length > 0 && (
          <div className="flex items-center justify-center py-6 text-xs text-purple-900/40 gap-2">
            <span className="w-12 h-px bg-purple-200"></span>
            <span className="flex items-center gap-1 font-medium">
              <span className="material-symbols-outlined text-[15px] text-purple-400">check_circle</span>
              All {reviews.length} reviews loaded
            </span>
            <span className="w-12 h-px bg-purple-200"></span>
          </div>
        )}
      </div>

      {/* Interactive Photo Lightbox Dialog */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-slate-950 rounded-2xl border border-white/10 overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Lightbox Header */}
            <div className="p-4 bg-slate-900/90 border-b border-white/10 flex items-center justify-between gap-3 text-white">
              <div>
                <h4 className="font-headline font-bold text-sm text-purple-300">
                  Customer Photos
                </h4>
                <p className="text-xs text-slate-400">
                  Feedback by <strong>{lightbox.customer}</strong> &bull; Photo {lightbox.currentIndex + 1} of {lightbox.images.length}
                </p>
              </div>

              <button
                onClick={() => setLightbox(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Close (Esc)"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Lightbox Image Preview with Navigation */}
            <div className="relative flex-1 bg-black flex items-center justify-center min-h-[300px] sm:min-h-[480px] p-4">
              <img
                src={lightbox.images[lightbox.currentIndex]}
                alt="Feedback photo full size"
                className="max-h-[65vh] max-w-full object-contain rounded-lg"
              />

              {lightbox.images.length > 1 && (
                <>
                  <button
                    onClick={() => setLightbox({
                      ...lightbox,
                      currentIndex: (lightbox.currentIndex - 1 + lightbox.images.length) % lightbox.images.length
                    })}
                    className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center border border-white/20 transition-colors cursor-pointer"
                    title="Previous photo"
                  >
                    <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                  </button>
                  <button
                    onClick={() => setLightbox({
                      ...lightbox,
                      currentIndex: (lightbox.currentIndex + 1) % lightbox.images.length
                    })}
                    className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center border border-white/20 transition-colors cursor-pointer"
                    title="Next photo"
                  >
                    <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                  </button>
                </>
              )}
            </div>

            {/* Lightbox Footer Thumbnails Strip */}
            <div className="p-3 bg-slate-900 border-t border-white/10 flex items-center justify-center gap-2 overflow-x-auto">
              {lightbox.images.map((img, i) => (
                <button
                  key={i}
                  onClick={() => setLightbox({ ...lightbox, currentIndex: i })}
                  className={`w-12 h-12 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${lightbox.currentIndex === i ? 'border-purple-500 scale-105' : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                >
                  <img src={img} alt="Thumb" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Write Review Popup Modal */}
      <SubmitReview
        isOpen={writeModalOpen}
        onClose={() => setWriteModalOpen(false)}
        onReviewSubmitted={() => {
          setRefreshTick((t) => t + 1);
        }}
        showToast={showToast}
      />
    </div>
  );
}

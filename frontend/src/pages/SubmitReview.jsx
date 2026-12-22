import React, { useState } from 'react';
import { api } from '../api/client';
import { APP_CONFIG, RATING_LABELS, REVIEW_LIMITS, UI_TEXT } from '../constants';

export default function SubmitReview({ isOpen = true, onClose, onReviewSubmitted, showToast }) {
  const [customerName, setCustomerName] = useState('');
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState([]); // Up to 6 photos
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  if (isOpen === false) return null;

  const getRatingLabel = (val) => RATING_LABELS[val] || 'Select Rating';

  // High-performance client-side image downscaling & compression via HTML5 Canvas
  const compressImageFile = (
    file,
    maxWidth = REVIEW_LIMITS.imageMaxDimension,
    maxHeight = REVIEW_LIMITS.imageMaxDimension,
    quality = REVIEW_LIMITS.imageCompressionQuality
  ) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = (event) => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let width = img.width;
          let height = img.height;

          // Proportional aspect ratio downscaling
          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          // Export lightweight, high-fidelity JPEG data URL (~40KB - 60KB)
          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(compressedDataUrl);
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    });
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const remainingSlots = REVIEW_LIMITS.maxPhotos - photos.length;
    if (remainingSlots <= 0) {
      showToast?.(`Maximum of ${REVIEW_LIMITS.maxPhotos} photos allowed.`, 'error');
      return;
    }

    const filesToProcess = files.slice(0, remainingSlots);

    for (const file of filesToProcess) {
      if (!file.type.startsWith('image/')) {
        showToast?.('Only image files (JPG, PNG, WebP) are allowed.', 'error');
        return;
      }
      if (file.size > REVIEW_LIMITS.maxPhotoSizeMb * 1024 * 1024) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        const msg = `Photo "${file.name}" is too large (${sizeMb}MB). Please select images under ${REVIEW_LIMITS.maxPhotoSizeMb}MB each.`;
        setErrorMessage(msg);
        showToast?.(msg, 'error');
        return;
      }
    }

    for (const file of filesToProcess) {
      try {
        const compressedUrl = await compressImageFile(file);
        setPhotos(prev => {
          if (prev.length >= REVIEW_LIMITS.maxPhotos) return prev;
          return [...prev, compressedUrl];
        });
      } catch {
        // Fallback to direct FileReader if canvas is unavailable
        const reader = new FileReader();
        reader.onload = (loadEvent) => {
          setPhotos(prev => {
            if (prev.length >= REVIEW_LIMITS.maxPhotos) return prev;
            return [...prev, loadEvent.target.result];
          });
        };
        reader.readAsDataURL(file);
      }
    }

    e.target.value = '';
    showToast?.(`Photo(s) added (${Math.min(REVIEW_LIMITS.maxPhotos, photos.length + filesToProcess.length)}/${REVIEW_LIMITS.maxPhotos})`, 'success');
  };

  const removePhoto = (indexToRemove) => {
    setPhotos(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const resetForm = () => {
    setErrorMessage(null);
    setCustomerName('');
    setRating(5);
    setHoverRating(0);
    setBody('');
    setPhotos([]);
    setSubmittedResult(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = customerName.trim();
    const trimmedBody = body.trim();

    if (!trimmedName) {
      const msg = 'Please enter your name.';
      setErrorMessage(msg);
      showToast?.(msg, 'error');
      return;
    }
    if (trimmedName.length < REVIEW_LIMITS.minNameLength) {
      const msg = `Name must be at least ${REVIEW_LIMITS.minNameLength} characters long.`;
      setErrorMessage(msg);
      showToast?.(msg, 'error');
      return;
    }
    if (!trimmedBody) {
      const msg = 'Please enter your feedback.';
      setErrorMessage(msg);
      showToast?.(msg, 'error');
      return;
    }
    if (trimmedBody.length < REVIEW_LIMITS.minFeedbackLength) {
      const msg = `Feedback must be at least ${REVIEW_LIMITS.minFeedbackLength} characters long.`;
      setErrorMessage(msg);
      showToast?.(msg, 'error');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        customer_name: trimmedName,
        rating,
        body: trimmedBody,
        image_url: photos.length > 0 ? photos[0] : null,
        images: photos.slice(0, REVIEW_LIMITS.maxPhotos)
      };

      const res = await api.submitReview(payload);
      setSubmittedResult(res);
      showToast?.('Feedback submitted to moderation queue!', 'info');
      onReviewSubmitted?.();

      setTimeout(() => {
        resetForm();
        if (onClose) onClose();
      }, APP_CONFIG.submitCloseDelayMs);
    } catch (err) {
      console.error('Feedback submission failed:', err);
      const friendlyMsg = err.message || 'Unable to submit your feedback. Please try again.';
      setErrorMessage(friendlyMsg);
      showToast?.(friendlyMsg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-3xl border border-purple-200/90 shadow-[0_24px_70px_rgba(81,34,254,0.22)] max-w-xl w-full p-5 sm:p-7 animate-in zoom-in-95 duration-150 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Modal Button */}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-5 right-5 w-9 h-9 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-700 flex items-center justify-center transition-colors cursor-pointer z-10 shadow-2xs"
            title="Close popup"
          >
            <span className="material-symbols-outlined text-[19px]">close</span>
          </button>
        )}

        {/* Friendly Error Banner */}
        {errorMessage && (
          <div className="mb-4 mr-10 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-950 animate-in zoom-in-95 duration-200 flex items-start justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <span className="material-symbols-outlined text-[18px]">error</span>
              </div>
              <div className="text-xs sm:text-sm">
                <strong className="text-rose-900 font-bold block">Could Not Submit Feedback</strong>
                <span className="text-rose-700 font-medium">{errorMessage}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-rose-400 hover:text-rose-700 p-1 rounded-lg transition-colors cursor-pointer"
              title="Dismiss notice"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        )}

        {/* Success Banner if submitted */}
        {submittedResult && (
          <div className="mb-4 mr-10 p-3.5 rounded-2xl bg-purple-50 border border-purple-200 text-purple-950 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#5122fe] to-[#7b4eff] text-white flex items-center justify-center shadow-xs shrink-0">
                <span className="material-symbols-outlined text-[19px]">hourglass_top</span>
              </div>
              <div className="text-xs sm:text-sm">
                <strong className="text-purple-950 font-bold">Feedback Sent to Moderation Queue!</strong>
                <span className="text-purple-800 ml-2 font-medium">
                  Status: <span className="capitalize font-bold text-[#5122fe]">{submittedResult.status}</span> &bull; Will appear once approved by staff.
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Modal Header Row */}
        <div className="flex items-center gap-3 pb-3.5 mb-5 border-b border-purple-100 pr-10">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#5122fe] to-[#7b4eff] text-white flex items-center justify-center shadow-md shadow-[#5122fe]/25 shrink-0">
            <span className="material-symbols-outlined text-[22px]">rate_review</span>
          </div>
          <div>
            <h1 className="font-headline text-lg sm:text-xl font-bold text-purple-950 tracking-tight">
              {UI_TEXT.submitModal.title}
            </h1>
            <p className="text-xs text-purple-900/60 mt-0.5">
              {UI_TEXT.submitModal.subtitle}
            </p>
          </div>
        </div>

        {/* Clean 4-Field Form: Name, Rating, Feedback, Photo Attach */}
        <form onSubmit={handleSubmit} className="space-y-4 text-xs sm:text-sm">
          {/* 1. Name */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-purple-950">
              Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Your name"
              className="w-full h-10 px-3.5 rounded-xl bg-purple-50/40 border border-purple-200 text-xs sm:text-sm text-purple-950 focus:outline-none focus:bg-white focus:border-[#5122fe] focus:ring-2 focus:ring-[#5122fe]/20 transition-all placeholder:text-purple-300 font-medium"
            />
          </div>

          {/* 2. Rating */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-purple-950">
                Rating <span className="text-rose-500">*</span>
              </label>
              <span className="text-xs font-bold text-purple-900 bg-purple-50 px-2.5 py-0.5 rounded-lg border border-purple-200">
                {getRatingLabel(hoverRating || rating)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-amber-400">
              {[1, 2, 3, 4, 5].map((star) => {
                const isFilled = (hoverRating || rating) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="focus:outline-none transition-transform hover:scale-120 cursor-pointer p-0.5"
                  >
                    <span className={`material-symbols-outlined text-[28px] ${isFilled ? 'material-symbols-filled text-amber-400' : 'text-purple-200'}`}>
                      star
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Feedback */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-purple-950">
              Feedback <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your feedback here..."
              className="w-full p-3 rounded-xl bg-purple-50/40 border border-purple-200 text-xs sm:text-sm text-purple-950 focus:outline-none focus:bg-white focus:border-[#5122fe] focus:ring-2 focus:ring-[#5122fe]/20 transition-all leading-relaxed placeholder:text-purple-300 resize-none font-normal"
            ></textarea>
          </div>

          {/* 4. Photo Attach (Up to 6 photos) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-purple-950 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-[#5122fe]">photo_camera</span>
                <span>Attach Photos ({photos.length} / {REVIEW_LIMITS.maxPhotos})</span>
              </label>
              <span className="text-[11px] text-purple-400 font-medium">Optional &bull; Up to {REVIEW_LIMITS.maxPhotos} images</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 p-2.5 rounded-2xl bg-purple-50/40 border border-purple-200/70 min-h-[84px]">
              {photos.map((imgUrl, index) => (
                <div
                  key={index}
                  className="relative group w-16 h-16 sm:w-17 sm:h-17 rounded-xl overflow-hidden border-2 border-purple-200 bg-purple-50 shadow-xs shrink-0"
                >
                  <img
                    src={imgUrl}
                    alt={`Upload ${index + 1}`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  <button
                    type="button"
                    onClick={() => removePhoto(index)}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center hover:bg-rose-700 transition-colors shadow-xs cursor-pointer"
                    title="Remove photo"
                  >
                    <span className="material-symbols-outlined text-[12px]">close</span>
                  </button>
                  <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[8px] px-1 rounded font-mono font-bold">
                    #{index + 1}
                  </span>
                </div>
              ))}

              {photos.length < REVIEW_LIMITS.maxPhotos && (
                <label className="w-16 h-16 sm:w-17 sm:h-17 rounded-xl border-2 border-dashed border-purple-300 hover:border-[#5122fe] bg-white hover:bg-purple-50/80 flex flex-col items-center justify-center text-purple-500 hover:text-[#5122fe] cursor-pointer transition-all p-1 text-center group shrink-0">
                  <span className="material-symbols-outlined text-[20px] group-hover:scale-110 transition-transform text-[#5122fe]">add_a_photo</span>
                  <span className="text-[9px] font-bold mt-0.5 text-purple-950">Add Photo</span>
                  <span className="text-[8px] text-purple-400">{photos.length}/{REVIEW_LIMITS.maxPhotos}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Form Action Buttons */}
          <div className="pt-3 flex items-center justify-between gap-3 border-t border-purple-100">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-purple-700 hover:text-purple-950 hover:bg-purple-50 transition-colors cursor-pointer"
            >
              Clear Form
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#5122fe] to-[#7b4eff] hover:from-[#4316df] hover:to-[#6830ff] text-white text-xs sm:text-sm font-bold shadow-md shadow-[#5122fe]/30 hover:shadow-lg hover:shadow-[#5122fe]/45 transition-all flex items-center gap-2 disabled:opacity-50 active:scale-98 cursor-pointer"
            >
              {submitting ? (
                <>
                  <span className="material-symbols-outlined text-[16px] animate-spin">refresh</span>
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[17px]">send</span>
                  <span>{UI_TEXT.submitModal.submitCta} {photos.length > 0 && `(${photos.length} ${photos.length === 1 ? 'Photo' : 'Photos'})`}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

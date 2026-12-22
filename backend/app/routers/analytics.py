import datetime
from typing import Dict, Any, List
from fastapi import APIRouter, Depends
from ..database import reviews_col
from ..schemas.review import AnalyticsOverview
from ..security import require_staff_auth

router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("/overview", response_model=AnalyticsOverview, dependencies=[Depends(require_staff_auth)])
def get_analytics_overview():
    # Exclude heavy image data to keep analytics queries ultra-light and instantaneous
    all_reviews = list(reviews_col.find({}, {"images": 0, "image_url": 0}))
    total = len(all_reviews)

    # Helper for days of week
    now = datetime.datetime.utcnow()
    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    
    # 7-day chronological sequence ending today
    past_7_days = [(now - datetime.timedelta(days=i)) for i in range(6, -1, -1)]
    daily_volume = []
    for d in past_7_days:
        day_str = d.strftime("%a")
        date_str = d.strftime("%b %d")
        day_reviews = [
            r for r in all_reviews 
            if isinstance(r.get("created_at"), datetime.datetime) and r["created_at"].date() == d.date()
        ]
        vol = len(day_reviews)
        appr = sum(1 for r in day_reviews if r.get("status") == "approved")
        # Moderated encompasses all reviews that required or require moderation (pending, flagged, escalated, rejected)
        mod = max(0, vol - appr)
        daily_volume.append({
            "day": day_str,
            "date": date_str,
            "volume": vol,
            "approved": appr,
            "flagged": mod
        })

    # Hourly intervals (00-04h, 04-08h, 08-12h, 12-16h, 16-20h, 20-24h)
    slot_buckets = [
        {"slot": "00-04h", "label": "Overnight", "range": range(0, 4)},
        {"slot": "04-08h", "label": "Early Bird", "range": range(4, 8)},
        {"slot": "08-12h", "label": "Morning Peak", "range": range(8, 12)},
        {"slot": "12-16h", "label": "Midday Rush", "range": range(12, 16)},
        {"slot": "16-20h", "label": "Evening Prime", "range": range(16, 20)},
        {"slot": "20-24h", "label": "Late Evening", "range": range(20, 24)},
    ]
    
    hourly_counts = [0] * len(slot_buckets)
    for r in all_reviews:
        c_at = r.get("created_at")
        if isinstance(c_at, datetime.datetime):
            h = c_at.hour
            for idx, b in enumerate(slot_buckets):
                if h in b["range"]:
                    hourly_counts[idx] += 1
                    break

    max_hourly = max(hourly_counts) if hourly_counts and max(hourly_counts) > 0 else 1
    hourly_intervals = []
    for idx, b in enumerate(slot_buckets):
        count = hourly_counts[idx]
        pct = round((count / max_hourly) * 100) if total > 0 else 0
        hourly_intervals.append({
            "slot": b["slot"],
            "label": b["label"],
            "volume": count,
            "pct": pct,
            "peak": count == max_hourly and total > 0
        })

    if total == 0:
        return {
            "total_reviews": 0,
            "average_rating": 0.0,
            "photo_percentage": 0.0,
            "pending_count": 0,
            "approved_count": 0,
            "flagged_count": 0,
            "escalated_count": 0,
            "rejected_count": 0,
            "rating_distribution": {f"{i}_star": {"count": 0, "percentage": 0.0} for i in range(1, 6)},
            "sentiment_breakdown": {"Positive": 0, "Neutral": 0, "Negative": 0},
            "daily_volume": daily_volume,
            "hourly_intervals": hourly_intervals
        }

    # Aggregate metrics
    ratings = [r.get("rating", 5) for r in all_reviews]
    avg_rating = round(sum(ratings) / total, 2)

    photo_count = reviews_col.count_documents({
        "$or": [
            {"images.0": {"$exists": True, "$nin": [None, ""]}},
            {"image_url": {"$exists": True, "$nin": [None, ""]}}
        ]
    })
    photo_pct = round((photo_count / total) * 100, 1) if total > 0 else 0.0

    pending_count = sum(1 for r in all_reviews if r.get("status") == "pending")
    approved_count = sum(1 for r in all_reviews if r.get("status") == "approved")
    flagged_count = sum(1 for r in all_reviews if r.get("status") == "flagged")
    escalated_count = sum(1 for r in all_reviews if r.get("status") == "escalated")
    rejected_count = sum(1 for r in all_reviews if r.get("status") == "rejected")

    rating_distribution = {}
    for star in range(5, 0, -1):
        c = sum(1 for r in all_reviews if r.get("rating") == star)
        pct = round((c / total) * 100, 1)
        rating_distribution[f"{star}_star"] = {"count": c, "percentage": pct}

    sentiment_breakdown = {
        "Positive": sum(1 for r in all_reviews if r.get("sentiment_label") == "Positive"),
        "Neutral": sum(1 for r in all_reviews if r.get("sentiment_label") == "Neutral"),
        "Negative": sum(1 for r in all_reviews if r.get("sentiment_label") == "Negative"),
    }

    return {
        "total_reviews": total,
        "average_rating": avg_rating,
        "photo_percentage": photo_pct,
        "pending_count": pending_count,
        "approved_count": approved_count,
        "flagged_count": flagged_count,
        "escalated_count": escalated_count,
        "rejected_count": rejected_count,
        "rating_distribution": rating_distribution,
        "sentiment_breakdown": sentiment_breakdown,
        "daily_volume": daily_volume,
        "hourly_intervals": hourly_intervals
    }

import datetime
import re
from typing import Optional, List
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from bson import ObjectId
from ..database import reviews_col, moderation_rules_col, serialize_doc
from ..schemas.review import ReviewCreate, ReviewUpdate, ReviewResponse, ReviewSummary
from ..security import is_staff_authorized, require_staff_auth
from ..services.ai_trust import analyze_review_trust
from ..services.storage import upload_review_image

router = APIRouter(prefix="/reviews", tags=["Reviews"])

def get_object_id_query(id_str: str):
    """Attempt ObjectId query, fallback to string matching."""
    try:
        return {"$or": [{"_id": ObjectId(id_str)}, {"id": id_str}]}
    except Exception:
        return {"$or": [{"id": id_str}, {"_id": id_str}]}

@router.get("", response_model=List[ReviewResponse])
def get_reviews(
    status_filter: Optional[str] = Query(None, alias="status", description="Filter by status: approved, pending, flagged, escalated, or all"),
    rating: Optional[int] = Query(None, ge=1, le=5),
    photos_only: bool = Query(False),
    search: Optional[str] = Query(None),
    sort: str = Query("recent", pattern="^(recent|highest_rating|lowest_rating)$"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    authorization: Optional[str] = Header(default=None),
):
    conditions = []

    requested_status = (status_filter or "approved").lower()
    if requested_status != "approved" and not is_staff_authorized(authorization):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Staff authorization required to view non-approved reviews.",
        )

    if requested_status != "all":
        conditions.append({"status": requested_status})

    if rating is not None:
        conditions.append({"rating": rating})

    if photos_only:
        conditions.append({
            "$or": [
                {"images.0": {"$exists": True, "$nin": [None, ""]}},
                {"image_url": {"$exists": True, "$nin": [None, ""]}}
            ]
        })

    if search:
        search_escaped = re.escape(search)
        regex = {"$regex": search_escaped, "$options": "i"}
        conditions.append({
            "$or": [
                {"body": regex},
                {"customer_name": regex}
            ]
        })

    filter_q = {"$and": conditions} if conditions else {}
        
    sort_spec = [("created_at", -1)]
    if sort == "recent":
        sort_spec = [("created_at", -1)]
    elif sort == "highest_rating":
        sort_spec = [("rating", -1), ("created_at", -1)]
    elif sort == "lowest_rating":
        sort_spec = [("rating", 1), ("created_at", -1)]
        
    cursor = reviews_col.find(filter_q).sort(sort_spec).skip(offset).limit(limit)
    return [serialize_doc(doc) for doc in cursor]

@router.post("", response_model=ReviewResponse, status_code=status.HTTP_201_CREATED)
def submit_review(review_in: ReviewCreate):
    # Fetch active moderation rule from MongoDB
    active_rule = moderation_rules_col.find_one({"is_active": True})
    
    sentiment_label, sentiment_score, toxicity_score, spam_score, suggested_status = analyze_review_trust(
        body=review_in.body,
        rating=review_in.rating,
        rule=active_rule
    )
    
    now = datetime.datetime.utcnow()
    raw_images = (review_in.images or [])[:6]
    images_list = [upload_review_image(img) for img in raw_images]
    image_url = upload_review_image(review_in.image_url) if review_in.image_url else (images_list[0] if images_list else None)
    
    doc = {
        "customer_name": review_in.customer_name.strip(),
        "rating": review_in.rating,
        "body": review_in.body.strip(),
        "image_url": image_url,
        "images": images_list,
        "status": suggested_status,
        "sentiment_label": sentiment_label,
        "sentiment_score": sentiment_score,
        "toxicity_score": toxicity_score,
        "spam_score": spam_score,
        "moderated_by": None,
        "moderated_at": None,
        "moderation_note": "AI Flagged: Requires moderator review" if suggested_status == "flagged" else None,
        "created_at": now,
        "updated_at": now
    }
    
    res = reviews_col.insert_one(doc)
    doc["_id"] = res.inserted_id
        
    return serialize_doc(doc)

@router.get("/summary", response_model=ReviewSummary)
def get_reviews_summary():
    query = {"status": "approved"}
        
    # Exclude image blobs to keep summary calculations sub-millisecond fast
    reviews = list(reviews_col.find(query, {"images": 0, "image_url": 0}))
    total = len(reviews)
    
    if total == 0:
        return {
            "total_reviews": 0,
            "average_rating": 0.0,
            "photo_count": 0,
            "photo_percentage": 0.0,
            "rating_distribution": {f"{i}_star": {"count": 0, "percentage": 0.0} for i in range(5, 0, -1)}
        }
        
    ratings = [r.get("rating", 5) for r in reviews]
    avg_rating = round(sum(ratings) / total, 1)
    
    photo_count = reviews_col.count_documents({
        **query,
        "$or": [
            {"images.0": {"$exists": True, "$nin": [None, ""]}},
            {"image_url": {"$exists": True, "$nin": [None, ""]}}
        ]
    })
    photo_pct = round((photo_count / total) * 100, 1)
    
    rating_distribution = {}
    for star in range(5, 0, -1):
        c = sum(1 for r in reviews if r.get("rating") == star)
        pct = round((c / total) * 100, 1)
        rating_distribution[f"{star}_star"] = {"count": c, "percentage": pct}
        
    return {
        "total_reviews": total,
        "average_rating": avg_rating,
        "photo_count": photo_count,
        "photo_percentage": photo_pct,
        "rating_distribution": rating_distribution
    }

@router.get("/{review_id}", response_model=ReviewResponse)
def get_review(review_id: str, authorization: Optional[str] = Header(default=None)):
    query = get_object_id_query(review_id)
    doc = reviews_col.find_one(query)
    if not doc:
        raise HTTPException(status_code=404, detail="Review not found")
    if doc.get("status") != "approved" and not is_staff_authorized(authorization):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Staff authorization required to view non-approved reviews.",
        )
    return serialize_doc(doc)

@router.put("/{review_id}", response_model=ReviewResponse, dependencies=[Depends(require_staff_auth)])
def update_review(review_id: str, review_in: ReviewUpdate):
    query = get_object_id_query(review_id)
    doc = reviews_col.find_one(query)
    if not doc:
        raise HTTPException(status_code=404, detail="Review not found")

    update_fields = {}
    if review_in.body is not None:
        update_fields["body"] = review_in.body.strip()
    if review_in.rating is not None:
        update_fields["rating"] = review_in.rating
    if review_in.status is not None:
        update_fields["status"] = review_in.status.lower()
    if review_in.customer_name is not None:
        update_fields["customer_name"] = review_in.customer_name.strip()
    if review_in.moderation_note is not None:
        update_fields["moderation_note"] = review_in.moderation_note.strip()
    if review_in.images is not None:
        raw_imgs = (review_in.images or [])[:6]
        uploaded_imgs = [upload_review_image(img) for img in raw_imgs]
        update_fields["images"] = uploaded_imgs
        update_fields["image_url"] = uploaded_imgs[0] if uploaded_imgs else None

    now = datetime.datetime.utcnow()
    update_fields["updated_at"] = now
    update_fields["moderated_at"] = now
    update_fields["moderated_by"] = "Admin Moderator"

    # Re-evaluate AI sentiment and trust telemetry with the updated review content
    active_rule = moderation_rules_col.find_one({"is_active": True})
    new_body = update_fields.get("body", doc.get("body", ""))
    new_rating = update_fields.get("rating", doc.get("rating", 5))

    sentiment_label, sentiment_score, toxicity_score, spam_score, _ = analyze_review_trust(
        body=new_body,
        rating=new_rating,
        rule=active_rule
    )
    update_fields["sentiment_label"] = sentiment_label
    update_fields["sentiment_score"] = sentiment_score
    update_fields["toxicity_score"] = toxicity_score
    update_fields["spam_score"] = spam_score

    updated = reviews_col.find_one_and_update(
        query,
        {"$set": update_fields},
        return_document=True
    )
    return serialize_doc(updated)

@router.delete("/{review_id}", status_code=status.HTTP_200_OK, dependencies=[Depends(require_staff_auth)])
def delete_review(review_id: str):
    query = get_object_id_query(review_id)
    res = reviews_col.delete_one(query)
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Review not found")
    return {"message": "Review deleted successfully", "id": review_id}

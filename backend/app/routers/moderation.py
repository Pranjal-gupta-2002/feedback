import datetime
import re
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from bson import ObjectId
from ..database import reviews_col, moderation_rules_col, serialize_doc
from ..security import create_staff_token, require_staff_auth, verify_passcode
from ..schemas.review import (
    ReviewResponse,
    ModerationAction,
    BulkModerationAction,
    ModerationRuleSchema,
    ModerationRuleUpdate,
    StaffAuthVerify
)

router = APIRouter(prefix="/moderation", tags=["Moderation"])

@router.post("/verify")
def verify_staff_passcode(payload: StaffAuthVerify):
    """Verify staff passcode once and return a short-lived signed bearer token."""
    if not verify_passcode(payload.passcode):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect passcode. Please enter the valid staff password.",
        )
    token, expires_in = create_staff_token()
    return {
        "authenticated": True,
        "token": token,
        "token_type": "bearer",
        "expires_in": expires_in,
    }

def get_object_id_query(id_str: str):
    """Attempt ObjectId query, fallback to string matching."""
    try:
        return {"$or": [{"_id": ObjectId(id_str)}, {"id": id_str}]}
    except Exception:
        return {"$or": [{"id": id_str}, {"_id": id_str}]}

@router.get("/queue", dependencies=[Depends(require_staff_auth)])
def get_moderation_queue(
    tab: str = Query("pending", pattern="^(pending|approved|flagged|escalated|rejected|all)$"),
    search: Optional[str] = Query(None),
    rating: Optional[int] = Query(None, ge=1, le=5),
    min_toxicity: Optional[float] = Query(None),
    limit: Optional[int] = Query(None, ge=1, le=100),
    offset: int = Query(0, ge=0)
):
    # Overall queue counter metrics from MongoDB
    pending_count = reviews_col.count_documents({"status": "pending"})
    approved_count = reviews_col.count_documents({"status": "approved"})
    flagged_count = reviews_col.count_documents({"status": "flagged"})
    escalated_count = reviews_col.count_documents({"status": "escalated"})
    rejected_count = reviews_col.count_documents({"status": "rejected"})
    total_count = reviews_col.count_documents({})

    conditions = []
    if tab != "all":
        conditions.append({"status": tab})
    if rating is not None:
        conditions.append({"rating": rating})
    if min_toxicity is not None:
        conditions.append({"toxicity_score": {"$gte": min_toxicity}})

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

    # Sort priority: highest toxicity and newest first
    if tab == "flagged":
        sort_spec = [("toxicity_score", -1), ("created_at", -1)]
    else:
        sort_spec = [("created_at", -1)]

    cursor = reviews_col.find(filter_q).sort(sort_spec)
    if offset > 0:
        cursor = cursor.skip(offset)
    if limit is not None:
        cursor = cursor.limit(limit)
    reviews_list = [serialize_doc(doc) for doc in cursor]

    return {
        "metrics": {
            "pending_count": pending_count,
            "approved_count": approved_count,
            "flagged_count": flagged_count,
            "escalated_count": escalated_count,
            "rejected_count": rejected_count,
            "total_count": total_count
        },
        "reviews": reviews_list
    }

@router.post("/reviews/{review_id}/action", response_model=ReviewResponse, dependencies=[Depends(require_staff_auth)])
def execute_moderation_action(
    review_id: str,
    action_in: ModerationAction
):
    action_map = {
        "approve": "approved",
        "reject": "rejected",
        "flag": "flagged",
        "escalate": "escalated"
    }

    action_lower = action_in.action.lower()
    if action_lower not in action_map:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid action: {action_in.action}. Must be one of: approve, reject, flag, escalate"
        )

    now = datetime.datetime.utcnow()
    target_status = action_map[action_lower]
    query = get_object_id_query(review_id)
    
    update_data = {
        "status": target_status,
        "moderated_by": action_in.moderator_name or "Staff Moderator",
        "moderated_at": now,
        "updated_at": now
    }
    if action_in.note is not None:
        update_data["moderation_note"] = action_in.note

    updated = reviews_col.find_one_and_update(
        query,
        {"$set": update_data},
        return_document=True
    )

    if not updated:
        raise HTTPException(status_code=404, detail="Review not found")

    return serialize_doc(updated)

@router.post("/bulk-action", dependencies=[Depends(require_staff_auth)])
def execute_bulk_moderation(
    bulk_in: BulkModerationAction
):
    action_map = {
        "approve": "approved",
        "reject": "rejected",
        "flag": "flagged",
        "escalate": "escalated"
    }

    action_lower = bulk_in.action.lower()
    if action_lower not in action_map:
        raise HTTPException(status_code=400, detail="Invalid action")

    target_status = action_map[action_lower]
    now = datetime.datetime.utcnow()

    id_queries = []
    for rid in bulk_in.review_ids:
        try:
            id_queries.append(ObjectId(rid))
        except Exception:
            pass
        id_queries.append(rid)

    update_fields = {
        "status": target_status,
        "moderated_by": bulk_in.moderator_name or "Staff Moderator",
        "moderated_at": now,
        "updated_at": now
    }
    if bulk_in.note is not None:
        update_fields["moderation_note"] = bulk_in.note

    res = reviews_col.update_many(
        {"$or": [{"_id": {"$in": id_queries}}, {"id": {"$in": bulk_in.review_ids}}]},
        {"$set": update_fields}
    )

    return {"updated_count": res.modified_count, "target_status": target_status}

@router.get("/rules", response_model=ModerationRuleSchema, dependencies=[Depends(require_staff_auth)])
def get_moderation_rules():
    rule = moderation_rules_col.find_one({"is_active": True})
    if not rule:
        rule = {
            "name": "Enterprise Trust Engine v4.2",
            "min_rating_for_auto_approve": 4,
            "max_toxicity_threshold": 0.15,
            "require_verified_purchase": True,
            "require_sentiment_positive": False,
            "auto_flag_keywords": "scam,fake,broken,terrible,horrible,refund,cheat,lawsuit,toxic",
            "is_active": True,
            "created_at": datetime.datetime.utcnow(),
            "updated_at": datetime.datetime.utcnow()
        }
        res = moderation_rules_col.insert_one(rule)
        rule["_id"] = res.inserted_id
    return serialize_doc(rule)

@router.put("/rules", response_model=ModerationRuleSchema, dependencies=[Depends(require_staff_auth)])
def update_moderation_rules(rule_in: ModerationRuleUpdate):
    update_data = {}
    if rule_in.min_rating_for_auto_approve is not None:
        update_data["min_rating_for_auto_approve"] = rule_in.min_rating_for_auto_approve
    if rule_in.max_toxicity_threshold is not None:
        update_data["max_toxicity_threshold"] = rule_in.max_toxicity_threshold
    if rule_in.require_verified_purchase is not None:
        update_data["require_verified_purchase"] = rule_in.require_verified_purchase
    if rule_in.require_sentiment_positive is not None:
        update_data["require_sentiment_positive"] = rule_in.require_sentiment_positive
    if rule_in.auto_flag_keywords is not None:
        update_data["auto_flag_keywords"] = rule_in.auto_flag_keywords
    if rule_in.is_active is not None:
        update_data["is_active"] = rule_in.is_active

    update_data["updated_at"] = datetime.datetime.utcnow()

    updated = moderation_rules_col.find_one_and_update(
        {"is_active": True},
        {"$set": update_data},
        return_document=True
    )
    if not updated:
        # If no rule was marked is_active, update any or insert
        updated = moderation_rules_col.find_one_and_update(
            {},
            {"$set": update_data},
            return_document=True
        )
    if not updated:
        rule = {
            "name": "Enterprise Trust Engine v4.2",
            "min_rating_for_auto_approve": rule_in.min_rating_for_auto_approve or 4,
            "max_toxicity_threshold": rule_in.max_toxicity_threshold or 0.15,
            "require_verified_purchase": rule_in.require_verified_purchase if rule_in.require_verified_purchase is not None else True,
            "require_sentiment_positive": rule_in.require_sentiment_positive if rule_in.require_sentiment_positive is not None else False,
            "auto_flag_keywords": rule_in.auto_flag_keywords or "scam,fake,broken,terrible,horrible,refund,cheat,lawsuit,toxic",
            "is_active": True,
            "created_at": datetime.datetime.utcnow(),
            "updated_at": datetime.datetime.utcnow()
        }
        res = moderation_rules_col.insert_one(rule)
        rule["_id"] = res.inserted_id
        return serialize_doc(rule)

    return serialize_doc(updated)

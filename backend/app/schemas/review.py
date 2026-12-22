from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field

class ReviewBase(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=100)
    rating: int = Field(..., ge=1, le=5)
    body: str = Field(..., min_length=5)
    image_url: Optional[str] = None
    images: Optional[List[str]] = Field(default_factory=list)

class ReviewCreate(ReviewBase):
    pass

class ReviewUpdate(BaseModel):
    customer_name: Optional[str] = Field(None, min_length=2, max_length=100)
    rating: Optional[int] = Field(None, ge=1, le=5)
    body: Optional[str] = Field(None, min_length=5)
    status: Optional[str] = None
    moderation_note: Optional[str] = None
    images: Optional[List[str]] = None
    image_url: Optional[str] = None

class ReviewResponse(ReviewBase):
    id: str
    status: str
    sentiment_label: str
    sentiment_score: float
    toxicity_score: float
    spam_score: float
    moderation_note: Optional[str] = None
    moderated_by: Optional[str] = None
    moderated_at: Optional[datetime] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class ModerationAction(BaseModel):
    action: str = Field(..., description="'approve', 'reject', 'flag', 'escalate'")
    note: Optional[str] = None
    moderator_name: Optional[str] = "Staff Moderator"

class BulkModerationAction(BaseModel):
    review_ids: List[str]
    action: str = Field(..., description="'approve', 'reject', 'flag', 'escalate'")
    note: Optional[str] = None
    moderator_name: Optional[str] = "Staff Moderator"

class ModerationRuleSchema(BaseModel):
    id: Optional[str] = None
    name: str = "Enterprise Trust Engine v4.2"
    min_rating_for_auto_approve: int = 4
    max_toxicity_threshold: float = 0.15
    require_verified_purchase: bool = True
    require_sentiment_positive: bool = False
    auto_flag_keywords: str = "scam,fake,broken,terrible,horrible,refund,cheat,lawsuit,toxic"
    is_active: bool = True

    class Config:
        from_attributes = True

class ModerationRuleUpdate(BaseModel):
    min_rating_for_auto_approve: Optional[int] = None
    max_toxicity_threshold: Optional[float] = None
    require_verified_purchase: Optional[bool] = None
    require_sentiment_positive: Optional[bool] = None
    auto_flag_keywords: Optional[str] = None
    is_active: Optional[bool] = None

class StaffAuthVerify(BaseModel):
    passcode: str = Field(..., min_length=1)

class ReviewSummary(BaseModel):
    total_reviews: int
    average_rating: float
    photo_count: int = 0
    photo_percentage: float
    rating_distribution: Dict[str, Dict[str, Any]]

class AnalyticsOverview(BaseModel):
    total_reviews: int
    average_rating: float
    photo_percentage: float
    pending_count: int
    approved_count: int
    flagged_count: int
    escalated_count: int
    rejected_count: int
    rating_distribution: Dict[str, Dict[str, Any]]
    sentiment_breakdown: Dict[str, int]
    daily_volume: List[Dict[str, Any]]
    hourly_intervals: List[Dict[str, Any]] = []

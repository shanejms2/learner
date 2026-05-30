import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


CardTypeLiteral = Literal["concept", "vocabulary", "cloze"]

EXPLANATION_MIN_LENGTH = 1
EXPLANATION_MAX_LENGTH = 2000


class TopicCreate(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    description: str | None = None
    card_type: CardTypeLiteral


class TopicUpdate(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    description: str | None = None
    card_type: CardTypeLiteral | None = None


class TagRead(BaseModel):
    id: uuid.UUID
    name: str

    model_config = {"from_attributes": True}


class TagReadWithCount(TagRead):
    topic_count: int = 0


class TagCreate(BaseModel):
    name: str = Field(min_length=1, max_length=40)


class TagUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=40)


class TagBackfillResponse(BaseModel):
    processed: int
    tagged: int
    skipped: int


class TopicTagsUpdate(BaseModel):
    tag_ids: list[uuid.UUID] = Field(default_factory=list, max_length=3)


class TopicRead(BaseModel):
    id: uuid.UUID
    title: str
    description: str | None
    card_type: str
    created_at: datetime
    cards_count: int = 0
    due_count: int = 0
    last_practiced_at: datetime | None = None
    tags: list[TagRead] = Field(default_factory=list)

    model_config = {"from_attributes": True}


class GenerateRequest(BaseModel):
    context: str | None = Field(
        default=None,
        description="Optional notes or source text to steer generation.",
    )
    count: int = Field(default=1, ge=1, le=20)


class GeneratedCard(BaseModel):
    front: str
    back: str
    memory_hook: str | None = None


class GeneratedCardsPayload(BaseModel):
    cards: list[GeneratedCard]


class CardRead(BaseModel):
    id: uuid.UUID
    topic_id: uuid.UUID
    front: str
    back: str
    memory_hook: str | None
    ease_factor: Decimal | None = None
    interval_days: int | None = None
    next_review_at: datetime | None = None

    model_config = {"from_attributes": True}


class CardUpdate(BaseModel):
    front: str = Field(min_length=1)
    back: str = Field(min_length=1)
    memory_hook: str | None = None


class RegenerateCardRequest(BaseModel):
    instructions: str = Field(
        min_length=1,
        max_length=2000,
        description="Plain-language notes about what to change.",
    )


class ReviewItem(BaseModel):
    card_id: uuid.UUID
    topic_id: uuid.UUID
    topic_title: str
    card_type: str
    prompt: str
    reference: str
    memory_hook: str | None


class ExplanationCreate(BaseModel):
    card_id: uuid.UUID
    text: str = Field(
        min_length=EXPLANATION_MIN_LENGTH,
        max_length=EXPLANATION_MAX_LENGTH,
    )
    used_hint: bool = False


class PracticeHintCreate(BaseModel):
    card_id: uuid.UUID


class PracticeHintResponse(BaseModel):
    hint: str


class ExplanationRead(BaseModel):
    id: uuid.UUID
    card_id: uuid.UUID
    text: str
    passed: bool
    score: int
    gaps: list[str]
    feedback: str
    used_hint: bool = False
    created_at: datetime

    model_config = {"from_attributes": True}


class ScheduleSnapshot(BaseModel):
    ease_factor: Decimal
    interval_days: int
    next_review_at: datetime


class ExplanationResponse(BaseModel):
    explanation: ExplanationRead
    reference: str
    memory_hook: str | None
    score_reason: str | None = None
    schedule: ScheduleSnapshot
    follow_up_question: str | None = None
    mastery_penalty: int = 0


class FollowUpCreate(BaseModel):
    card_id: uuid.UUID
    follow_up_question: str = Field(min_length=1, max_length=500)
    original_answer: str = Field(min_length=1, max_length=EXPLANATION_MAX_LENGTH)
    text: str = Field(
        min_length=EXPLANATION_MIN_LENGTH,
        max_length=EXPLANATION_MAX_LENGTH,
    )


class FollowUpResponse(BaseModel):
    feedback: str


class ProgressRead(BaseModel):
    topics: int
    cards: int
    due_now: int
    explanations_total: int
    explanations_passed: int


class LearnRequest(BaseModel):
    input: str = Field(min_length=1, max_length=2000)


class LearnResponse(BaseModel):
    topic: TopicRead
    cards_created: int
    message: str


class CardChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


class CardChatResponse(BaseModel):
    reply: str
    card: CardRead


class TopicAddRequest(BaseModel):
    input: str = Field(min_length=1, max_length=2000)


class TopicRefineRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


class TopicRefineResponse(BaseModel):
    reply: str
    description: str
    memory_hook: str | None = None
    card_id: uuid.UUID | None = None


class MagicLinkRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)


class OkResponse(BaseModel):
    ok: bool = True
    message: str | None = None


class AuthMeResponse(BaseModel):
    id: uuid.UUID
    email: str

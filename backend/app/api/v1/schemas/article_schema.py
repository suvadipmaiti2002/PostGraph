from uuid import UUID
from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class ArticleSaveRequest(BaseModel):
    thread_id: UUID = Field(..., description="LangGraph thread UUID")
    title: str = Field(..., max_length=255)
    topic: str = Field(..., max_length=255)
    style: str = Field(default="intuitive", max_length=50)
    status: str = Field(default="completed", max_length=50)
    content: str = Field(..., description="Markdown content of the article")
    sources: Optional[List[Dict[str, Any]]] = Field(default=None)


class ArticleResponse(BaseModel):
    id: UUID
    thread_id: UUID
    user_id: Optional[UUID] = None
    title: str
    topic: str
    style: str
    status: str
    content: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

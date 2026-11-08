import uuid
from sqlalchemy import Column, String, Text, DateTime, text
from sqlalchemy.dialects.postgresql import UUID
from app.db.base import Base


class Article(Base):
    __tablename__ = "articles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    thread_id = Column(UUID(as_uuid=True), nullable=False, unique=True, index=True)
    
    # Loosely coupled User ID (Provider-agnostic UUID from JWT)
    user_id = Column(UUID(as_uuid=True), nullable=True, index=True)

    title = Column(String(255), nullable=False)
    topic = Column(String(255), nullable=False)
    style = Column(String(50), nullable=False, default="intuitive")
    status = Column(String(50), nullable=False, default="completed")
    content = Column(Text, nullable=False)

    created_at = Column(
        DateTime(timezone=True), 
        nullable=False, 
        server_default=text("now()")
    )
    updated_at = Column(
        DateTime(timezone=True), 
        nullable=False, 
        server_default=text("now()"), 
        onupdate=text("now()")
    )

    def __repr__(self) -> str:
        return f"<Article(id={self.id}, title='{self.title[:30]}', status='{self.status}')>"

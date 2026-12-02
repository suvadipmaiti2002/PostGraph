from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from loguru import logger

from app.db import get_db, Article
from app.core.auth import get_optional_user_id
from app.api.v1.schemas.article_schema import ArticleSaveRequest, ArticleResponse

router = APIRouter(prefix="/articles", tags=["Articles"])


@router.post(
    "/save",
    response_model=ArticleResponse,
    status_code=status.HTTP_200_OK,
    summary="Save / Claim Article",
    description="Saves a published article to the Supabase PostgreSQL database, linking it to the user if signed in."
)
async def save_article(
    request: ArticleSaveRequest,
    db: AsyncSession = Depends(get_db),
    user_id: Optional[UUID] = Depends(get_optional_user_id)
):
    try:
        # Check if article with this thread_id already exists (upsert logic)
        stmt = select(Article).where(Article.thread_id == request.thread_id)
        result = await db.execute(stmt)
        existing_article = result.scalar_one_or_none()

        if existing_article:
            if existing_article.user_id is not None:
                if user_id != existing_article.user_id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="You do not have permission to edit this article."
                    )
            elif user_id is None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Sign in to claim or edit this article."
                )
            else:
                # Claim previously unowned article
                existing_article.user_id = user_id

            existing_article.title = request.title
            existing_article.topic = request.topic
            existing_article.style = request.style
            existing_article.status = request.status
            existing_article.content = request.content
            await db.commit()
            await db.refresh(existing_article)
            logger.info("💾 Updated existing article for thread: {}", request.thread_id)
            return existing_article

        # Create new article
        new_article = Article(
            thread_id=request.thread_id,
            user_id=user_id,
            title=request.title,
            topic=request.topic,
            style=request.style,
            status=request.status,
            content=request.content
        )
        db.add(new_article)
        await db.commit()
        await db.refresh(new_article)
        logger.success("💾 Saved new article '{}' (thread: {}, user: {})", request.title, request.thread_id, user_id)
        return new_article

    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        logger.error("Failed to save article: {}", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save article to database: {str(e)}"
        )


@router.get(
    "/my-articles",
    response_model=List[ArticleResponse],
    status_code=status.HTTP_200_OK,
    summary="Get User Articles",
    description="Fetches all articles saved by the authenticated user."
)
async def get_my_articles(
    db: AsyncSession = Depends(get_db),
    user_id: Optional[UUID] = Depends(get_optional_user_id)
):
    if not user_id:
        return []

    try:
        stmt = (
            select(Article)
            .where(Article.user_id == user_id)
            .order_by(Article.created_at.desc())
        )
        result = await db.execute(stmt)
        articles = result.scalars().all()
        return list(articles)
    except Exception as e:
        logger.error("Failed to fetch user articles: {}", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch articles: {str(e)}"
        )


@router.get(
    "",
    response_model=List[ArticleResponse],
    status_code=status.HTTP_200_OK,
    summary="List All Articles",
    description="Fetches all saved articles ordered by creation date."
)
async def list_articles(
    db: AsyncSession = Depends(get_db),
    limit: int = 50
):
    try:
        stmt = (
            select(Article)
            .order_by(Article.created_at.desc())
            .limit(limit)
        )
        result = await db.execute(stmt)
        articles = result.scalars().all()
        return list(articles)
    except Exception as e:
        logger.error("Failed to list articles: {}", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to list articles: {str(e)}"
        )


@router.get(
    "/{identifier}",
    response_model=ArticleResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Single Article",
    description="Fetches a single article by its thread_id or UUID."
)
async def get_article(
    identifier: str,
    db: AsyncSession = Depends(get_db)
):
    try:
        try:
            target_uuid = UUID(identifier)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid UUID format."
            )

        stmt = select(Article).where(
            (Article.thread_id == target_uuid) | (Article.id == target_uuid)
        )
        result = await db.execute(stmt)
        article = result.scalar_one_or_none()

        if not article:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Article '{identifier}' not found."
            )
        return article
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to fetch article '{}': {}", identifier, e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch article: {str(e)}"
        )

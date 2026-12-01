from contextlib import asynccontextmanager
from fastapi import FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from loguru import logger
from sqlalchemy import text
from app.core.config import settings
from app.repositories import checkpoint_repo
from app.api.v1.controllers import blog_router, article_router
from app.db import run_db_migrations, async_engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Manages application startup and shutdown lifecycle.
    """
    logger.info("🚀 Starting PostGraph Backend Engine...")

    # 1. Run database migrations automatically on boot
    run_db_migrations()

    # 2. Setup checkpointer repository
    await checkpoint_repo.setup()

    yield
    logger.info("🛑 Shutting down PostGraph Backend Engine...")
    await checkpoint_repo.close()


app = FastAPI(
    title="PostGraph — Multi-Agent Blog Generation Engine",
    description="Autonomous cyclical state-graph technical blog engine with dual Human-in-the-Loop checkpoints.",
    version="1.0.0",
    lifespan=lifespan
)

# Parse CORS origins
cors_origins = settings.CORS_ORIGINS
if isinstance(cors_origins, str):
    cors_origins = [o.strip() for o in cors_origins.split(",") if o.strip()]

# Configure CORS: allows localhost development + all Vercel deployments automatically
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API Routers
app.include_router(blog_router, prefix="/api/v1")
app.include_router(article_router, prefix="/api/v1")


@app.get("/health", tags=["Health"])
async def health_check():
    """
    Health check endpoint that also verifies PostgreSQL connectivity.
    Executing SELECT 1 keeps both the backend host and Supabase PostgreSQL active.
    """
    try:
        async with async_engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {
            "status": "healthy",
            "service": "PostGraph Engine",
            "environment": settings.ENVIRONMENT,
            "database": "connected",
        }
    except Exception as e:
        logger.error("Health check database ping failed: {}", e)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "unhealthy",
                "service": "PostGraph Engine",
                "environment": settings.ENVIRONMENT,
                "database": "disconnected",
            },
        )


@app.get("/", tags=["Root"])
async def root():
    return {
        "message": "Welcome to PostGraph API! Access documentation at /docs",
        "docs_url": "/docs"
    }

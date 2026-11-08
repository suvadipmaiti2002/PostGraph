from app.api.v1.controllers.blog_controller import router as blog_router
from app.api.v1.controllers.article_controller import router as article_router

__all__ = ["blog_router", "article_router"]

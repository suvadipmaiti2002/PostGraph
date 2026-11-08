import os
from alembic.config import Config
from alembic import command
from loguru import logger
from app.core.config import settings


def run_db_migrations():
    """
    Programmatically applies pending Alembic migrations on startup.
    Runs inside the FastAPI lifespan lifecycle.
    """
    base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ini_path = os.path.join(base_dir, "alembic.ini")

    if not os.path.exists(ini_path):
        logger.warning("⚠️ alembic.ini not found at {}. Skipping auto-migration.", ini_path)
        return

    logger.info("📦 Checking and running automated database migrations (alembic upgrade head)...")
    try:
        alembic_cfg = Config(ini_path)
        # Ensure alembic uses the script directory relative to backend
        alembic_cfg.set_main_option("script_location", os.path.join(base_dir, "alembic"))
        command.upgrade(alembic_cfg, "head")
        logger.success("✅ Database migrations applied successfully.")
    except Exception as e:
        logger.warning("⚠️ Automated database migration skipped or failed: {}", e)

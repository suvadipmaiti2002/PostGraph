import asyncio
from typing import Optional
from loguru import logger
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.core.config import settings
from app.db.session import get_db_url


class CheckpointRepository:
    """
    Data Access Layer for LangGraph state persistence.
    Provides native async PostgreSQL checkpointing via AsyncPostgresSaver and AsyncConnectionPool.
    All workflow state snapshots and review gates are persisted directly into PostgreSQL.
    """
    def __init__(self):
        self._pool: Optional[AsyncConnectionPool] = None
        self._checkpointer: Optional[AsyncPostgresSaver] = None
        self._lock = asyncio.Lock()

    async def get_checkpointer(self) -> AsyncPostgresSaver:
        if self._checkpointer is not None:
            return self._checkpointer

        async with self._lock:
            if self._checkpointer is not None:
                return self._checkpointer

            raw_url = settings.DATABASE_URL
            db_url = get_db_url(raw_url) if raw_url else ""

            if not db_url or "localhost:5432/postgraph" in db_url:
                raise RuntimeError(
                    "❌ CheckpointRepository requires a valid PostgreSQL connection string.\n"
                    "Please set DATABASE_URL in your backend/.env to your Supabase PostgreSQL URL."
                )

            try:
                logger.info("🐘 Connecting CheckpointRepository to PostgreSQL via AsyncConnectionPool...")
                self._pool = AsyncConnectionPool(
                    conninfo=db_url,
                    min_size=1,
                    max_size=10,
                    open=False,
                    kwargs={
                        "autocommit": True,
                        "prepare_threshold": 0,
                        "row_factory": dict_row
                    }
                )
                await self._pool.open()

                # Verify connectivity on startup
                async with self._pool.connection(timeout=5) as conn:
                    async with conn.cursor() as cur:
                        await cur.execute("SELECT 1;")

                self._checkpointer = AsyncPostgresSaver(self._pool)
                logger.success("✅ AsyncPostgresSaver connected to PostgreSQL successfully.")
                return self._checkpointer
            except Exception as e:
                if self._pool is not None:
                    try:
                        await self._pool.close()
                    except Exception:
                        pass
                    self._pool = None
                logger.error("❌ Failed to connect CheckpointRepository to PostgreSQL: {}", e)
                raise RuntimeError(
                    f"Fatal: Could not connect to PostgreSQL for LangGraph checkpoints: {e}\n"
                    "Verify your network connection and Supabase DATABASE_URL credentials."
                ) from e

    async def setup(self):
        """
        Runs table creation and migrations for the checkpoint store on application startup.
        """
        checkpointer = await self.get_checkpointer()
        try:
            logger.info("📦 Ensuring LangGraph checkpoint tables exist in PostgreSQL...")
            await checkpointer.setup()
            logger.success("✅ LangGraph checkpoint tables verified/created in PostgreSQL.")
        except Exception as e:
            logger.error("❌ Failed to run AsyncPostgresSaver setup: {}", e)
            raise RuntimeError(f"Fatal: Could not initialize LangGraph checkpoint tables in PostgreSQL: {e}") from e

    async def close(self):
        """
        Gracefully closes the AsyncConnectionPool on application shutdown.
        """
        if self._pool is not None:
            try:
                await self._pool.close()
                logger.info("🔒 Closed CheckpointRepository connection pool.")
            except Exception as e:
                logger.warning("Error closing CheckpointRepository pool: {}", e)


# Global singleton instance
checkpoint_repo = CheckpointRepository()

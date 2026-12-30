from __future__ import annotations

from typing import Dict, Generator, Tuple

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from core.config import settings

# Normalize postgres:// to postgresql:// for SQLAlchemy 2.x compatibility (e.g. Supabase pooler URLs)
_raw_db_url = settings.DATABASE_URL.strip()
if _raw_db_url.startswith("postgres://"):
    _raw_db_url = "postgresql://" + _raw_db_url[len("postgres://") :]

connect_args = (
    {"check_same_thread": False}
    if _raw_db_url.startswith("sqlite")
    else {}
)

engine = create_engine(_raw_db_url, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# Additive column migrations so pre-Phase-4/5 theotax.db or Postgres tables upgrade in place with zero errors.
_COLUMN_MIGRATIONS: Dict[str, Tuple[Tuple[str, str], ...]] = {
    "game_sessions": (
        ("user_id", "TEXT"),
        ("guest_session_id", "TEXT"),
        ("role", "TEXT NOT NULL DEFAULT 'government'"),
        ("game_mode", "TEXT NOT NULL DEFAULT 'campaign'"),
        ("status", "TEXT NOT NULL DEFAULT 'active'"),
        ("hitl_phase", "TEXT NOT NULL DEFAULT 'ready'"),
        ("world_json", "TEXT NOT NULL DEFAULT '{}'"),
        ("civilian_json", "TEXT NOT NULL DEFAULT '{}'"),
        ("narrative_history_json", "TEXT NOT NULL DEFAULT '[]'"),
    ),
    "city_states": (
        ("outcome_json", "TEXT"),
    ),
    "policy_proposals": (
        ("revision_notes", "TEXT"),
        ("parent_proposal_id", "TEXT"),
    ),
}


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _apply_additive_migrations() -> None:
    insp = inspect(engine)
    existing_tables = set(insp.get_table_names())
    with engine.begin() as conn:
        for table_name, columns in _COLUMN_MIGRATIONS.items():
            if table_name not in existing_tables:
                continue
            present = {col["name"] for col in insp.get_columns(table_name)}
            for col_name, col_ddl in columns:
                if col_name not in present:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}"))


def init_db() -> None:
    import models.db_models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _apply_additive_migrations()

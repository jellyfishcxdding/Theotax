from __future__ import annotations

from typing import Dict, Generator, Tuple

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from core.config import settings

connect_args = (
    {"check_same_thread": False}
    if settings.DATABASE_URL.startswith("sqlite")
    else {}
)

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# Additive column migrations so pre-Phase-4 theotax.db upgrades in place with zero errors.
_COLUMN_MIGRATIONS: Dict[str, Tuple[Tuple[str, str], ...]] = {
    "game_sessions": (
        ("role", "TEXT NOT NULL DEFAULT 'government'"),
        ("game_mode", "TEXT NOT NULL DEFAULT 'campaign'"),
        ("status", "TEXT NOT NULL DEFAULT 'active'"),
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

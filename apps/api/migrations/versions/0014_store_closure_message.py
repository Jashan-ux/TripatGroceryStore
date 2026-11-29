"""Add a merchant-written message for closed-store storefronts.

Revision ID: 0014_store_closure_message
Revises: 0013_storefront_merchandising
Create Date: 2026-11-25
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0014_store_closure_message"
down_revision: str | None = "0013_storefront_merchandising"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("SELECT set_config('search_path', 'public, extensions, pg_temp', true)")
    op.add_column(
        "store_settings",
        sa.Column("closure_message", sa.Text(), nullable=False, server_default=""),
    )


def downgrade() -> None:
    op.drop_column("store_settings", "closure_message")

"""Fast, database-free coverage for the bulk shelf-order SQL path."""

from __future__ import annotations

import uuid
from types import SimpleNamespace
from typing import Any

import pytest
from app.schemas.admin_catalogue import ProductOrderIn
from app.services import admin_catalogue
from sqlalchemy.sql.dml import Update


class RecordingSession:
    def __init__(self, rows: list[SimpleNamespace]) -> None:
        self.rows = rows
        self.statements: list[Any] = []

    async def execute(self, statement: Any) -> Any:
        self.statements.append(statement)
        if len(self.statements) == 1:
            return self.rows
        return SimpleNamespace(rowcount=len(self.rows))


@pytest.mark.asyncio
async def test_reorder_executes_one_case_based_bulk_update() -> None:
    first, second = uuid.uuid4(), uuid.uuid4()
    session = RecordingSession(
        [
            SimpleNamespace(id=first, name="First", sort_order=0),
            SimpleNamespace(id=second, name="Second", sort_order=1),
        ]
    )

    count = await admin_catalogue.reorder_products(
        session,  # type: ignore[arg-type]
        actor=object(),  # type: ignore[arg-type]
        payload=ProductOrderIn(product_ids=[first, second]),
    )

    assert count == 2
    updates = [statement for statement in session.statements if isinstance(statement, Update)]
    assert len(updates) == 1
    sql = str(updates[0].compile(compile_kwargs={"literal_binds": True})).upper()
    assert "UPDATE PRODUCTS" in sql
    assert "CASE" in sql

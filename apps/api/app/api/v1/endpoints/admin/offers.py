"""Offers: compose one message, choose who hears it, and see what reached them."""

from __future__ import annotations

import math
import uuid
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, status

from app.api.deps import AdminUserDep, SessionDep
from app.schemas.admin_ops import OfferIn, OfferListOut, OfferOut
from app.services import offers as service
from app.services import push as push_service
from app.services.settings import get_store_settings

router = APIRouter(prefix="/admin/offers", tags=["admin"])


@router.get("", response_model=OfferListOut, summary="What the shop has sent, newest first")
async def list_offers(
    _: AdminUserDep,
    session: SessionDep,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> OfferListOut:
    items, total = await service.list_page(session, page=page, page_size=page_size)
    return OfferListOut(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=max(1, math.ceil(total / page_size)),
    )


@router.post(
    "",
    response_model=OfferOut,
    status_code=status.HTTP_201_CREATED,
    summary="Send an offer to everyone or to one loyalty tier",
)
async def send_offer(
    user: AdminUserDep,
    session: SessionDep,
    payload: OfferIn,
    background_tasks: BackgroundTasks,
) -> OfferOut:
    settings = await get_store_settings(session)
    offer, push_targets = await service.send(session, user.profile, payload, settings)
    await session.commit()
    if push_targets and push_service.push_is_configured():
        background_tasks.add_task(
            push_service.deliver_offer,
            push_targets,
            title=offer.title,
            body=offer.body,
            href=offer.href,
        )
    return service.offer_out(offer)


@router.delete("/{offer_id}", response_model=dict[str, str], summary="Delete an offer")
async def delete_offer(
    user: AdminUserDep, session: SessionDep, offer_id: uuid.UUID
) -> dict[str, str]:
    deleted = await service.delete(session, user.profile, offer_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Offer not found")
    await session.commit()
    return {"outcome": "deleted"}

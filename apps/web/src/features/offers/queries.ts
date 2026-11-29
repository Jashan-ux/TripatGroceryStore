/** Storefront offer data. The shop controls the lifetime of each offer. */
import type { CurrentOfferOut } from '@tripat/api-client';
import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';

export function useCurrentOffer() {
  return useQuery<CurrentOfferOut>({
    queryKey: ['offers', 'current'],
    queryFn: ({ signal }) => api.get<CurrentOfferOut>('/api/v1/offers/current', { signal }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useOfferBanner() {
  const query = useCurrentOffer();
  return {
    offer: query.data?.offer ?? null,
    isPending: query.isPending,
  };
}

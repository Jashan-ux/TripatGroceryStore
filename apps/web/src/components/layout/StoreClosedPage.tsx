import { ArrowUpRight, Clock3, MapPin, Phone, Store } from 'lucide-react';
import { Link } from 'react-router-dom';

import { BrandMark, Wordmark } from '@/components/common/BrandMark';
import { LanguageSelector } from '@/components/common/LanguageSelector';
import { Button } from '@/components/ui/button';
import { t } from '@/i18n';
import { toTelHref } from '@/lib/utils';

type StoreClosedPageProps = {
  storeName: string;
  storePhone: string;
  storeAddress: string;
  storeMapsUrl: string;
  closureMessage?: string;
};

/** Full-page customer notice while ordering is paused; merchant routes stay available. */
export function StoreClosedPage({
  storeName,
  storePhone,
  storeAddress,
  storeMapsUrl,
  closureMessage,
}: StoreClosedPageProps) {
  const message = closureMessage?.trim() || t('storeClosed.defaultMessage');

  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-[#f4f7f1] text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -right-24 -top-32 size-96 rounded-full bg-emerald-200/45 blur-3xl" />
        <div className="absolute -bottom-40 -left-28 size-[28rem] rounded-full bg-amber-200/50 blur-3xl" />
        <div className="absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-white/80 to-transparent" />
      </div>

      <header className="container flex items-center justify-between py-5">
        <div className="flex items-center gap-3">
          <BrandMark decorative className="size-12" />
          <Wordmark className="flex" />
        </div>
        <LanguageSelector />
      </header>

      <section className="container flex flex-1 items-center justify-center py-8 sm:py-14">
        <div className="w-full max-w-2xl rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-[0_24px_90px_-36px_rgba(20,62,41,0.38)] backdrop-blur sm:p-12">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 shadow-sm sm:mx-0 sm:size-20">
            <Store className="size-8 sm:size-10" strokeWidth={1.7} aria-hidden="true" />
          </div>

          <p className="mt-7 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-amber-900">
            <span className="size-2 rounded-full bg-amber-500" aria-hidden="true" />
            {t('storeClosed.badge')}
          </p>

          <h1 className="mt-4 max-w-xl text-3xl font-black leading-tight tracking-tight text-emerald-950 sm:text-5xl">
            {t('storeClosed.title')}
          </h1>
          <p className="mt-4 max-w-xl whitespace-pre-line text-base leading-7 text-slate-700 sm:text-lg sm:leading-8">
            {message}
          </p>

          <div className="mt-8 flex items-start gap-3 rounded-2xl bg-emerald-50/80 p-4 text-sm leading-6 text-emerald-950 sm:p-5">
            <Clock3 className="mt-0.5 size-5 shrink-0 text-emerald-700" aria-hidden="true" />
            <p>{t('storeClosed.thanks')}</p>
          </div>

          {(storePhone || storeAddress) && (
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {storePhone && (
                <Button
                  asChild
                  size="lg"
                  className="h-auto min-h-12 justify-center rounded-xl px-4 py-3"
                >
                  <a href={toTelHref(storePhone)}>
                    <Phone aria-hidden="true" />
                    <span>{t('storeClosed.callStore')}</span>
                  </a>
                </Button>
              )}
              {storeAddress && (
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-sm text-slate-700">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-slate-900">{t('storeClosed.findUs')}</p>
                    {storeMapsUrl ? (
                      <a
                        className="mt-0.5 inline-flex items-center gap-1 underline decoration-emerald-500 underline-offset-4 hover:text-emerald-800"
                        href={storeMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {storeAddress}
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </a>
                    ) : (
                      <p className="mt-0.5">{storeAddress}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <footer className="container flex flex-col items-center justify-between gap-3 pb-5 text-center text-xs text-muted-foreground sm:flex-row sm:text-left">
        <p>{storeName}</p>
        <Link
          to="/sign-in?next=%2Fadmin"
          className="rounded-lg px-2 py-1 underline decoration-transparent underline-offset-4 hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('storeClosed.merchantSignIn')}
        </Link>
      </footer>
    </main>
  );
}

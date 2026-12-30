import { useId, useState } from 'react';
import { Calendar, ExternalLink } from 'lucide-react';
import { ChannelDialog } from './ChannelControls';

function getSafeExternalUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function GearStory({
  item,
  photo,
  onClose,
}: {
  item: {
    brand: string;
    categoryLabel: string;
    titleZh: string;
    summaryZh: string;
    detailsZh?: string[];
    source: string;
    publishedAt: string;
    url: string;
  };
  photo: string | null;
  onClose: () => void;
}) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const detailsHeadingId = useId();

  const trimmedPhoto = photo !== null && photo.trim().length > 0 ? photo.trim() : null;
  const activePhoto =
    trimmedPhoto !== null && failedPhoto !== trimmedPhoto ? trimmedPhoto : null;

  const detailParagraphs =
    item.detailsZh?.filter((paragraph) => paragraph.trim().length > 0) ?? [];
  const safeUrl = getSafeExternalUrl(item.url);

  return (
    <ChannelDialog title="新品速递" onClose={onClose}>
      <article className="w-full min-w-0 max-w-full space-y-5 text-[#1C2A24] sm:space-y-6">
        <header className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-xs">
            <span className="inline-flex max-w-full items-center rounded-full bg-[#0E3B2B] px-3 py-1 font-medium tracking-wide text-white break-words [overflow-wrap:anywhere]">
              {item.brand}
            </span>
            <span className="inline-flex max-w-full items-center rounded-full border border-[#C5A059]/55 bg-[#FAF6EC] px-2.5 py-1 font-medium text-[#7A5B1D] break-words [overflow-wrap:anywhere]">
              {item.categoryLabel}
            </span>
            <span className="inline-flex max-w-full items-center gap-1.5 text-[#4B5D55] break-words [overflow-wrap:anywhere]">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#B08A3E]" aria-hidden="true" />
              <time dateTime={item.publishedAt}>{item.publishedAt}</time>
            </span>
          </div>

          <h2 className="text-xl font-semibold leading-snug tracking-tight text-[#0E3B2B] break-words [overflow-wrap:anywhere] sm:text-2xl">
            {item.titleZh}
          </h2>
        </header>

        {activePhoto !== null ? (
          <figure className="min-w-0 overflow-hidden rounded-2xl border border-[#0E3B2B]/12 bg-[#F8F6F0] p-3 sm:p-4">
            <img
              src={activePhoto}
              alt={item.titleZh}
              loading="eager"
              decoding="async"
              onError={() => setFailedPhoto(activePhoto)}
              className="mx-auto block max-h-60 w-full max-w-full object-contain sm:max-h-80"
            />
          </figure>
        ) : null}

        {item.summaryZh.trim().length > 0 ? (
          <div className="min-w-0 rounded-r-xl border-l-[3px] border-[#C5A059] bg-[#F8F6F0] px-4 py-3.5 sm:px-5 sm:py-4">
            <p className="text-base leading-[1.85] text-[#1A2E26] break-words [overflow-wrap:anywhere]">
              {item.summaryZh}
            </p>
          </div>
        ) : null}

        {detailParagraphs.length > 0 ? (
          <section aria-labelledby={detailsHeadingId} className="min-w-0 space-y-4 pt-1">
            <div className="flex items-center gap-2.5">
              <span
                className="h-4 w-1 shrink-0 rounded-full bg-[#C5A059]"
                aria-hidden="true"
              />
              <h3
                id={detailsHeadingId}
                className="text-sm font-semibold tracking-wider text-[#0E3B2B]"
              >
                装备详读
              </h3>
              <span className="h-px flex-1 bg-[#0E3B2B]/12" aria-hidden="true" />
            </div>

            <div className="min-w-0 space-y-4">
              {detailParagraphs.map((paragraph, index) => (
                <p
                  key={index}
                  className="text-base leading-[1.85] text-[#22332C] break-words [overflow-wrap:anywhere]"
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ) : null}

        <footer className="flex min-w-0 flex-col gap-3 border-t border-[#0E3B2B]/12 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-0.5 text-sm">
            <span className="block text-xs font-medium tracking-wide text-[#5B6E66]">
              来源
            </span>
            <p className="font-medium text-[#0E3B2B] break-words [overflow-wrap:anywhere]">
              {item.source}
            </p>
          </div>

          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] min-w-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[#C5A059]/45 bg-[#0E3B2B] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#144C38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A059] sm:w-auto"
            >
              <span>查看原文</span>
              <ExternalLink
                className="h-4 w-4 shrink-0 text-[#E6C987]"
                aria-hidden="true"
              />
            </a>
          ) : null}
        </footer>
      </article>
    </ChannelDialog>
  );
}

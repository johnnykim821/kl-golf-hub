import { useEffect, useState } from 'react';
import { ChevronDown, Newspaper } from 'lucide-react';
import { ChannelDialog } from './ChannelControls';
import { Challenge, Cover, FeatureCard } from './MagazineCards';

interface Article {
  date: string;
  title: string;
  teaser: string;
  body: string[];
  sources: string[];
  images: { src: string; credit: string; link: string }[];
}
interface Star extends Article {
  slug: string;
  name: string;
  issue: number;
}
interface Edition {
  date: string;
  stars: Star[];
  features: Article[];
  quiz: React.ComponentProps<typeof Challenge>;
}

const labels = ['历史上的今天', '世界名场巡礼', '球包里的秘密', '第十九洞'];
const portrait = (star: Star) => `./players/${star.slug}.png`;
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kuala_Lumpur' });

function Story({ article }: { article: Article }) {
  const { title, teaser, images, body, sources } = article;
  return (
    <article className="mx-auto max-w-xl pb-6">
      <time className="text-xs tabular-nums text-[#765722]">{article.date}</time>
      <h2 className="mt-2 font-serif text-2xl font-bold leading-snug">{title}</h2>
      <p className="my-5 border-l-2 border-[#C8A45D] pl-4 text-[15px] leading-7 text-[#466250]">{teaser}</p>
      {body.map((text, i) => {
        const image = images.find((_, n) => Math.floor((n + 1) * body.length / (images.length + 1)) === i);
        return (
          <div key={i}>
            {image && (
              <figure className="mb-6">
                <img src={image.src} alt={title} loading="lazy" className="mx-auto max-h-[50dvh] rounded-lg object-contain" />
                <figcaption className="mt-2 text-center text-xs text-[#466250]">
                  <a href={image.link} className="underline" target="_blank" rel="noopener noreferrer">{image.credit} · Wikimedia Commons</a>
                </figcaption>
              </figure>
            )}
            <p className="mb-5 text-[16px] leading-[1.95]">{text}</p>
          </div>
        );
      })}
      <footer className="mt-5 flex flex-wrap gap-3 border-t border-[#0E3B2B]/15 pt-4 text-xs">
        <span>参考资料</span>
        {sources.map(url => <a className="underline underline-offset-4" key={url} target="_blank" rel="noopener noreferrer" href={url}>{new URL(url).hostname.replace(/^www\./, '')}</a>)}
        {sources.some(url => url.startsWith('https://en.wikipedia.org/')) && (
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" className="basis-full underline" target="_blank" rel="noopener noreferrer">据维基百科贡献者等资料编译 · CC BY-SA 4.0</a>
        )}
      </footer>
    </article>
  );
}

export function Magazine({ jump }: { jump: () => void }) {
  const [edition, setEdition] = useState<Edition>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [open, setOpen] = useState<{ article: Article; label: string }>();
  useEffect(() => {
    const ctrl = new AbortController();
    async function load() {
      try {
        const res = await fetch('./magazine/index.json', { cache: 'no-cache', signal: ctrl.signal });
        if (!res.ok) throw Error();
        const next: Edition = await res.json();
        if (!next.stars.length || next.features.length !== labels.length || !next.quiz.options.length) throw Error();
        setEdition(next);
        setFailed(false);
      } catch {
        if (!ctrl.signal.aborted) setFailed(true);
      }
    }
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 30 * 60_000);
    return () => { clearInterval(timer); ctrl.abort(); };
  }, [retry]);

  if (!edition) return failed ? (
    <button type="button" className="mb-4 rounded-lg bg-white p-3 text-sm" onClick={() => setRetry(v => v+1)}>杂志暂未载入，点此重试</button>
  ) : null;
  const { stars, features, quiz } = edition;
  const cover = stars[0];
  const showStar = (article: Star) => setOpen({ article, label: '每天一球星' });
  return (
    <div className="mb-7 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="font-serif text-xs font-semibold tracking-[.22em] text-[#806025]">KL FAIRWAY</p>
          <h1 className="text-[22px] font-bold sm:text-3xl">高尔夫杂志</h1>
        </div>
        <button type="button" onClick={jump} className="flex min-h-11 items-center gap-1 rounded-full border border-[#0E3B2B]/20 px-3 text-sm font-semibold">
          <Newspaper size={16} />今日速报<ChevronDown size={14} />
        </button>
      </div>
      {edition.date !== today() && <p className="text-xs">最新一期 · {edition.date}，以下故事、挑战与纪念日均按当期日期展示。</p>}
      <Cover {...cover} photo={portrait(cover)} onOpen={() => showStar(cover)} />
      {stars.length > 1 && (
        <nav aria-label="往期球星" className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-xs font-semibold">往期球星</span>
          {stars.slice(1).map(star => (
            <button key={star.date} type="button" className="flex shrink-0 items-center gap-2 rounded-full border border-[#0E3B2B]/10 bg-white py-1 pr-3 pl-1 text-xs" onClick={() => showStar(star)}>
              <img className="size-9 rounded-full bg-[#EEE6D6] object-contain" loading="lazy" alt="" src={portrait(star)} />
              <span>{star.date.slice(5)} · {star.name}</span>
            </button>
          ))}
        </nav>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {features.map((article, i) => (
          <FeatureCard key={labels[i]} {...article} label={labels[i]} date={(i ? '每周一期 · ' : '') + article.date}
            onOpen={() => setOpen({article, label: labels[i]})} />
        ))}
      </div>
      <Challenge key={edition.date} {...quiz} />
      {open && (
        <ChannelDialog title={open.label} onClose={() => setOpen(undefined)} key={open.article.date + open.label}>
          <Story article={open.article} />
          {open.label === '每天一球星' && stars.length > 1 && (
            <nav className="mb-4 grid gap-2" aria-label="最近七期">
              <strong>最近七期</strong>
              {stars.map(star => <button key={star.date} type="button" disabled={star === open.article} className="rounded-lg bg-white p-3 text-left text-sm disabled:opacity-50" onClick={() => showStar(star)}>{star.date} · {star.name}</button>)}
            </nav>
          )}
        </ChannelDialog>
      )}
    </div>
  );
}

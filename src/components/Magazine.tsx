import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { MagazineTop } from './MagazineTop';
import { useNotices, useViewed } from '../hooks/useNotices';
import { ChannelDialog, ChannelTabs } from './ChannelControls';
import { Challenge } from './MagazineCards';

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
export interface Edition {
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

export function useMagazine() {
  const [edition, setEdition] = useState<Edition>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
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
    const timer = window.setInterval(() => { if (!document.hidden && location.hash === '#news') void load(); }, 30 * 60_000);
    return () => { clearInterval(timer); ctrl.abort(); };
  }, [retry]);

  return { edition, failed, retry: () => setRetry(v => v+1) };
}
export const MagazineData = createContext<ReturnType<typeof useMagazine>>({edition:undefined,failed:false,retry:()=>{}});

// Fallback photographs from Wikimedia Commons, respectively CC0, CC0, public domain.
// File:Kiawah_Island_Golf_Course.jpg, File:Golf_bag_and_clubs.jpg, File:WhistlingStraitsClubhouse.JPG
export const weekly = [
  ['course','名场巡礼','周一更新'],
  ['bag','球包秘密','周三更新'],
  ['clubhouse','第十九洞','周五更新'],
] as const;

export function Magazine({ children }: { children: ReactNode }) {
  const {edition, failed, retry} = useContext(MagazineData);
  const [open, setOpen] = useState<{article:Article; label:string}>();
  const [archive, setArchive] = useState(false);
  const [tab,setTab] = useState<'headlines'|'quiz'|'history'>('headlines');
  const {read,unread} = useNotices();
  useViewed('visit.news', tab === 'quiz' ? '' : 'news.'+tab);
  if (!edition) return <>
    {failed && <button type="button" className="mb-4 rounded-lg bg-white p-3 text-sm" onClick={retry}>杂志暂未载入，点此重试</button>}
    {children}
  </>;
  const {stars,features,quiz} = edition;
  const cover = stars[0];
  const showStar = (star: Star) => {
    setArchive(false);
    setOpen({article:star,label:'每天一球星'});
    if (star.date === cover.date) read('news.star');
  };
  return (
    <>
      <MagazineTop cover={{...cover,photo:portrait(cover),unread:unread('news.star')}}
        weekly={weekly.map(([key,label,day],i) => ({
          label,day,title:features[i+1].title,unread:unread('news.'+key),
          photo:features[i+1].images[0]?.src ?? './editorial/'+key+'.webp',
        }))}
        onOpen={i=>{
          if (!i) return showStar(cover);
          setOpen({article:features[i],label:labels[i]});
          read('news.'+weekly[i-1][0]);
        }}
        archiveCount={stars.length-1} onArchive={()=>setArchive(true)} />
      <div className="mt-3 mb-2 flex items-center gap-2 text-xs">
        <h2 className="border-l-2 border-[#B89235] pl-1.5 font-semibold tracking-wider">每日精选</h2>
        <span className="text-[#765722]">每日更新</span>
        <span className="ml-auto text-[#52695D] tabular-nums">{edition.date !== today() ? '最新一期 · ' : ''}{edition.date}</span>
      </div>
      <div className="mb-2">
        <ChannelTabs label="每日精选" notices="news" value={tab} onChange={setTab}
          items={[['headlines','今日速报'],['quiz','规则挑战'],['history','历史上的今天']] as const}/>
      </div>
      {tab === 'headlines' && children}
      {tab === 'history' && <div className="rounded-2xl bg-white p-4"><Story article={features[0]}/></div>}
      <div hidden={tab !== 'quiz'}>
        <Challenge key={edition.date} {...quiz} onAnswer={()=>read('news.quiz')}/>
      </div>
      {(open || archive) && (
        <ChannelDialog title={open?.label ?? '往期球星'} onClose={()=>{setOpen(undefined);setArchive(false);}}
          key={open?.article.date ?? 'archive'}>
          {open && <Story article={open.article}/>}
          {(archive || (open?.label === '每天一球星' && stars.length > 1)) && (
            <nav className="mb-4 grid gap-2" aria-label="最近七期">
              {stars.map(star => <button key={star.date} type="button" disabled={star.date === open?.article.date}
                className="flex min-h-12 items-center gap-3 rounded-lg bg-white p-2 text-left text-sm disabled:opacity-50"
                onClick={()=>showStar(star)}>
                <img className="size-10 rounded-full bg-[#EEE6D6] object-contain" loading="lazy" alt="" src={portrait(star)} />
                {star.date} · {star.name}
              </button>)}
            </nav>
          )}
        </ChannelDialog>
      )}
    </>
  );
}

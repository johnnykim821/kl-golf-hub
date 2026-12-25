import { useEffect, useState } from 'react';
import { Download, Medal as MedalIcon, Share2 } from 'lucide-react';
import { getMedalBook, STORAGE_MODE } from '../services/golfBackend';
import type { AuthUser, SquadMember } from '../types';
import type { Card } from '../utils/club';
import {
  careerMedals, medalDate, medalTitle, series, type Claim, type Medal, type MedalBook,
} from '../utils/careerMedals';
import { artwork, renderMedal } from '../utils/medalArtwork';
import { ScoreDialog } from './ScoreDialog';

const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0E3B2B] px-4 py-2 text-sm font-bold text-white disabled:opacity-50';
const field = 'w-full min-w-0 rounded-lg border border-[#0E3B2B]/20 bg-white px-2 py-2 text-base text-[#0E3B2B]';
const small = 'text-xs leading-relaxed text-[#52695D]';

function canShareFile(file: File) {
  try {
    return typeof navigator !== 'undefined' && Boolean(navigator.canShare?.({files: [file]}));
  } catch {
    return false;
  }
}

function MedalView({medal, close}: {medal: Medal; close: () => void}) {
  const [png, setPng] = useState<{url: string; file: File}>();
  const [warning, setWarning] = useState('');
  useEffect(() => {
    let active = true;
    let url = '';
    renderMedal(medal).then(blob => {
      if (!active) return;
      const file = new File([blob], medal.name + '-' + medal.title + '.png', {type:'image/png'});
      url = URL.createObjectURL(blob);
      setPng({url,file});
    }).catch(() => { if (active) setWarning('图片导出失败，请截屏保存。'); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [medal]);

  async function share() {
    if (!png) return;
    try {
      await navigator.share({files:[png.file]});
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) setWarning('请先保存图片，再从相册分享。');
    }
  }

  return <ScoreDialog title={medal.name + ' · ' + medal.title} busy={false} onDismiss={close}>
    <img className="mx-auto mb-3 max-h-[54dvh] max-w-full rounded-2xl shadow-md"
      alt={medal.name + ' ' + medal.title + ' ' + medalDate(medal)} src={png?.url ?? artwork(medal)}/>
    <div className="flex flex-wrap justify-center gap-2">
      {png && <a className={action} download={png.file.name} href={png.url}><Download size={17}/>保存图片</a>}
      {png && canShareFile(png.file) &&
        <button className={action} type="button" onClick={share}><Share2 size={17}/>分享</button>}
    </div>
    <div className={'mt-3 text-center ' + small}>
      <p>{medal.source === 'pb' ? '凭个人 PB 补发，未标注突破日期。' :
        medal.source === 'claim' ? '由本人补领，卡面标注认领日。' :
        medal.course + ' · 取最早可核实的达标球卡日期。'}</p>
      {png && <p>iPhone 也可长按图片保存到照片。</p>}
      {warning && <p role="status">{warning}</p>}
    </div>
  </ScoreDialog>;
}

function ClaimPanel({name, earned, submit, refresh}: {
  name: string; earned: Medal[]; submit: (claim: Claim) => Promise<void>; refresh: () => void;
}) {
  const [pars,setPars] = useState('');
  const [birdies,setBirdies] = useState('');
  const [review,setReview] = useState(false);
  const [busy,setBusy] = useState(false);
  const [failed,setFailed] = useState(false);
  const options = [
    {kind:'pars',label:'单场最多帕',value:pars,set:setPars},
    {kind:'birdies',label:'单场最多鸟',value:birdies,set:setBirdies},
  ] as const;
  const newTitles = options.flatMap(({kind,value}) =>
    Array.from({length:Number(value)}, (_,i) => i+1)
      .filter(n => !earned.some(m=>m.kind===kind && m.threshold===n))
      .map(n => medalTitle(kind,n)));
  async function confirm() {
    if (busy || failed || !pars || !birdies) return;
    setBusy(true);
    try { await submit({pars:Number(pars),birdies:Number(birdies)}); }
    catch { setFailed(true); setBusy(false); }
  }
  return <section data-update-draft={pars || birdies ? '' : undefined}
    className="space-y-2 rounded-2xl border border-[#D4B66C]/60 bg-[#FFF9EA] p-3">
    <h4 className="font-bold text-[#714511]">补领历史奖章 · 仅限本人一次</h4>
    <p className={small}>只补过去未记录的 18 洞实战。两项可来自不同场次，选最高数量即可逐级补齐。已有球卡自动发放。</p>
    <div className="grid gap-2 min-[390px]:grid-cols-2">
      {options.map(({kind,label,value,set})=>{
        const known = earned.filter(m=>m.kind===kind).length;
        return <label key={kind} className="min-w-0 text-xs font-bold">{label} · 已获 {known} 枚
          <select className={field+' mt-1'} aria-label={label} disabled={busy || failed}
            value={value} onChange={e=>set(e.target.value)}>
            <option value="">请选择</option>
            <option value="0">无需补领</option>
            {Array.from({length:18-known},(_,i)=>known+i+1).map(n=>
              <option value={n} key={n}>{n} {kind==='pars'?'个帕':'只鸟'}</option>)}
          </select>
        </label>;
      })}
    </div>
    <button type="button" className={action+' w-full'} disabled={!pars || !birdies || busy || failed}
      onClick={()=>setReview(true)}>核对认领清单</button>
    <p className={small}>也可以先看奖章，下次再补。确认后不能重填，今后凭球卡继续解锁。</p>
    {review && <ScoreDialog title={name+' · 确认历史奖章'} busy={busy} onDismiss={()=>setReview(false)}>
      <p className="mb-2 font-bold">{newTitles.length ? '将补发 '+newTitles.length+' 枚奖章' : '不补领历史奖章'}</p>
      {newTitles.length > 0 && <p className="mb-3 text-sm">{newTitles.join('、')}</p>}
      <p className="mb-4 text-sm text-amber-900">确认后会用掉唯一一次补领机会。已获奖章不受影响，补领卡片标注认领日，球友可见。</p>
      {failed ? <button type="button" className={action} onClick={refresh}>未确认结果，重新读取档案</button> :
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="min-h-11 rounded-xl border px-4" onClick={()=>setReview(false)}>返回修改</button>
          <button type="button" disabled={busy} className={action} onClick={confirm}>
            {busy ? '保存中…' : newTitles.length ? '确认并领取' : '确认放弃补领'}
          </button>
        </div>}
    </ScoreDialog>}
    {failed && <button type="button" className={action} onClick={refresh}>重新读取认领结果</button>}
  </section>;
}

export function CareerHall({members,cards,user,onLogin}: {
  members: SquadMember[]; cards: Card[]; user: AuthUser | null; onLogin: () => void;
}) {
  const me = user?.squadMemberId;
  const [chosen, setChosen] = useState(me ?? members[0].id);
  const member = members.find(m=>m.id===chosen) ?? members[0];
  const [book,setBook] = useState<MedalBook>();
  const [error,setError] = useState(false);
  const [revision,setRevision] = useState(0);
  const [selected,setSelected] = useState<Medal>();
  const local = STORAGE_MODE === 'local';
  function refresh() {
    setBook(undefined);
    setError(false);
    setRevision(r=>r+1);
  }
  useEffect(() => {
    if (me) setChosen(me);
  }, [me]);
  useEffect(() => {
    if (local) return;
    let active = true;
    setError(false);
    setBook(undefined);
    getMedalBook(user).then(data => { if (active) { setError(false); setBook(data); } })
      .catch(()=>{ if (active) setError(true); });
    return () => { active=false; };
  },[user?.id,user?.squadMemberId,revision,local]);

  const record = book?.members[member.id];
  const earned = careerMedals(member,cards,record);
  const name = member.id.toUpperCase();
  const own = me === member.id;
  return <>
    <h3 className="pr-10 text-lg font-bold">生涯荣誉殿堂</h3>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0E3B2B] p-3 text-white">
      <div>
        <p className="flex items-center gap-1.5 font-bold text-[#FFE09A]"><MedalIcon size={17}/>{name}{(local || book) ? ' · ' + earned.length + ' 枚' : ''}</p>
        <p className="mt-1 text-xs">实战 PB {member.pb} 杆</p>
      </div>
      <select aria-label="查看球友生涯奖章" className={field+' !w-auto'} value={member.id} onChange={e=>setChosen(e.target.value)}>
        {members.map(m=><option key={m.id} value={m.id}>{m.id===me?'我的奖章':m.id.toUpperCase()}</option>)}
      </select>
    </div>
    {error && <button type="button" className={action} onClick={refresh}>奖章档案未同步，点击重试</button>}
    {!local && !book && !error && <p role="status">正在核对生涯档案…</p>}
    {local && <p className={small}>本机仅预览。请在云端登录后补领历史奖章。</p>}
    {!user && <button type="button" className={action} onClick={onLogin}>登录后补领我的奖章</button>}
    {user && !me && <p className={small}>仅绑定球友档案的账号可补领本人奖章。</p>}
    {own && book && book.me!==me && <p className={small}>未核实登录身份，请重新登录后认领。</p>}
    {own && book?.me===me && record && !record.claimedOn &&
      <ClaimPanel name={name} earned={earned} refresh={refresh} submit={async claim=>setBook(await getMedalBook(user,claim))}/>}
    {own && record?.claimedOn && <p role="status" className={small}>已于 {record.claimedOn} 确认历史奖章。新成绩会自动解锁后续奖章。</p>}
    {(local || book) && <>
      <p className={small}>点奖章可保存专属图片。原有 PB 补发不写日期。实战取最早达标球卡日，历史补领标注认领日。</p>
      {series.map(({kind,label,levels})=>{
        const medals = earned.filter(m=>m.kind===kind).reverse();
        const next = levels[medals.length];
        return <section key={kind} className="space-y-2 border-t border-green-900/10 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h4 className="font-bold">{label} · {medals.length} 枚</h4>
            <span className={small}>{next ? '下一枚 · '+medalTitle(kind,next) : '全部集齐'}</span>
          </div>
          {medals.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {medals.map(m=><button key={m.threshold} type="button" aria-label={name+' · '+m.title+'奖章'}
              onClick={()=>setSelected(m)} className="min-w-0 rounded-xl text-left transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-amber-500">
              <img loading="lazy" alt="" width="1080" height="1440" className="mb-2 w-full rounded-xl shadow-md" src={artwork(m)}/>
              <strong className="block text-sm">{m.title}</strong>
              <span className={small}>{medalDate(m) || 'PB 自动补发'}</span>
            </button>)}
          </div> : <p className={small}>{kind==='score'?'18 洞总杆低于 100 杆即可解锁。':kind==='pars'?'打出一个标准杆即可解锁。':'抓到一只小鸟即可解锁。'}</p>}
        </section>;
      })}
    </>}
    {selected && <MedalView medal={selected} close={()=>setSelected(undefined)}/>}
  </>;
}

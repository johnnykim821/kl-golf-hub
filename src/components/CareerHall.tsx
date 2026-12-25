import { useEffect, useState } from 'react';
import { Download, Lock, Medal as MedalIcon, Share2, Sparkles } from 'lucide-react';
import { getMedalBook, STORAGE_MODE } from '../services/golfBackend';
import type { AuthUser, MastersScoreEntry, SquadMember } from '../types';
import type { Card } from '../utils/club';
import {
  careerMedals,
  medalDate,
  medalTitle,
  RARITY_META,
  series,
  type Claim,
  type Medal,
  type MedalBook,
  type MedalKind,
  type MedalRarity,
} from '../utils/careerMedals';
import { publicCards } from '../utils/mastersFinals';
import { activeSeason } from '../utils/season';
import { artwork, renderMedal } from '../utils/medalArtwork';
import { ScoreDialog } from './ScoreDialog';

const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0E3B2B] px-4 py-2 text-sm font-bold text-white disabled:opacity-50';
const field = 'w-full min-w-0 rounded-lg border border-[#0E3B2B]/20 bg-white px-2 py-2 text-base text-[#0E3B2B]';
const small = 'text-xs leading-relaxed text-[#52695D]';
const RARITY_ORDER: MedalRarity[] = ['mythic', 'legendary', 'epic', 'rare', 'common'];

function canShareFile(file: File) {
  try {
    return typeof navigator !== 'undefined' && Boolean(navigator.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
}

function MedalView({ medal, close }: { medal: Medal; close: () => void }) {
  const [png, setPng] = useState<{ url: string; file: File }>();
  const [warning, setWarning] = useState('');
  useEffect(() => {
    let active = true;
    let url = '';
    renderMedal(medal)
      .then(blob => {
        if (!active) return;
        const holder = medal.partner ? `${medal.name}x${medal.partner}` : medal.name;
        const file = new File([blob], `${holder}-${medal.title}.png`, { type: 'image/png' });
        url = URL.createObjectURL(blob);
        setPng({ url, file });
      })
      .catch(() => {
        if (active) setWarning('图片导出失败，请截屏保存。');
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [medal]);

  async function share() {
    if (!png) return;
    try {
      await navigator.share({ files: [png.file] });
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) setWarning('请先保存图片，再从相册分享。');
    }
  }

  const rarity = RARITY_META[medal.rarity];
  return (
    <ScoreDialog title={`${medal.partner ? `${medal.name} × ${medal.partner}` : medal.name} · ${medal.title}`} busy={false} onDismiss={close}>
      <img
        className="mx-auto mb-3 max-h-[54dvh] max-w-full rounded-2xl shadow-md"
        alt={`${medal.name} ${medal.title} ${medalDate(medal)}`}
        src={png?.url ?? artwork(medal)}
      />
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-xs">
        <span className={`rounded-full border px-2.5 py-0.5 font-bold ${rarity.badgeClass}`}>{rarity.label}</span>
        {medal.partner && <span className="rounded-full border border-[#C59B42]/50 bg-[#FFF9EA] px-2.5 py-0.5 font-bold text-[#714511]">双人专属纪念卡</span>}
        {medal.detail && <span className="rounded-full bg-[#F1F6F2] px-2.5 py-0.5 font-semibold text-[#143D30]">{medal.detail}</span>}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {png && (
          <a className={action} download={png.file.name} href={png.url}>
            <Download size={17} />保存纪念卡
          </a>
        )}
        {png && canShareFile(png.file) && (
          <button className={action} type="button" onClick={share}>
            <Share2 size={17} />分享发群
          </button>
        )}
      </div>
      <div className={'mt-3 text-center ' + small}>
        <p>
          {medal.source === 'pb'
            ? '凭个人 PB 自动补发，未虚构突破日期。'
            : medal.source === 'claim'
              ? '由本人一次性历史补领，卡面标注认领日。'
              : medal.source === 'event'
                ? `${medal.course ? medal.course + ' · ' : ''}官方赛事 / 赛季结算颁发。`
                : `${medal.course ? medal.course + ' · ' : ''}取最早可核实的达标球卡日期。`}
        </p>
        {png && <p>iPhone 也可长按图片保存到照片。</p>}
        {warning && <p role="status">{warning}</p>}
      </div>
    </ScoreDialog>
  );
}

function ClaimPanel({
  name,
  earned,
  needBasic,
  needRare,
  submit,
  refresh,
}: {
  name: string;
  earned: Medal[];
  needBasic: boolean;
  needRare: boolean;
  submit: (claim: Claim) => Promise<void>;
  refresh: () => void;
}) {
  const [pars, setPars] = useState('');
  const [birdies, setBirdies] = useState('');
  const [eagle, setEagle] = useState('');
  const [hio, setHio] = useState('');
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const basicOptions = [
    { kind: 'pars', label: '单场最多帕', value: pars, set: setPars },
    { kind: 'birdies', label: '单场最多鸟', value: birdies, set: setBirdies },
  ] as const;

  const rareOptions = [
    { key: 'eagle', label: '历史抓鹰（神雕大侠）', value: eagle, set: setEagle },
    { key: 'hio', label: '一杆进洞（天选之人）', value: hio, set: setHio },
  ] as const;

  const unlockedBasic = earned.filter(m => m.unlocked && (m.kind === 'pars' || (m.kind === 'birdies' && m.threshold <= 18)));
  const alreadyEagle = earned.some(m => m.id === 'birdies-eagle' && m.unlocked);
  const alreadyHio = earned.some(m => m.id === 'birdies-hio' && m.unlocked);

  const ready = (!needBasic || (Boolean(pars) && Boolean(birdies))) && (!needRare || (Boolean(eagle) && Boolean(hio)));
  const hasDraft = Boolean(pars || birdies || eagle || hio);

  const newTitles: string[] = [];
  if (needBasic) {
    for (const { kind, value } of basicOptions) {
      for (let n = 1; n <= Number(value || 0); n++) {
        if (!unlockedBasic.some(m => m.kind === kind && m.threshold === n)) {
          newTitles.push(medalTitle(kind, n));
        }
      }
    }
  }
  if (needRare) {
    if (eagle === 'yes' && !alreadyEagle) newTitles.push('神雕大侠（首次抓鹰）');
    if (hio === 'yes' && !alreadyHio) newTitles.push('天选之人（一杆进洞）');
  }

  async function confirm() {
    if (busy || failed || !ready) return;
    setBusy(true);
    try {
      const payload: Claim = {};
      if (needBasic) {
        payload.pars = Number(pars);
        payload.birdies = Number(birdies);
      }
      if (needRare) {
        payload.eagle = eagle === 'yes';
        payload.holeInOne = hio === 'yes';
      }
      await submit(payload);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <section
      data-update-draft={hasDraft ? '' : undefined}
      className="space-y-2.5 rounded-2xl border border-[#D4B66C]/60 bg-[#FFF9EA] p-3.5"
    >
      <h4 className="font-bold text-[#714511]">
        {needBasic ? '补领历史奖章 · 仅限本人一次' : '补领稀有高光 · 仅限本人一次'}
      </h4>
      <p className={small}>
        {needBasic
          ? '只补过去未记录的 18 洞实战（帕与鸟可来自不同场次，选最高数逐级补齐；老鹰与一杆进洞按实情选择）。已有球卡自动发放。'
          : '你已完成帕/鸟历史确认，现可额外一次性补领历史上打出的抓鹰（神雕大侠）与一杆进洞（天选之人）。'}
      </p>

      {needBasic && (
        <div className="grid gap-2 min-[390px]:grid-cols-2">
          {basicOptions.map(({ kind, label, value, set }) => {
            const known = unlockedBasic.filter(m => m.kind === kind).length;
            return (
              <label key={kind} className="min-w-0 text-xs font-bold">
                {label} · 已获 {known} 枚
                <select
                  className={field + ' mt-1'}
                  aria-label={label}
                  disabled={busy || failed}
                  value={value}
                  onChange={e => set(e.target.value)}
                >
                  <option value="">请选择</option>
                  <option value="0">无需补领</option>
                  {Array.from({ length: Math.max(0, 18 - known) }, (_, i) => known + i + 1).map(n => (
                    <option value={n} key={n}>
                      {n} {kind === 'pars' ? '个帕' : '只鸟'}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      )}

      {needRare && (
        <div className="grid gap-2 min-[390px]:grid-cols-2">
          {rareOptions.map(({ key, label, value, set }) => (
            <label key={key} className="min-w-0 text-xs font-bold">
              {label}
              <select
                className={field + ' mt-1'}
                aria-label={label}
                disabled={busy || failed}
                value={value}
                onChange={e => set(e.target.value)}
              >
                <option value="">请选择</option>
                <option value="no">暂无，无需补领</option>
                <option value="yes">历史打出过，补领</option>
              </select>
            </label>
          ))}
        </div>
      )}

      <button
        type="button"
        className={action + ' w-full'}
        disabled={!ready || busy || failed}
        onClick={() => setReview(true)}
      >
        核对认领清单
      </button>
      <p className={small}>也可以先逛殿堂，下次再补。确认后不可重填，今后凭球卡自动解锁。</p>

      {review && (
        <ScoreDialog title={`${name} · 确认历史奖章`} busy={busy} onDismiss={() => setReview(false)}>
          <p className="mb-2 font-bold">
            {newTitles.length ? `将补发 ${newTitles.length} 枚奖章` : '不补领历史奖章'}
          </p>
          {newTitles.length > 0 && <p className="mb-3 text-sm">{newTitles.join('、')}</p>}
          <p className="mb-4 text-sm text-amber-900">
            确认后会用掉唯一一次补领机会。已获奖章不受影响，补领纪念卡标注认领日，全队可见。
          </p>
          {failed ? (
            <button type="button" className={action} onClick={refresh}>
              未确认结果，重新读取档案
            </button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                className="min-h-11 rounded-xl border px-4"
                onClick={() => setReview(false)}
              >
                返回修改
              </button>
              <button type="button" disabled={busy} className={action} onClick={confirm}>
                {busy ? '保存中…' : newTitles.length ? '确认并领取' : '确认放弃补领'}
              </button>
            </div>
          )}
        </ScoreDialog>
      )}
      {failed && (
        <button type="button" className={action} onClick={refresh}>
          重新读取认领结果
        </button>
      )}
    </section>
  );
}

export function CareerHall({
  members,
  cards,
  finals = [],
  today,
  user,
  onLogin,
}: {
  members: SquadMember[];
  cards: Card[];
  finals?: MastersScoreEntry[];
  today?: string;
  user: AuthUser | null;
  onLogin: () => void;
}) {
  const me = user?.squadMemberId;
  const [chosen, setChosen] = useState(me ?? members[0].id);
  const member = members.find(m => m.id === chosen) ?? members[0];
  const [book, setBook] = useState<MedalBook>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Medal>();
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [seriesFilter, setSeriesFilter] = useState<'all' | MedalKind>('all');
  const local = STORAGE_MODE === 'local';

  function refresh() {
    setBook(undefined);
    setError(false);
    setRevision(r => r + 1);
  }

  useEffect(() => {
    if (me) setChosen(me);
  }, [me]);

  useEffect(() => {
    if (local) return;
    let active = true;
    setError(false);
    setBook(undefined);
    getMedalBook(user)
      .then(data => {
        if (active) {
          setError(false);
          setBook(data);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.squadMemberId, revision, local]);

  const record = book?.members[member.id];
  const allMedals = careerMedals(member, cards, record, {
    members,
    historyMap: book?.members,
    finals,
    today,
  });
  const unlockedMedals = allMedals.filter(m => m.unlocked);
  const finalsRevealed2026 = publicCards(finals).scores.length > 0;
  const currentSeasonNum = activeSeason(
    today ?? (cards.at(-1)?.date ?? '2026-12-25'),
    new Set<number>(finalsRevealed2026 ? [2026] : []),
  );
  const name = member.id.toUpperCase();
  const own = me === member.id;
  const canShowGallery = local || Boolean(book);

  const needBasic = Boolean(own && book?.me === me && record && !record.claimedOn);
  const needRare = Boolean(own && book?.me === me && book?.supportsRareClaim && record && !record.rareClaimedOn);
  const fullyClaimed = Boolean(
    own && record?.claimedOn && (!book?.supportsRareClaim || record.rareClaimedOn),
  );

  const visibleSeries = seriesFilter === 'all' ? series : series.filter(s => s.kind === seriesFilter);

  return (
    <>
      <h3 className="pr-10 text-lg font-bold">生涯荣誉殿堂 · 高尔夫武林榜</h3>
      <div className="space-y-2.5 rounded-xl bg-[#0E3B2B] p-3.5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 font-bold text-[#FFE09A]">
              <MedalIcon size={17} />
              {name}
              {canShowGallery ? ` · 已解锁 ${unlockedMedals.length} / ${allMedals.length} 枚` : ''}
            </p>
            <p className="mt-1 text-xs text-white/80">实战 PB {member.pb} 杆 · 当前 {currentSeasonNum} 赛季 · 七大武林系列 · 五级稀有度</p>
          </div>
          <select
            aria-label="查看球友生涯奖章"
            className={field + ' !w-auto'}
            value={member.id}
            onChange={e => setChosen(e.target.value)}
          >
            {members.map(m => (
              <option key={m.id} value={m.id}>
                {m.id === me ? '我的奖章' : m.id.toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        {canShowGallery && (
          <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-2 text-[11px]">
            {RARITY_ORDER.map(r => {
              const count = unlockedMedals.filter(m => m.rarity === r).length;
              return (
                <span
                  key={r}
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-white/90"
                >
                  <Sparkles size={11} className="text-[#FFE09A]" />
                  {RARITY_META[r].label} {count}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {error && (
        <button type="button" className={action} onClick={refresh}>
          奖章档案未同步，点击重试
        </button>
      )}
      {!local && !book && !error && <p role="status">正在核对武林生涯档案…</p>}
      {local && <p className={small}>本机仅预览。请在云端登录后补领历史奖章。</p>}
      {!user && (
        <button type="button" className={action} onClick={onLogin}>
          登录后补领我的奖章
        </button>
      )}
      {user && !me && <p className={small}>仅绑定球友档案的账号可补领本人奖章。</p>}
      {own && book && book.me !== me && <p className={small}>未核实登录身份，请重新登录后认领。</p>}

      {(needBasic || needRare) && (
        <ClaimPanel
          name={name}
          earned={allMedals}
          needBasic={needBasic}
          needRare={needRare}
          refresh={refresh}
          submit={async claim => setBook(await getMedalBook(user, claim))}
        />
      )}

      {fullyClaimed && record && (
        <p role="status" className={small}>
          已于 {record.rareClaimedOn || record.claimedOn} 完成历史奖章确认。新成绩会自动解锁后续奖章。
        </p>
      )}

      {canShowGallery && (
        <>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', `全部 (${allMedals.length})`],
                  ['unlocked', `已解锁 (${unlockedMedals.length})`],
                  ['locked', `待解锁 (${allMedals.length - unlockedMedals.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={statusFilter === key}
                  onClick={() => setStatusFilter(key)}
                  className="rounded-full border border-[#14533C]/25 px-3 py-1 text-xs font-semibold transition aria-pressed:border-[#0E3B2B] aria-pressed:bg-[#0E3B2B] aria-pressed:text-white"
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={seriesFilter === 'all'}
                onClick={() => setSeriesFilter('all')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 aria-pressed:border-[#C59B42] aria-pressed:bg-[#FFF8E6] aria-pressed:text-[#714511]"
              >
                全部七大系列
              </button>
              {series.map(s => {
                const items = allMedals.filter(m => m.kind === s.kind);
                const got = items.filter(m => m.unlocked).length;
                return (
                  <button
                    key={s.kind}
                    type="button"
                    aria-pressed={seriesFilter === s.kind}
                    onClick={() => setSeriesFilter(s.kind)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 aria-pressed:border-[#C59B42] aria-pressed:bg-[#FFF8E6] aria-pressed:text-[#714511]"
                  >
                    {s.label} {got}/{items.length}
                  </button>
                );
              })}
            </div>
          </div>

          <p className={small}>
            点击已解锁奖章可放大保存专属纪念卡发群。PB 自动补发不虚构日期；交锋奖章仅计已核实同组；年度奖章在自然年结束后结算。
          </p>

          {visibleSeries.map(({ kind, label }) => {
            const items = allMedals.filter(m => m.kind === kind);
            const gotCount = items.filter(m => m.unlocked).length;
            const filtered = items.filter(m =>
              statusFilter === 'all' ? true : statusFilter === 'unlocked' ? m.unlocked : !m.unlocked,
            );
            const ordered = [
              ...filtered.filter(m => m.unlocked).reverse(),
              ...filtered.filter(m => !m.unlocked),
            ];
            return (
              <section key={kind} className="space-y-2.5 border-t border-green-900/10 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h4 className="font-bold">
                    {label} · {gotCount}/{items.length} 枚
                  </h4>
                  <span className={small}>
                    {gotCount === items.length ? '本系列全图鉴集齐' : `尚有 ${items.length - gotCount} 枚可冲击`}
                  </span>
                </div>

                {ordered.length ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                    {ordered.map(m => {
                      const rarity = RARITY_META[m.rarity];
                      if (m.unlocked) {
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-label={`${name} · ${m.title}奖章`}
                            onClick={() => setSelected(m)}
                            className="group flex min-w-0 flex-col rounded-xl text-left transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-amber-500"
                          >
                            <img
                              loading="lazy"
                              alt=""
                              width="1080"
                              height="1440"
                              className="mb-2 w-full rounded-xl shadow-md"
                              src={artwork(m)}
                            />
                            <div className="flex items-center justify-between gap-1">
                              <strong className="truncate text-sm text-[#0E3B2B]">{m.title}</strong>
                              <span
                                className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${rarity.badgeClass}`}
                              >
                                {rarity.label}
                              </span>
                            </div>
                            <span className="text-[11px] font-medium text-[#3B594B]">
                              {m.partner ? `${m.name} × ${m.partner}` : m.subtitle}
                            </span>
                            <span className={small}>{medalDate(m) || 'PB 自动补发'}</span>
                          </button>
                        );
                      }

                      return (
                        <div
                          key={m.id}
                          className="flex min-w-0 flex-col rounded-xl border border-dashed border-slate-300/90 bg-slate-50/80 p-2 text-left"
                        >
                          <div className="relative mb-2 w-full overflow-hidden rounded-lg">
                            <img
                              loading="lazy"
                              alt=""
                              width="1080"
                              height="1440"
                              className="w-full rounded-lg opacity-55 grayscale"
                              src={artwork(m)}
                            />
                            <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-full bg-slate-900/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                              <Lock size={10} />未解锁
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <strong className="truncate text-sm text-slate-700">{m.title}</strong>
                            <span
                              className={`shrink-0 rounded-full border bg-white px-1.5 py-0.5 text-[10px] font-bold ${rarity.badgeClass}`}
                            >
                              {rarity.label}
                            </span>
                          </div>
                          <span className="text-[11px] font-medium text-slate-500">{m.subtitle}</span>
                          {m.progress && <span className="mt-1 text-[11px] leading-snug text-slate-500">{m.progress}</span>}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className={small}>当前筛选下暂无该系列奖章。</p>
                )}
              </section>
            );
          })}
        </>
      )}

      {selected && <MedalView medal={selected} close={() => setSelected(undefined)} />}
    </>
  );
}

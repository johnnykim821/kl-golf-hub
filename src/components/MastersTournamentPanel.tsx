import { useState } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import type {
  AuthUser, EventCheerEntry, MastersPublicState, SquadMember, WeeklyBookingRecord,
} from '../types';
import { computeMastersLockInfo, STORAGE_MODE } from '../services/golfBackend';
import { COMPETITORS, FINAL_CONFIG } from '../utils/mastersFinals';
import { MastersTeeTimes } from './MastersTeeTimes';
import { MastersScoreboardPanel } from './MastersScoreboardPanel';
import { MastersBettingPanel } from './MastersBettingPanel';
import { EventCheersPanel } from './EventCheersPanel';

interface MastersTournamentPanelProps {
  members: (SquadMember & { isClaimed: boolean; roundCount: number })[];
  mastersState?: MastersPublicState;
  booking?: WeeklyBookingRecord;
  eventCheers: EventCheerEntry[];
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshState: () => Promise<void>;
  onFlash: (msg: string) => void;
  onScoresUpdated: (state: MastersPublicState) => void;
  onScoreDraftChange: (dirty: boolean) => void;
}

const EMPTY_TALLY = {
  totalVoters: 0, dateCounts: {}, formatCounts: {}, handicapCounts: {}, pairingStrategyCounts: {}, pairCounts: {},
};

export function MastersTournamentPanel({
  members, mastersState, booking, eventCheers, currentUser, onOpenAuth, onRefreshState,
  onFlash, onScoresUpdated, onScoreDraftChange,
}: MastersTournamentPanelProps) {
  const [refreshing, setRefreshing] = useState(false);
  const state: MastersPublicState = {
    eventId: 'masters-2026',
    tally: EMPTY_TALLY,
    ...mastersState,
    config: FINAL_CONFIG,
    signups: Object.fromEntries(COMPETITORS.map((id) => [id, { status: 'in' }])),
  };
  const lockInfo = computeMastersLockInfo(state);
  const common = { currentUser, onOpenAuth, onRefreshState, onFlash };

  return (
    <section id="masters-2026-panel" className="scroll-mt-36 overflow-hidden rounded-2xl border-2 border-[#C59B42]/60 bg-white shadow-md">
      <div className="bg-gradient-to-r from-[#0A2E21] to-[#14533C] px-4 py-5 text-white sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#E5C16C]">
              <Trophy className="h-4 w-4" /> 2026 年终总决赛 · 12 月 26 日 周六
            </div>
            <h2 className="mt-1 font-serif text-2xl font-bold">Bukit Jalil Masters</h2>
          </div>
          <button type="button" disabled={refreshing} onClick={async () => {
            setRefreshing(true);
            try { await onRefreshState(); } finally { setRefreshing(false); }
          }} className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 px-3 py-2 text-xs hover:bg-white/10">
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> 刷新成绩与订场
          </button>
        </div>
        <p className="mt-3 text-sm font-semibold text-[#F4E3B2]">6 人参赛 · 3 支双人队 · LJ 同场打球，不计排名及奖罚</p>
        <p className="mt-2 text-sm leading-relaxed">个人净杆 = 总杆 − 让杆。团队按两人净杆之和从低到高排名。冠军队两人免罚，其余四人中个人排名靠后的三人受罚。</p>
        <p className="mt-1 text-xs leading-relaxed text-[#D1E4D9]">同净杆先比后九，再比让杆，均为低者优先。团队同分比两人后九合计。仍同分且影响奖罚时待裁定。</p>
      </div>
      <div className="space-y-5 p-3 sm:p-5">
        <MastersTeeTimes booking={booking} />
        {STORAGE_MODE === 'local' && (
          <p className="text-xs text-amber-800">当前为本机模式，成绩仅保存在本浏览器。</p>
        )}
        {STORAGE_MODE === 'supabase' && !mastersState && (
          <p role="status" className="text-xs text-amber-800">尚未读到云端成绩，请刷新后核对。</p>
        )}
        <MastersScoreboardPanel
          state={state} {...common} onScoresUpdated={onScoresUpdated} onScoreDraftChange={onScoreDraftChange}
        />
        <MastersBettingPanel members={members} mastersState={state} lockInfo={lockInfo} {...common} />
        <EventCheersPanel
          eventKey="masters-2026"
          eventLabel="2026 年终总决赛 · Bukit Jalil Masters"
          members={members}
          participantStatusMap={Object.fromEntries(members.map((m) => [m.id, 'playing']))}
          eventCheers={eventCheers}
          isCoreNonParticipant={false}
          coreNeedRsvpOutHint="本场助威由场外球友参与。"
          variant="masters"
          {...common}
        />
      </div>
    </section>
  );
}

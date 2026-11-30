import { useState } from 'react';
import { Newspaper, Map, Flag, Trophy, Compass, Wifi, Gamepad2 } from 'lucide-react';
import newsJson from './data/news.json';
import coursesJson from './data/courses.json';
import bukitJalilJson from './data/bukitJalil.json';
import squadJson from './data/squad.json';
import type { BukitJalilData, CoursesData, NewsData, SquadData } from './types';
import { NewsSection } from './components/NewsSection';
import { CoursesSection } from './components/CoursesSection';
import { BukitJalilSection } from './components/BukitJalilSection';
import { SquadSection } from './components/SquadSection';
import { GolfGameSection } from './components/GolfGameSection';

type TabId = 'news' | 'courses' | 'bukit-jalil' | 'squad' | 'game';

const NAV_TABS: { id: TabId; label: string; shortLabel: string; icon: typeof Newspaper }[] = [
  { id: 'news', label: '每日高球速报', shortLabel: '每日速报', icon: Newspaper },
  { id: 'courses', label: '吉隆坡球场地图', shortLabel: 'KL球场', icon: Map },
  { id: 'bukit-jalil', label: 'Bukit Jalil 主场', shortLabel: '主场18洞', icon: Flag },
  { id: 'squad', label: '周六球友 & 破90', shortLabel: '球友战绩', icon: Trophy },
  { id: 'game', label: '18洞高球小游戏', shortLabel: '打18洞', icon: Gamepad2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('courses');

  const newsData = newsJson as NewsData;
  const coursesData = coursesJson as CoursesData;
  const bukitJalilData = bukitJalilJson as BukitJalilData;
  const squadData = squadJson as SquadData;

  return (
    <div className="min-h-screen bg-[#F6F4EC] text-[#18241E]">
      {/* Top Augusta Green Header */}
      <header className="sticky top-0 z-30 border-b border-[#C59B42]/30 bg-[#0E3B2B] text-[#F6F4EC] shadow-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex items-center justify-between py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#C59B42]/50 bg-[#14533C] text-[#E5C16C] shadow-inner">
                <Compass className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold tracking-wide text-white sm:text-xl">
                    KL Fairway · 吉隆坡高球志
                  </h1>
                  <span className="hidden rounded-full bg-[#C59B42]/20 px-2 py-0.5 text-[10px] font-bold text-[#E5C16C] sm:inline-block">
                    The Tropika Bukit Jalil 出发
                  </span>
                </div>
                <p className="text-[11px] text-[#B8D2C3]">
                  PGA / LPGA / 欧巡 / 球具日更 · 吉隆坡球场按距离排行 · 周六破九小分队
                </p>
              </div>
            </div>

            <div className="hidden items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3 py-1.5 text-[11px] text-[#D7E8DF] md:flex">
              <Wifi className="h-3.5 w-3.5 text-emerald-300" />
              <span>中国免梯直连 · 零境外阻塞</span>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="-mb-px flex gap-1 overflow-x-auto pb-0.5">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`cursor-pointer inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition sm:px-4 sm:text-sm ${
                    active
                      ? 'border-[#E5C16C] text-[#E5C16C]'
                      : 'border-transparent text-[#BFD8CA] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {activeTab === 'news' && <NewsSection data={newsData} />}
        {activeTab === 'courses' && (
          <CoursesSection
            data={coursesData}
            onJumpToBukitJalil={() => setActiveTab('bukit-jalil')}
          />
        )}
        {activeTab === 'bukit-jalil' && <BukitJalilSection data={bukitJalilData} />}
        {activeTab === 'squad' && <SquadSection data={squadData} />}
        {activeTab === 'game' && <GolfGameSection />}
      </main>

      {/* Footer */}
      <footer className="mt-10 border-t border-[#14533C]/12 bg-white/70 py-6 text-center text-xs text-[#5B6E64]">
        <div className="mx-auto max-w-7xl px-4">
          <p className="font-semibold text-[#0E3B2B]">
            KL Fairway · 吉隆坡高球志 — 专为 The Tropika Bukit Jalil 球友打造
          </p>
          <p className="mt-1">
            纯静态构建 · 零 Google 字体/地图阻塞（中马直连）· 支持本地 Ollama (M4 Pro) & GitHub Actions 每日自动更新
          </p>
        </div>
      </footer>
    </div>
  );
}

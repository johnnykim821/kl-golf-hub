import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapPin,
  Navigation,
  Car,
  AlertTriangle,
  CloudRain,
  Star,
  Flag,
  Layers,
  CheckCircle2,
  Home,
} from 'lucide-react';
import type { CoursesData, GolfCourseWithDistance } from '../types';
import { sortCoursesFromOrigin } from '../utils/geo';
import { Course18HolePlansPanel } from './HoleBlueprintSvg';

interface CoursesSectionProps {
  data: CoursesData;
  onJumpToBukitJalil: () => void;
}

type MapStyle = 'amap' | 'satellite' | 'osm';
type TierFilter = 'ALL' | 'CHAMPIONSHIP' | 'VALUE' | 'RESORT' | 'CLASSIC';

const TILE_LAYERS: Record<
  MapStyle,
  { label: string; url: string; options: L.TileLayerOptions }
> = {
  amap: {
    label: '高德中文地图 (国内/大马直连)',
    url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
    options: {
      subdomains: ['1', '2', '3', '4'],
      maxZoom: 18,
      attribution: '&copy; 高德地图 AutoNavi',
    },
  },
  satellite: {
    label: '高清卫星航拍 (看球道/水障)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    options: {
      maxZoom: 18,
      attribution: '&copy; Esri World Imagery',
    },
  },
  osm: {
    label: 'OSM 标准地图',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap',
    },
  },
};

const TIER_LABEL: Record<GolfCourseWithDistance['tier'], string> = {
  HOME: '楼下主场',
  CHAMPIONSHIP: '锦标赛旗舰',
  RESORT: '度假综合',
  CLASSIC: '经典名场',
  VALUE: '超高性价比',
};

export function CoursesSection({ data, onJumpToBukitJalil }: CoursesSectionProps) {
  const sortedCourses = useMemo(
    () => sortCoursesFromOrigin(data.origin, data.courses),
    [data],
  );

  const [tierFilter, setTierFilter] = useState<TierFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string>(sortedCourses[0]?.id ?? 'bukit-jalil');
  const [mapStyle, setMapStyle] = useState<MapStyle>('amap');

  const filteredCourses = useMemo(() => {
    if (tierFilter === 'ALL') return sortedCourses;
    return sortedCourses.filter((c) => c.tier === tierFilter || (tierFilter === 'CHAMPIONSHIP' && c.id === 'klgcc'));
  }, [sortedCourses, tierFilter]);

  const selectedCourse = useMemo(
    () => sortedCourses.find((c) => c.id === selectedId) ?? sortedCourses[0],
    [sortedCourses, selectedId],
  );

  // Leaflet map refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const courseDetailRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const lineRef = useRef<L.Polyline | null>(null);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [data.origin.lat, data.origin.lng],
      zoom: 12,
      scrollWheelZoom: false,
    });

    const initialTile = L.tileLayer(TILE_LAYERS.amap.url, TILE_LAYERS.amap.options).addTo(map);
    tileLayerRef.current = initialTile;
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [data.origin.lat, data.origin.lng]);

  // Switch map tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = TILE_LAYERS[mapStyle];
    tileLayerRef.current = L.tileLayer(cfg.url, cfg.options).addTo(map);
  }, [mapStyle]);

  // Render origin marker, course markers, and distance line
  useEffect(() => {
    const map = mapRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (lineRef.current) {
      map.removeLayer(lineRef.current);
      lineRef.current = null;
    }

    // Origin Home Pin: The Tropika Bukit Jalil
    const homeIcon = L.divIcon({
      className: '',
      html: `<div class="golf-pin-badge" style="width:34px;height:34px;background:#C59B42;color:#0E3B2B;font-size:12px;">家</div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
    L.marker([data.origin.lat, data.origin.lng], { icon: homeIcon, zIndexOffset: 1000 })
      .addTo(group)
      .bindPopup(
        `<div style="min-width:190px">
          <div style="font-weight:700;color:#0E3B2B;font-size:13px;">🏠 ${data.origin.name}</div>
          <div style="font-size:11px;color:#556;margin-top:3px;">距离计算原点 · Bukit Jalil</div>
        </div>`,
      );

    // Course Markers
    sortedCourses.forEach((course) => {
      const isSelected = course.id === selectedCourse?.id;
      const bg = isSelected
        ? '#C59B42'
        : course.id === 'klgcc' || course.isHome
          ? '#0E3B2B'
          : '#1D6B4E';
      const fg = isSelected ? '#0E3B2B' : '#FFFFFF';
      const size = isSelected ? 34 : 26;

      const icon = L.divIcon({
        className: '',
        html: `<div class="golf-pin-badge" style="width:${size}px;height:${size}px;background:${bg};color:${fg};">#${course.rank}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([course.lat, course.lng], {
        icon,
        zIndexOffset: isSelected ? 800 : 100,
      })
        .addTo(group)
        .on('click', () => setSelectedId(course.id));

      marker.bindPopup(
        `<div style="min-width:210px">
          <div style="font-size:11px;font-weight:700;color:#C59B42;">距离排行 #${course.rank} · ${course.distanceKm} km (${course.driveMinutes})</div>
          <div style="font-weight:700;color:#0E3B2B;font-size:13px;margin-top:2px;">${course.nameZh}</div>
          <div style="font-size:11px;color:#5B6D63;">${course.nameEn}</div>
          <div style="font-size:11px;color:#14533C;margin-top:5px;">平日: ${course.weekdayFee}<br/>周末: ${course.weekendFee}</div>
        </div>`,
      );

      if (isSelected) {
        // Draw dashed line from The Tropika to selected course
        lineRef.current = L.polyline(
          [
            [data.origin.lat, data.origin.lng],
            [course.lat, course.lng],
          ],
          {
            color: '#C59B42',
            weight: 3,
            dashArray: '6, 8',
            opacity: 0.9,
          },
        ).addTo(map);
      }
    });
  }, [sortedCourses, selectedCourse, data.origin]);

  // Smooth pan when user selects a course & scroll straight to the course info showcase below
  const handleSelectCourse = (course: GolfCourseWithDistance, scrollToDetail = false) => {
    setSelectedId(course.id);
    if (mapRef.current) {
      const bounds = L.latLngBounds(
        [data.origin.lat, data.origin.lng],
        [course.lat, course.lng],
      );
      mapRef.current.fitBounds(bounds, { padding: [55, 55], maxZoom: 14 });
    }
    if (scrollToDetail && typeof window !== 'undefined') {
      window.setTimeout(() => {
        const el = courseDetailRef.current;
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  return (
    <section className="space-y-6">
      {/* Origin Distance Banner */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF2DC] px-3 py-1 text-xs font-bold text-[#7A5913]">
              <Home className="h-3.5 w-3.5" />
              <span>已锚定住处原点：{data.origin.name}</span>
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#0E3B2B]">
              大吉隆坡高尔夫球场地图与攻略（按离家由近及远排序）
            </h2>
            <p className="mt-1 text-sm text-[#4B5E54]">
              收录 {sortedCourses.length} 座巴生谷代表性球场，全部根据 The Tropika Bukit Jalil 坐标实时计算距离并从近到远排列。
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleSelectCourse(sortedCourses[0], true)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#14533C]"
            >
              <Flag className="h-3.5 w-3.5 text-[#E5C16C]" />
              #1 最近 · Bukit Jalil
            </button>
            {sortedCourses.find((c) => c.id === 'klgcc') && (
              <button
                onClick={() =>
                  handleSelectCourse(sortedCourses.find((c) => c.id === 'klgcc')!, true)
                }
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#C59B42] bg-[#FAF7EE] px-3.5 py-2 text-xs font-bold text-[#6E4F0E] transition hover:bg-[#F3E9CE]"
              >
                <Star className="h-3.5 w-3.5 fill-[#C59B42] text-[#C59B42]" />
                直达旗舰 · KLGCC
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Full Ranked List from Nearest to Farthest (Placed First so User Picks a Course -> Auto-Jumps Below) */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-bold text-[#0E3B2B]">
              距离排行榜（起点：The Tropika Bukit Jalil）
            </h3>
            <p className="text-xs text-[#64786D]">
              点击任意球场，自动跳转到下方查看该球场详细攻略、地图连线与 18 洞逐洞平面图
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ALL', '全部球场'],
                ['CHAMPIONSHIP', '锦标赛旗舰'],
                ['VALUE', '高性价比'],
                ['RESORT', '度假/夜场'],
                ['CLASSIC', '经典名场'],
              ] as [TierFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTierFilter(id)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                  tierFilter === id
                    ? 'bg-[#0E3B2B] text-white'
                    : 'bg-[#F3F1E8] text-[#455A4F] hover:bg-[#E8F0EC]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredCourses.map((course) => {
            const active = course.id === selectedCourse?.id;
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => handleSelectCourse(course, true)}
                className={`cursor-pointer text-left rounded-xl border p-4 transition ${
                  active
                    ? 'border-[#C59B42] bg-[#FAF7EE] ring-2 ring-[#C59B42]/25'
                    : 'border-[#14533C]/12 bg-[#FCFBF8] hover:border-[#14533C]/35 hover:bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        course.isHome || course.id === 'klgcc'
                          ? 'bg-[#0E3B2B] text-[#E5C16C]'
                          : 'bg-[#E8F0EC] text-[#0E3B2B]'
                      }`}
                    >
                      {course.rank}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-[#14251D] line-clamp-1">
                        {course.nameZh}
                      </div>
                      <div className="text-[11px] text-[#6E8177] line-clamp-1">
                        {course.area} · {course.holes}洞
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono-num text-sm font-bold text-[#0E3B2B]">
                      {course.distanceKm} km
                    </div>
                    <div className="text-[10px] text-[#7B6024]">{course.driveMinutes}</div>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1">
                  {course.tags.map((tag) => (
                    <span
                      key={tag}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                        tag.includes('KL必打卡') || tag.includes('楼下主场')
                          ? 'bg-[#0E3B2B] text-[#F6F4EC]'
                          : 'bg-[#EEF2EF] text-[#3E5549]'
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-[#14533C]/10 pt-2 text-[11px] text-[#51665B]">
                  <span>周末 {course.weekendFee}</span>
                  <span className="font-mono-num text-[#9B7218]">★ {course.difficulty}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Course Info Card + 18-Hole Floor Plans (Scroll Target When Picking a Course) */}
      <div ref={courseDetailRef} className="scroll-mt-24 space-y-6">
        {/* Selected Course In-Depth Guide Card */}
        {selectedCourse && (
          <div className="flex flex-col justify-between rounded-2xl border border-[#14533C]/20 bg-white p-5 shadow-sm">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num rounded-md bg-[#0E3B2B] px-2 py-0.5 text-xs font-bold text-[#E5C16C]">
                      距离排行 #{selectedCourse.rank}
                    </span>
                    <span className="rounded-md bg-[#E8F0EC] px-2 py-0.5 text-xs font-semibold text-[#14533C]">
                      {TIER_LABEL[selectedCourse.tier]}
                    </span>
                  </div>
                  <h3 className="mt-2 text-xl font-bold text-[#0E3B2B]">
                    {selectedCourse.nameZh}
                  </h3>
                  <p className="text-xs font-medium text-[#64786D]">{selectedCourse.nameEn}</p>
                </div>
                <div className="rounded-xl bg-[#FAF7EE] px-3 py-2 text-right border border-[#C59B42]/30">
                  <div className="font-mono-num text-lg font-bold text-[#0E3B2B]">
                    {selectedCourse.distanceKm} km
                  </div>
                  <div className="flex items-center justify-end gap-1 text-[11px] text-[#7A5913]">
                    <Car className="h-3 w-3" />
                    {selectedCourse.driveMinutes}
                  </div>
                </div>
              </div>

              {/* Key Specs Grid */}
              <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F6F4EC] p-3.5 text-xs lg:grid-cols-4">
                <div>
                  <span className="text-[#64786D]">平日参考价</span>
                  <p className="mt-0.5 font-semibold text-[#18241E]">{selectedCourse.weekdayFee}</p>
                </div>
                <div>
                  <span className="text-[#64786D]">周末参考价</span>
                  <p className="mt-0.5 font-semibold text-[#0E3B2B]">{selectedCourse.weekendFee}</p>
                </div>
                <div>
                  <span className="text-[#64786D]">球洞 / 标准杆</span>
                  <p className="mt-0.5 font-mono-num font-semibold text-[#18241E]">
                    {selectedCourse.holes} 洞 · Par {selectedCourse.par}
                  </p>
                </div>
                <div>
                  <span className="text-[#64786D]">攻略难度指数</span>
                  <p className="mt-0.5 font-mono-num font-semibold text-[#9B7218]">
                    {'★'.repeat(Math.round(selectedCourse.difficulty))} ({selectedCourse.difficulty}/5)
                  </p>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {/* Highlights */}
                <div>
                  <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0E3B2B]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#14533C]" />
                    球场亮点
                  </h4>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#32453B]">
                    {selectedCourse.highlights.map((h, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="text-[#C59B42]">•</span>
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Cautions & Weather + Buggy */}
                <div className="space-y-3">
                  <div className="space-y-2 rounded-xl border border-amber-800/15 bg-[#FFFBF2] p-3.5 text-xs">
                    <div className="flex items-start gap-2 text-[#7A5311]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <div>
                        <span className="font-bold">注意事项与避坑：</span>
                        {selectedCourse.cautions.join(' ')}
                      </div>
                    </div>
                    <div className="flex items-start gap-2 text-[#2E5947]">
                      <CloudRain className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <div>
                        <span className="font-bold">天气/排水提示：</span>
                        {selectedCourse.weatherTip}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs leading-relaxed text-[#4C6156]">
                    <span className="font-bold text-[#0E3B2B]">球车/球童与预约：</span>
                    {selectedCourse.buggyCaddie}。{selectedCourse.bookingTip}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-[#14533C]/10 pt-4">
              {selectedCourse.isHome && (
                <button
                  onClick={onJumpToBukitJalil}
                  className="cursor-pointer flex-1 rounded-xl bg-[#0E3B2B] px-3 py-2 text-center text-xs font-bold text-white transition hover:bg-[#14533C]"
                >
                  查看 Bukit Jalil 18 洞逐洞攻略 →
                </button>
              )}
              <a
                href={`https://uri.amap.com/marker?position=${selectedCourse.lng},${selectedCourse.lat}&name=${encodeURIComponent(selectedCourse.nameEn)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#14533C]/25 bg-[#F6F4EC] px-3 py-2 text-xs font-semibold text-[#0E3B2B] transition hover:bg-[#E8F0EC]"
              >
                <Navigation className="h-3.5 w-3.5" />
                高德定位
              </a>
              <a
                href={`https://waze.com/ul?ll=${selectedCourse.lat},${selectedCourse.lng}&navigate=yes`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#14533C]/25 bg-[#F6F4EC] px-3 py-2 text-xs font-semibold text-[#0E3B2B] transition hover:bg-[#E8F0EC]"
              >
                <MapPin className="h-3.5 w-3.5" />
                Waze 导航 (大马常用)
              </a>
            </div>
          </div>
        )}

        {/* Selected Course Full 18-Hole Floor Plan Explorer (Now Above Interactive Map!) */}
        {selectedCourse && (
          <Course18HolePlansPanel
            courseId={selectedCourse.id}
            courseNameZh={selectedCourse.nameZh}
            courseNameEn={selectedCourse.nameEn}
          />
        )}
      </div>

      {/* Interactive Map Section (Placed Below 18-Hole Floor Plan Explorer) */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14533C]/10 bg-[#FAF9F4] px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0E3B2B]">
            <Layers className="h-4 w-4 text-[#C59B42]" />
            <span>免梯直连底图切换：</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(TILE_LAYERS) as MapStyle[]).map((style) => (
              <button
                key={style}
                onClick={() => setMapStyle(style)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  mapStyle === style
                    ? 'bg-[#0E3B2B] text-white'
                    : 'bg-white text-[#3F5348] border border-[#14533C]/15 hover:bg-[#E8F0EC]'
                }`}
              >
                {TILE_LAYERS[style].label}
              </button>
            ))}
          </div>
        </div>

        <div ref={mapContainerRef} className="h-[380px] w-full lg:h-[480px]" />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#14533C]/10 bg-[#FAF9F4] px-4 py-2.5 text-xs text-[#54685D]">
          <span>
            金色「家」= The Tropika Bukit Jalil · 绿色数字标 = 按距离由近及远编号（点击编号查看详情）
          </span>
          <span className="font-mono-num text-[#0E3B2B]">
            虚线显示当前选中球场直线距离
          </span>
        </div>
      </div>
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChannelTabs } from './ChannelControls';
import L from 'leaflet';
import { MapPin, Navigation, Car, AlertTriangle, CloudRain, CheckCircle2 } from 'lucide-react';
import type { CoursesData, GolfCourseWithDistance } from '../types';
import { sortCoursesFromOrigin } from '../utils/geo';
import { Course18HolePlansPanel } from './HoleBlueprintSvg';

interface CoursesSectionProps {
  data: CoursesData;
  courseId?: string;
  onDetail: (id: string) => void;
  onJumpToBukitJalil: () => void;
}

type MapStyle = 'amap' | 'satellite' | 'osm';
type TierFilter = 'ALL' | 'CHAMPIONSHIP' | 'VALUE' | 'RESORT' | 'CLASSIC';

const TILE_LAYERS: Record<MapStyle, { label: string; url: string; options: L.TileLayerOptions }> = {
  amap: {
    label: '高德地图',
    url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
    options: {
      subdomains: ['1', '2', '3', '4'],
      maxZoom: 18,
      attribution: '&copy; 高德地图 AutoNavi',
    },
  },
  satellite: {
    label: '卫星航拍',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    options: {
      maxZoom: 18,
      attribution: '&copy; Esri World Imagery',
    },
  },
  osm: {
    label: 'OSM 地图',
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

export function CoursesSection({ data, courseId, onDetail, onJumpToBukitJalil }: CoursesSectionProps) {
  const sortedCourses = useMemo(() => sortCoursesFromOrigin(data.origin, data.courses), [data]);

  const [view, setView] = useState<'list' | 'map'>('list');
  const [query, setQuery] = useState('');
  const [detailView, setDetailView] = useState<'guide' | 'holes'>('guide');
  const [tierFilter, setTierFilter] = useState<TierFilter>('ALL');
  const [selectedId, setSelectedId] = useState<string>(sortedCourses[0]?.id ?? 'bukit-jalil');
  const [mapStyle, setMapStyle] = useState<MapStyle>('amap');

  const filteredCourses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedCourses.filter(
      (c) =>
        (tierFilter === 'ALL' ||
          c.tier === tierFilter ||
          (tierFilter === 'CHAMPIONSHIP' && c.id === 'klgcc')) &&
        [c.nameEn, c.nameZh, c.area, c.id, ...c.tags].join(' ').toLowerCase().includes(q),
    );
  }, [sortedCourses, tierFilter, query]);
  const detail = sortedCourses.find((c) => c.id === courseId);
  const selectedCourse = detail ?? filteredCourses.find((c) => c.id === selectedId) ?? filteredCourses[0];
  const mapActive = view === 'map' && !detail;

  // Leaflet map refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const lastMap = useRef<{ center: L.LatLng; zoom: number; courses: typeof filteredCourses } | null>(
    null,
  );
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const lineRef = useRef<L.Polyline | null>(null);

  // Preserve the camera for a return from details, refit when search results change.
  useEffect(() => {
    if (!mapActive || !mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      zoomAnimation: false,
      scrollWheelZoom: false,
    });

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      if (lastMap.current) {
        lastMap.current.center = map.getCenter();
        lastMap.current.zoom = map.getZoom();
      }
      map.remove();
      tileLayerRef.current = null;
      lineRef.current = null;
      markersLayerRef.current = null;
      mapRef.current = null;
    };
  }, [mapActive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lastMap.current?.courses === filteredCourses) {
      map.setView(lastMap.current.center, lastMap.current.zoom, { animate: false });
    } else {
      const bounds = L.latLngBounds(filteredCourses.map((c) => L.latLng(c.lat, c.lng)));
      bounds.extend([data.origin.lat, data.origin.lng]);
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 14, animate: false });
    }
    lastMap.current = { center: map.getCenter(), zoom: map.getZoom(), courses: filteredCourses };
  }, [data.origin.lat, data.origin.lng, filteredCourses, mapActive]);

  // Switch map tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = TILE_LAYERS[mapStyle];
    tileLayerRef.current = L.tileLayer(cfg.url, cfg.options).addTo(map);
  }, [mapStyle, mapActive]);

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
    filteredCourses.forEach((course) => {
      const isSelected = course.id === selectedCourse?.id;
      const bg = isSelected ? '#C59B42' : course.id === 'klgcc' || course.isHome ? '#0E3B2B' : '#1D6B4E';
      const fg = isSelected ? '#0E3B2B' : '#FFFFFF';
      const size = isSelected ? 34 : 26;

      const icon = L.divIcon({
        className: '',
        html: `<div class="golf-pin-badge" style="width:${size}px;height:${size}px;background:${bg};color:${fg};">#${course.rank}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      L.marker([course.lat, course.lng], {
        icon,
        title: course.nameZh,
        zIndexOffset: isSelected ? 800 : 100,
      })
        .addTo(group)
        .on('click', () => setSelectedId(course.id));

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
  }, [filteredCourses, selectedCourse, data.origin, mapActive]);

  const openDetails = (course: GolfCourseWithDistance) => {
    setSelectedId(course.id);
    setDetailView('guide');
    onDetail(course.id);
  };
  if (detail && selectedCourse)
    return (
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#0E3B2B]">{detail.nameZh}</h2>
        <ChannelTabs
          label="球场详情"
          items={
            [
              ['guide', '球场攻略'],
              ['holes', '18 洞平面图'],
            ] as const
          }
          value={detailView}
          onChange={setDetailView}
        />
        {detailView === 'guide' && (
          <div className="flex flex-col justify-between rounded-2xl border border-[#14533C]/20 bg-white p-3 sm:p-5 shadow-sm">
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
                  <p className="mt-2 text-sm font-bold text-[#0E3B2B]">
                    {selectedCourse.area} · {selectedCourse.tags.join(' · ')}
                  </p>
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
        {detailView === 'holes' && (
          <Course18HolePlansPanel
            courseId={selectedCourse.id}
            courseNameZh={selectedCourse.nameZh}
            courseNameEn={selectedCourse.nameEn}
          />
        )}
      </section>
    );
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-[#0E3B2B]">吉隆坡球场</h2>
        <button
          type="button"
          onClick={onJumpToBukitJalil}
          className="min-h-10 px-2 text-sm font-semibold text-[#785918]"
        >
          主场18洞 ›
        </button>
      </div>
      <ChannelTabs
        label="球场视图"
        value={view}
        onChange={setView}
        items={
          [
            ['list', '球场列表'],
            ['map', '地图'],
          ] as const
        }
      />
      <div className="flex gap-2">
        <input
          aria-label="搜索球场"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="名称、地区、标签"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-green-950/15 bg-white px-3 text-base"
        />
        <select
          aria-label="球场类型"
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value as TierFilter)}
          className="max-w-[43%] rounded-xl border border-green-950/15 bg-white px-2 text-sm"
        >
          <option value="ALL">全部球场</option>
          <option value="CHAMPIONSHIP">锦标赛旗舰</option>
          <option value="VALUE">高性价比</option>
          <option value="RESORT">度假/夜场</option>
          <option value="CLASSIC">经典名场</option>
        </select>
      </div>
      <p className="text-xs text-[#52695D]">
        {filteredCourses.length} 座球场 · 按距 {data.origin.name} 直线距离排序
      </p>
      {!filteredCourses.length && (
        <p className="rounded-xl bg-white p-4 text-sm">没有匹配的球场，试试其他条件。</p>
      )}
      {view === 'list' ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => openDetails(c)}
              className="rounded-xl border border-green-950/10 bg-white p-3 text-left hover:border-[#C59B42]"
            >
              <span className="flex items-start justify-between gap-2 text-sm font-bold text-[#0E3B2B]">
                <span>{c.nameZh}</span>
                <span className="shrink-0 text-[#84601C]">{c.distanceKm} km ›</span>
              </span>
              <span className="mt-1 block text-xs text-[#52695D]">{c.nameEn}</span>
              <span className="mt-2 block text-xs">
                {c.area} · {c.driveMinutes} · {c.holes} 洞 · ★ {c.difficulty}
              </span>
              <span className="mt-1 block text-xs">
                平日 {c.weekdayFee} · 周末 {c.weekendFee}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <>
          {selectedCourse && (
            <button
              type="button"
              onClick={() => openDetails(selectedCourse)}
              className="flex min-h-14 w-full items-center justify-between gap-2 rounded-xl bg-[#0E3B2B] px-3 text-left text-sm font-bold text-white"
            >
              <span>
                #{selectedCourse.rank} {selectedCourse.nameZh}
                <span className="block text-xs font-normal">
                  {selectedCourse.distanceKm} km · {selectedCourse.driveMinutes}
                </span>
              </span>
              <span className="shrink-0 text-[#E5C16C]">查看详情 ›</span>
            </button>
          )}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white shadow-sm">
            <div ref={mapContainerRef} className="h-[42dvh] min-h-60 w-full lg:h-[480px]" />
            <ChannelTabs
              label="地图样式"
              value={mapStyle}
              onChange={setMapStyle}
              items={(Object.keys(TILE_LAYERS) as MapStyle[]).map(
                (style) => [style, TILE_LAYERS[style].label] as const,
              )}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#14533C]/10 bg-[#FAF9F4] px-4 py-2.5 text-xs text-[#54685D]">
              <span>点数字选择球场，编号按距离由近到远排列。</span>
              <span className="font-mono-num text-[#0E3B2B]">虚线连接「家」与所选球场。</span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

-- ============================================================================
-- KL Fairway · 升级脚本：网站浏览统计（仅 JMH 管理员可查看）
-- 特性：
--   1. 记录 8 大主板块 + 5 个热门子板块（GOLFZON CHINA OPEN / 男女世界排名 / 高球电子等）浏览事件
--   2. 子板块统计独立汇总（bySubTab），绝不重复计入全站 PV / UV
--   3. 表 kl_page_views 开启严格 RLS，禁止任何直接读取
--   4. 查询接口 kl_admin_get_analytics 严格校验 JMH 管理员会话，其他任何人调用直接报错拦截
--   5. 支持 7/14/30/365 天统计、一键排除 JMH 本人、7 位核心球友榜 + 其他注册球友活跃榜
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.kl_page_views (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tab_id text NOT NULL,
  visitor_id text NOT NULL,
  viewer_type text NOT NULL CHECK (viewer_type IN ('squad', 'registered', 'guest')),
  squad_member_id text CHECK (
    squad_member_id IS NULL OR
    squad_member_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  viewer_label text NOT NULL DEFAULT '访客',
  device_type text NOT NULL DEFAULT 'mobile' CHECK (device_type IN ('mobile', 'tablet', 'desktop')),
  referrer text NOT NULL DEFAULT 'direct',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kl_page_views_created_at
  ON public.kl_page_views (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_kl_page_views_tab_created
  ON public.kl_page_views (tab_id, created_at DESC);

ALTER TABLE public.kl_page_views ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RPC 1: 静默记录一次页面浏览（允许所有访客/登录用户写入，绝不返回任何统计数据）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_track_page_view(
  p_tab_id text,
  p_visitor_id text,
  p_token text DEFAULT NULL,
  p_device_type text DEFAULT 'mobile',
  p_referrer text DEFAULT 'direct'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean_tab text := lower(btrim(coalesce(p_tab_id, '')));
  v_clean_visitor text := left(btrim(coalesce(p_visitor_id, '')), 64);
  v_clean_device text := lower(btrim(coalesce(p_device_type, 'mobile')));
  v_clean_ref text := left(btrim(coalesce(p_referrer, 'direct')), 80);
  v_user record;
  v_viewer_type text := 'guest';
  v_squad_id text := NULL;
  v_viewer_label text := '访客';
BEGIN
  IF v_clean_tab NOT IN (
    'news', 'rankings', 'gtour', 'gear', 'courses', 'bukit-jalil', 'squad', 'game',
    'sub:china-open', 'sub:gtour-main', 'sub:rankings-men', 'sub:rankings-women', 'sub:gear-tech'
  ) THEN
    RETURN;
  END IF;

  IF v_clean_visitor = '' THEN
    v_clean_visitor := 'anon-' || encode(gen_random_bytes(6), 'hex');
  END IF;

  IF v_clean_device NOT IN ('mobile', 'tablet', 'desktop') THEN
    v_clean_device := 'mobile';
  END IF;

  IF v_clean_ref = '' THEN
    v_clean_ref := 'direct';
  END IF;

  IF NULLIF(btrim(coalesce(p_token, '')), '') IS NOT NULL THEN
    SELECT u.username, u.squad_member_id
    INTO v_user
    FROM public.kl_sessions s
    JOIN public.kl_users u ON u.id = s.user_id
    WHERE s.token = p_token;

    IF FOUND THEN
      IF v_user.squad_member_id IS NOT NULL THEN
        v_viewer_type := 'squad';
        v_squad_id := v_user.squad_member_id;
        v_viewer_label := upper(v_user.squad_member_id);
      ELSE
        v_viewer_type := 'registered';
        v_viewer_label := '@' || v_user.username;
      END IF;
    END IF;
  END IF;

  -- 防抖：同一 visitor 在 5 秒内重复上报同一板块不重复入库
  IF EXISTS (
    SELECT 1
    FROM public.kl_page_views
    WHERE visitor_id = v_clean_visitor
      AND tab_id = v_clean_tab
      AND created_at >= now() - interval '5 seconds'
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.kl_page_views (
    tab_id, visitor_id, viewer_type, squad_member_id, viewer_label, device_type, referrer
  )
  VALUES (
    v_clean_tab, v_clean_visitor, v_viewer_type, v_squad_id, v_viewer_label, v_clean_device, v_clean_ref
  );
END;
$$;

-- ============================================================================
-- RPC 2: 获取完整网站浏览统计（严格仅 JMH 管理员可访问！）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_admin_get_analytics(
  p_token text,
  p_days int DEFAULT 14,
  p_exclude_jmh boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_days int := greatest(1, least(365, coalesce(p_days, 14)));
  v_today_start timestamptz := (date_trunc('day', now() AT TIME ZONE 'Asia/Kuala_Lumpur') AT TIME ZONE 'Asia/Kuala_Lumpur');
  v_since timestamptz := v_today_start - make_interval(days => v_days - 1);
  v_total_pv int := 0;
  v_total_uv int := 0;
  v_today_pv int := 0;
  v_today_uv int := 0;
  v_all_time_pv int := 0;
  v_all_time_uv int := 0;
  v_daily jsonb;
  v_by_tab jsonb;
  v_by_sub_tab jsonb;
  v_by_device jsonb;
  v_by_viewer_type jsonb;
  v_squad_activity jsonb;
  v_registered_activity jsonb;
  v_recent jsonb;
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '无权访问浏览统计（仅 JMH 管理员可查看）';
  END IF;

  -- 全站历史总览（仅统计主页面，避免子板块重复计入 PV）
  SELECT count(*)::int, count(DISTINCT visitor_id)::int
  INTO v_all_time_pv, v_all_time_uv
  FROM public.kl_page_views
  WHERE tab_id NOT LIKE 'sub:%'
    AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh');

  -- 今日 PV / UV (UTC+8)
  SELECT count(*)::int, count(DISTINCT visitor_id)::int
  INTO v_today_pv, v_today_uv
  FROM public.kl_page_views
  WHERE created_at >= v_today_start
    AND tab_id NOT LIKE 'sub:%'
    AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh');

  -- 所选时间段 PV / UV
  SELECT count(*)::int, count(DISTINCT visitor_id)::int
  INTO v_total_pv, v_total_uv
  FROM public.kl_page_views
  WHERE created_at >= v_since
    AND tab_id NOT LIKE 'sub:%'
    AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh');

  -- 每日趋势（补齐连续日期）
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(d.day_date, 'YYYY-MM-DD'),
        'pv', coalesce(s.pv, 0),
        'uv', coalesce(s.uv, 0)
      )
      ORDER BY d.day_date ASC
    ),
    '[]'::jsonb
  )
  INTO v_daily
  FROM generate_series(
    (v_since AT TIME ZONE 'Asia/Kuala_Lumpur')::date,
    (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date,
    interval '1 day'
  ) AS d(day_date)
  LEFT JOIN (
    SELECT
      (created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date AS day_date,
      count(*)::int AS pv,
      count(DISTINCT visitor_id)::int AS uv
    FROM public.kl_page_views
    WHERE created_at >= v_since
      AND tab_id NOT LIKE 'sub:%'
      AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh')
    GROUP BY 1
  ) s ON s.day_date = d.day_date;

  -- 8 大主板块热度
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'tabId', tab_id,
        'pv', pv,
        'uv', uv
      )
      ORDER BY pv DESC
    ),
    '[]'::jsonb
  )
  INTO v_by_tab
  FROM (
    SELECT tab_id, count(*)::int AS pv, count(DISTINCT visitor_id)::int AS uv
    FROM public.kl_page_views
    WHERE created_at >= v_since
      AND tab_id NOT LIKE 'sub:%'
      AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh')
    GROUP BY tab_id
  ) t;

  -- 热门子板块专项热度（独立统计，不计入主 PV）
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'tabId', tab_id,
        'pv', pv,
        'uv', uv
      )
      ORDER BY pv DESC
    ),
    '[]'::jsonb
  )
  INTO v_by_sub_tab
  FROM (
    SELECT tab_id, count(*)::int AS pv, count(DISTINCT visitor_id)::int AS uv
    FROM public.kl_page_views
    WHERE created_at >= v_since
      AND tab_id LIKE 'sub:%'
      AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh')
    GROUP BY tab_id
  ) t;

  -- 设备分布
  SELECT coalesce(jsonb_object_agg(device_type, pv), '{}'::jsonb)
  INTO v_by_device
  FROM (
    SELECT device_type, count(*)::int AS pv
    FROM public.kl_page_views
    WHERE created_at >= v_since
      AND tab_id NOT LIKE 'sub:%'
      AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh')
    GROUP BY device_type
  ) t;

  -- 访客类型分布
  SELECT coalesce(jsonb_object_agg(viewer_type, pv), '{}'::jsonb)
  INTO v_by_viewer_type
  FROM (
    SELECT viewer_type, count(*)::int AS pv
    FROM public.kl_page_views
    WHERE created_at >= v_since
      AND tab_id NOT LIKE 'sub:%'
      AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh')
    GROUP BY viewer_type
  ) t;

  -- 7 位核心球友活跃排行
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'memberId', squad_member_id,
        'pv', pv,
        'daysActive', days_active,
        'lastSeenAt', last_seen_at
      )
      ORDER BY pv DESC, last_seen_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_squad_activity
  FROM (
    SELECT
      squad_member_id,
      count(*)::int AS pv,
      count(DISTINCT (created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date)::int AS days_active,
      max(created_at) AS last_seen_at
    FROM public.kl_page_views
    WHERE created_at >= v_since
      AND tab_id NOT LIKE 'sub:%'
      AND squad_member_id IS NOT NULL
      AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh')
    GROUP BY squad_member_id
  ) t;

  -- 其他注册球友活跃排行（非 7 位核心球友）
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'viewerLabel', viewer_label,
        'pv', pv,
        'daysActive', days_active,
        'lastSeenAt', last_seen_at
      )
      ORDER BY pv DESC, last_seen_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_registered_activity
  FROM (
    SELECT
      viewer_label,
      count(*)::int AS pv,
      count(DISTINCT (created_at AT TIME ZONE 'Asia/Kuala_Lumpur')::date)::int AS days_active,
      max(created_at) AS last_seen_at
    FROM public.kl_page_views
    WHERE created_at >= v_since
      AND tab_id NOT LIKE 'sub:%'
      AND viewer_type = 'registered'
    GROUP BY viewer_label
  ) t;

  -- 最近 40 条主页面访问流水
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'tabId', tab_id,
        'viewerType', viewer_type,
        'squadMemberId', squad_member_id,
        'viewerLabel', viewer_label,
        'deviceType', device_type,
        'referrer', referrer,
        'createdAt', created_at
      )
      ORDER BY created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_recent
  FROM (
    SELECT *
    FROM public.kl_page_views
    WHERE created_at >= v_since
      AND tab_id NOT LIKE 'sub:%'
      AND (NOT p_exclude_jmh OR squad_member_id IS DISTINCT FROM 'jmh')
    ORDER BY created_at DESC
    LIMIT 40
  ) r;

  RETURN jsonb_build_object(
    'days', v_days,
    'excludeJmh', p_exclude_jmh,
    'todayPv', v_today_pv,
    'todayUv', v_today_uv,
    'rangePv', v_total_pv,
    'rangeUv', v_total_uv,
    'allTimePv', v_all_time_pv,
    'allTimeUv', v_all_time_uv,
    'daily', v_daily,
    'byTab', v_by_tab,
    'bySubTab', v_by_sub_tab,
    'byDevice', v_by_device,
    'byViewerType', v_by_viewer_type,
    'squadActivity', v_squad_activity,
    'registeredActivity', v_registered_activity,
    'recent', v_recent
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.kl_track_page_view(text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_get_analytics(text, int, boolean) TO anon, authenticated;

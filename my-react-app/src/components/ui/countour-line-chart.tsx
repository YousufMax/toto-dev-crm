import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Download, RotateCcw, Search, Table2, TrendingDown, TrendingUp, X } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface ContourStationPoint {
  sta: string;
  dist: number;
  base: number;
  top: number;
  slope: number;
  morph: string;
  secondary?: number;
}

interface Point2D {
  x: number;
  y: number;
}

export interface ContourLineChartProps {
  title?: string;
  subtitle?: string;
  data?: ContourStationPoint[];
  unitLabel?: string;
  baseLabel?: string;
  topLabel?: string;
  secondaryLabel?: string;
  valueFormatter?: (value: number) => string;
  tickFormatter?: (value: number) => string;
  embedded?: boolean;
  heightClassName?: string;
  className?: string;
  csvFilename?: string;
  headerActions?: React.ReactNode;
}

export const INITIAL_CONTOUR_STATIONS: ContourStationPoint[] = [
  { sta: 'STA 0+00', dist: 0, base: 30.0, top: 42.0, slope: 0.0, morph: 'Initial Baseline' },
  { sta: 'STA 1+00', dist: 100, base: 41.5, top: 96.0, slope: 11.5, morph: 'Early Growth' },
  { sta: 'STA 2+00', dist: 200, base: 46.98, top: 78.5, slope: 5.48, morph: 'Local Peak I' },
  { sta: 'STA 3+00', dist: 300, base: 25.4, top: 48.0, slope: -21.58, morph: 'Mid Dip' },
  { sta: 'STA 4+00', dist: 400, base: 51.8, top: 76.0, slope: 26.4, morph: 'Rebound Plateau' },
  { sta: 'STA 5+00', dist: 500, base: 45.2, top: 98.5, slope: -6.6, morph: 'Upper Peak II' },
  { sta: 'STA 6+00', dist: 600, base: 41.0, top: 68.0, slope: -4.2, morph: 'Steady Terrace' },
  { sta: 'STA 7+00', dist: 700, base: 32.5, top: 52.0, slope: -8.5, morph: 'Secondary Dip' },
  { sta: 'STA 8+00', dist: 800, base: 42.8, top: 74.0, slope: 10.3, morph: 'Ascending Trend' },
  { sta: 'STA 9+00', dist: 900, base: 56.4, top: 86.0, slope: 13.6, morph: 'Upper Escarpment' },
  { sta: 'STA 10+00', dist: 1000, base: 83.2, top: 94.0, slope: 26.8, morph: 'Terminal Peak' },
];

function formatNum(num: number, decimals = 2): string {
  return Number(num).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function defaultCompactTick(num: number): string {
  if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (Math.abs(num) >= 1_000) return `${(num / 1_000).toFixed(num % 1000 === 0 ? 0 : 1)}k`;
  return String(Math.round(num));
}

function computeCatmullRom(points: Point2D[], segments = 24): Point2D[] {
  if (points.length < 2) return points;
  const result: Point2D[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    for (let s = 0; s < segments; s++) {
      const t = s / segments;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      result.push({ x, y });
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

export function ContourLineChart({
  title = 'Contour Chart',
  subtitle = 'Performance & Stratum Profile',
  data,
  unitLabel = 'm',
  baseLabel = 'Costs',
  topLabel = 'Sales',
  secondaryLabel = 'Collections',
  valueFormatter,
  tickFormatter,
  embedded = true,
  heightClassName = 'h-[320px]',
  className,
  csvFilename = 'contour_chart_dataset.csv',
  headerActions,
}: ContourLineChartProps) {
  const sourceData = useMemo(
    () => (data && data.length > 0 ? data : INITIAL_CONTOUR_STATIONS),
    [data]
  );

  const [stations, setStations] = useState<ContourStationPoint[]>(sourceData);
  const [layers, setLayers] = useState<number>(7);
  const [showAnnotations, setShowAnnotations] = useState<boolean>(true);
  const [showStations, setShowStations] = useState<boolean>(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isTableOpen, setIsTableOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [slopeFilter, setSlopeFilter] = useState<'all' | 'ascending' | 'descending'>('all');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    setStations(sourceData);
    setPinnedIdx(null);
    setHoveredIdx(null);
  }, [sourceData]);

  const formatVal = useCallback(
    (v: number, decimals = 0) => {
      if (valueFormatter) return valueFormatter(v);
      return `${formatNum(v, decimals)} ${unitLabel}`;
    },
    [valueFormatter, unitLabel]
  );

  const formatTick = useCallback(
    (v: number) => {
      if (tickFormatter) return tickFormatter(v);
      return defaultCompactTick(v);
    },
    [tickFormatter]
  );

  // Dynamic Y scale computed cleanly from dataset
  const { yMin, yMax, yTicks } = useMemo(() => {
    const allVals = stations.flatMap((s) =>
      s.secondary !== undefined ? [s.base, s.top, s.secondary] : [s.base, s.top]
    );
    const rawMax = allVals.length ? Math.max(...allVals) : 100;
    const minBound = 0;
    const maxBound = rawMax <= 0 ? 100 : Math.ceil(rawMax * 1.18);
    const step = maxBound / 4;
    const ticks = [maxBound, step * 3, step * 2, step, minBound].map((t) => Math.round(t));
    return { yMin: minBound, yMax: maxBound, yTicks: ticks };
  }, [stations]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<number>(0);
  const dimsRef = useRef<{ width: number; height: number; padLeft: number; padBottom: number }>({
    width: 800,
    height: 320,
    padLeft: 66,
    padBottom: 38,
  });

  const renderStateRef = useRef({
    stations,
    layers,
    showStations,
    hoveredIdx,
    pinnedIdx,
    yMin,
    yMax,
    yTicks,
  });

  useEffect(() => {
    renderStateRef.current = {
      stations,
      layers,
      showStations,
      hoveredIdx,
      pinnedIdx,
      yMin,
      yMax,
      yTicks,
    };
  }, [stations, layers, showStations, hoveredIdx, pinnedIdx, yMin, yMax, yTicks]);

  const triggerToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 2400);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const idxToX = useCallback((idx: number, totalCount: number) => {
    const { width, padLeft } = dimsRef.current;
    const plotW = Math.max(100, width - padLeft - 24);
    if (totalCount <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (totalCount - 1)) * plotW;
  }, []);

  const elevToY = useCallback((elev: number) => {
    const { height, padBottom } = dimsRef.current;
    const { yMin: curMin, yMax: curMax } = renderStateRef.current;
    const padTop = 18;
    const plotH = Math.max(100, height - padTop - padBottom);
    const norm = Math.max(0, Math.min(1, (elev - curMin) / Math.max(1, curMax - curMin)));
    return padTop + plotH * (1 - norm);
  }, []);

  // Canvas resize & high-DPI scaling
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const handleResize = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(280, rect.width || 600);
      const height = Math.max(240, rect.height || 320);
      const padLeft = width < 640 ? 52 : 68;
      const padBottom = 36;

      dimsRef.current = { width, height, padLeft, padBottom };

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(handleResize);
      ro.observe(stage);
    }
    window.addEventListener('resize', handleResize);

    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Main Canvas animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;

    const getSoilHypsometricGradient = (alpha: number, layerRatio: number, width: number, padLeft: number) => {
      const grad = ctx.createLinearGradient(padLeft, 0, Math.max(width, padLeft + 10), 0);
      if (layerRatio > 0.7) {
        grad.addColorStop(0.0, `rgba(46, 125, 50, ${alpha})`);
        grad.addColorStop(0.28, `rgba(104, 159, 56, ${alpha})`);
        grad.addColorStop(0.55, `rgba(212, 163, 56, ${alpha})`);
        grad.addColorStop(0.8, `rgba(200, 100, 40, ${alpha})`);
        grad.addColorStop(1.0, `rgba(232, 220, 200, ${alpha})`);
      } else {
        grad.addColorStop(0.0, `rgba(27, 94, 32, ${alpha})`);
        grad.addColorStop(0.25, `rgba(46, 125, 50, ${alpha})`);
        grad.addColorStop(0.5, `rgba(104, 159, 56, ${alpha})`);
        grad.addColorStop(0.74, `rgba(212, 163, 56, ${alpha})`);
        grad.addColorStop(0.92, `rgba(200, 100, 40, ${alpha})`);
        grad.addColorStop(1.0, `rgba(232, 220, 200, ${alpha})`);
      }
      return grad;
    };

    const drawFrame = () => {
      const { width, height, padLeft, padBottom } = dimsRef.current;
      const padTop = 18;
      const bottom = height - padBottom;
      const {
        stations: stList,
        layers: layerCount,
        showStations: showPts,
        hoveredIdx: hov,
        pinnedIdx: pin,
        yTicks: ticks,
        yMin: curMin,
        yMax: curMax,
      } = renderStateRef.current;

      ctx.clearRect(0, 0, width, height);

      // 1. Draw Horizontal & Vertical Gridlines + Axes
      ctx.save();
      ctx.font = "500 10.5px 'Plus Jakarta Sans', system-ui, sans-serif";
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      ticks.forEach((tick) => {
        const norm = (tick - curMin) / Math.max(1, curMax - curMin);
        const y = padTop + Math.max(100, height - padTop - padBottom) * (1 - norm);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.58)';
        ctx.fillText(formatTick(tick), padLeft - 12, y);

        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(width - 20, y);
        ctx.strokeStyle = tick === 0 ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.06)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const labelStep = stList.length > 16 ? 3 : stList.length > 10 && width < 640 ? 2 : 1;

      stList.forEach((st, idx) => {
        const x = idxToX(idx, stList.length);
        const isActive = idx === hov || idx === pin;

        ctx.beginPath();
        ctx.moveTo(x, padTop);
        ctx.lineTo(x, bottom);
        ctx.strokeStyle = isActive
          ? 'rgba(212, 163, 56, 0.45)'
          : idx === 0
          ? 'rgba(255, 255, 255, 0.12)'
          : 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = isActive ? 1.3 : 1;
        ctx.stroke();

        if (showPts && (idx % labelStep === 0 || isActive || idx === stList.length - 1)) {
          ctx.fillStyle = isActive ? '#ebd08b' : 'rgba(226, 232, 240, 0.58)';
          ctx.font = isActive
            ? "700 10px 'Plus Jakarta Sans', system-ui, sans-serif"
            : "500 9.5px 'Plus Jakarta Sans', system-ui, sans-serif";
          ctx.fillText(st.sta, x, bottom + 9);
        }
      });
      ctx.restore();

      // 2. Draw Hypsometric Contour Strata
      const waveAmp = Math.max(0.15, (curMax - curMin) * 0.0018);
      const baseNodes = stList.map((st, idx) => {
        const subtleWave = Math.sin(phaseRef.current * 1.0 + idx * 0.6) * waveAmp;
        return { x: idxToX(idx, stList.length), y: elevToY(st.base + subtleWave) };
      });
      const topNodes = stList.map((st, idx) => {
        const subtleWave = Math.cos(phaseRef.current * 0.9 + idx * 0.55) * waveAmp;
        return { x: idxToX(idx, stList.length), y: elevToY(st.top + subtleWave) };
      });

      const smoothBase = computeCatmullRom(baseNodes, 22);
      const smoothTop = computeCatmullRom(topNodes, 22);

      if (smoothBase.length >= 2) {
        for (let layer = layerCount; layer >= 1; layer--) {
          const ratio = layer / layerCount;
          const alpha = 0.055 + (1 - ratio) * 0.11;

          const layerNodes = stList.map((st, idx) => {
            const drift = Math.cos(phaseRef.current * 0.85 + idx * 0.5 + layer * 0.35) * waveAmp * 1.2;
            const elev = st.base + (st.top - st.base) * ratio + drift;
            return { x: idxToX(idx, stList.length), y: elevToY(elev) };
          });

          const smoothLayer = computeCatmullRom(layerNodes, 22);

          ctx.save();
          ctx.beginPath();
          smoothLayer.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          for (let i = smoothBase.length - 1; i >= 0; i--) {
            ctx.lineTo(smoothBase[i].x, smoothBase[i].y);
          }
          ctx.closePath();
          ctx.fillStyle = getSoilHypsometricGradient(alpha, ratio, width, padLeft);
          ctx.fill();

          ctx.beginPath();
          smoothLayer.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = getSoilHypsometricGradient(0.22 + (1 - ratio) * 0.16, ratio, width, padLeft);
          ctx.lineWidth = 0.85;
          ctx.stroke();
          ctx.restore();
        }

        // Top Crest Line (Sales / Peak Line)
        if (smoothTop.length >= 2) {
          ctx.save();
          ctx.beginPath();
          smoothTop.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.shadowColor = 'rgba(212, 163, 56, 0.45)';
          ctx.shadowBlur = 10;
          ctx.strokeStyle = '#ebd08b';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.restore();
        }

        // Secondary Line (Collections) if provided
        const hasSecondary = stList.some((s) => s.secondary !== undefined);
        if (hasSecondary) {
          const secNodes = stList.map((st, idx) => ({
            x: idxToX(idx, stList.length),
            y: elevToY(st.secondary ?? st.base),
          }));
          const smoothSec = computeCatmullRom(secNodes, 22);
          ctx.save();
          ctx.beginPath();
          smoothSec.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 1.75;
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // Core Base Profile Ribbon (Expenses / Baseline)
        ctx.save();
        const ribbonHalf = 3.5;
        ctx.beginPath();
        smoothBase.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y - ribbonHalf);
          else ctx.lineTo(pt.x, pt.y - ribbonHalf);
        });
        for (let i = smoothBase.length - 1; i >= 0; i--) {
          ctx.lineTo(smoothBase[i].x, smoothBase[i].y + ribbonHalf);
        }
        ctx.closePath();

        ctx.shadowColor = 'rgba(200, 100, 40, 0.4)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = getSoilHypsometricGradient(0.95, 0, width, padLeft);
        ctx.fill();
        ctx.restore();

        // Station Markers & Active Crosshair
        stList.forEach((st, idx) => {
          const x = idxToX(idx, stList.length);
          const yBase = elevToY(st.base);
          const yTop = elevToY(st.top);
          const isActive = idx === hov || idx === pin;

          if (isActive) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x, padTop);
            ctx.lineTo(x, bottom);
            ctx.strokeStyle = 'rgba(212, 163, 56, 0.75)';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.3;
            ctx.stroke();
            ctx.setLineDash([]);

            // Top point highlight
            ctx.beginPath();
            ctx.arc(x, yTop, 10, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(212, 163, 56, 0.25)';
            ctx.fill();

            ctx.beginPath();
            ctx.arc(x, yTop, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ebd08b';
            ctx.fill();
            ctx.strokeStyle = '#0b0b12';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Secondary point highlight
            if (st.secondary !== undefined) {
              const ySec = elevToY(st.secondary);
              ctx.beginPath();
              ctx.arc(x, ySec, 4, 0, Math.PI * 2);
              ctx.fillStyle = '#34d399';
              ctx.fill();
              ctx.strokeStyle = '#0b0b12';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }

            // Base point highlight
            ctx.beginPath();
            ctx.arc(x, yBase, 4, 0, Math.PI * 2);
            ctx.fillStyle = '#f0a875';
            ctx.fill();
            ctx.strokeStyle = '#0b0b12';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
          } else if (showPts) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(x, yTop, 2.5, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(235, 208, 139, 0.78)';
            ctx.fill();

            ctx.beginPath();
            ctx.arc(x, yBase, 2.2, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(240, 168, 117, 0.7)';
            ctx.fill();
            ctx.restore();
          }
        });
      }

      phaseRef.current += 0.012;
      animId = requestAnimationFrame(drawFrame);
    };

    animId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(animId);
  }, [elevToY, idxToX, formatTick]);

  const handlePointerMove = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas || stations.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const relX = clientX - rect.left;
    const { width, height } = dimsRef.current;

    let nearestIdx = 0;
    let minDistance = Infinity;
    stations.forEach((_, idx) => {
      const dist = Math.abs(idxToX(idx, stations.length) - relX);
      if (dist < minDistance) {
        minDistance = dist;
        nearestIdx = idx;
      }
    });

    if (minDistance > 64) {
      setHoveredIdx(null);
      return;
    }

    setHoveredIdx(nearestIdx);
    const st = stations[nearestIdx];
    const sx = idxToX(nearestIdx, stations.length);
    const sy = elevToY(st.top);
    const boxW = 248;
    const posX = sx + boxW + 24 > width ? Math.max(12, sx - boxW - 14) : sx + 16;
    const posY = Math.max(12, Math.min(height - 170, sy - 40));
    setTooltipPos({ x: posX, y: posY });
  };

  const handlePinStation = (idx: number) => {
    if (!stations[idx]) return;
    setPinnedIdx((prev) => {
      const next = prev === idx ? null : idx;
      triggerToast(
        next !== null
          ? `Pinned ${stations[idx].sta} • ${topLabel}: ${formatVal(stations[idx].top, 0)}`
          : 'Selection cleared'
      );
      return next;
    });
  };

  const handleElevationEdit = (idx: number, field: 'base' | 'top', rawValue: string) => {
    const parsed = parseFloat(rawValue);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.max(0, parsed);

    setStations((prev) => {
      const updated = prev.map((item, i) => {
        if (i !== idx) return { ...item };
        const nextItem = { ...item, [field]: clamped };
        if (field === 'base' && nextItem.base > nextItem.top) {
          nextItem.top = nextItem.base;
        } else if (field === 'top' && nextItem.top < nextItem.base) {
          nextItem.base = nextItem.top;
        }
        return nextItem;
      });
      for (let i = 1; i < updated.length; i++) {
        const dTop = updated[i].top - updated[i - 1].top;
        updated[i].slope = updated[i - 1].top > 0 ? (dTop / updated[i - 1].top) * 100 : 0;
      }
      return updated;
    });
  };

  const handleResetDataset = () => {
    setStations(sourceData.map((s) => ({ ...s })));
    setPinnedIdx(null);
    setSearchQuery('');
    setSlopeFilter('all');
    triggerToast('Dataset restored to current values');
  };

  const handleDownloadCsv = () => {
    const headers = ['period', 'index', 'base_value', 'top_value', 'secondary_value', 'spread', 'change_pct', 'status'];
    const rows = stations.map((st) =>
      [
        st.sta,
        st.dist,
        st.base.toFixed(2),
        st.top.toFixed(2),
        (st.secondary ?? 0).toFixed(2),
        (st.top - st.base).toFixed(2),
        st.slope.toFixed(2),
        `"${st.morph}"`,
      ].join(',')
    );

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', csvFilename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast('CSV dataset downloaded');
  };

  const hoveredStation = hoveredIdx !== null ? stations[hoveredIdx] : null;
  const hasSecondary = stations.some((s) => s.secondary !== undefined);

  // Executive highlight metrics (Peak, Average, Latest)
  const peakEntry = useMemo(() => {
    if (!stations.length) return null;
    return stations.reduce(
      (best, item, idx) => (item.top >= best.item.top ? { item, idx } : best),
      { item: stations[0], idx: 0 }
    );
  }, [stations]);

  const latestIdx = Math.max(0, stations.length - 1);
  const stLatest = stations[latestIdx];

  const baseValues = stations.map((s) => s.base);
  const topValues = stations.map((s) => s.top);
  const minElev = baseValues.length ? Math.min(...baseValues) : 0;
  const maxElev = topValues.length ? Math.max(...topValues) : 0;
  const avgTop = topValues.length ? topValues.reduce((acc, v) => acc + v, 0) / stations.length : 0;
  const avgBase = baseValues.length ? baseValues.reduce((acc, v) => acc + v, 0) / stations.length : 0;
  const maxSpread = stations.length ? Math.max(...stations.map((s) => s.top - s.base)) : 0;

  const filteredStations = stations
    .map((st, idx) => ({ st, idx }))
    .filter(({ st }) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        st.sta.toLowerCase().includes(q) ||
        st.morph.toLowerCase().includes(q) ||
        String(st.dist).includes(q);
      const matchesSlope =
        slopeFilter === 'all' ||
        (slopeFilter === 'ascending' && st.slope > 0) ||
        (slopeFilter === 'descending' && st.slope < 0);
      return matchesQuery && matchesSlope;
    });

  const getZoneBadge = (st: ContourStationPoint) => {
    const spread = st.top - st.base;
    if (st.top === 0 && st.base === 0) {
      return {
        label: 'No Activity',
        dot: '#64748b',
        cls: 'border-slate-500/30 bg-slate-500/15 text-slate-300',
      };
    }
    if (spread > st.base * 0.5) {
      return {
        label: 'Healthy Margin',
        dot: '#2e7d32',
        cls: 'border-[#2e7d32]/40 bg-[#2e7d32]/20 text-[#81c784]',
      };
    }
    if (spread >= 0) {
      return {
        label: 'Balanced',
        dot: '#d4a338',
        cls: 'border-[#d4a338]/40 bg-[#d4a338]/20 text-[#ebd08b]',
      };
    }
    return {
      label: 'Cost Heavy',
      dot: '#c86428',
      cls: 'border-[#c86428]/40 bg-[#c86428]/20 text-[#f0a875]',
    };
  };

  return (
    <div
      className={cn(
        'relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(circle_at_78%_18%,#11131e_0%,#07080e_48%,#030407_100%)] text-white antialiased select-none shadow-xl',
        !embedded && 'min-h-screen rounded-none border-none md:h-screen',
        className
      )}
    >
      {/* HEADER + CONTROLS */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold tracking-tight text-white">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {headerActions}
          <div className="flex flex-wrap items-center gap-2.5 rounded-full border border-white/12 bg-[#0d0f17]/90 px-3.5 py-1.5 text-[11px] shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => setShowAnnotations((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap font-medium text-white transition-colors hover:text-[#ebd08b]"
          >
            <span
              style={{ opacity: showAnnotations ? 1 : 0.25 }}
              className="h-2 w-2 rounded-full bg-gradient-to-br from-[#2e7d32] via-[#d4a338] to-[#c86428] transition-opacity"
            />
            <span>Highlights</span>
          </button>

          <span className="h-3.5 w-px bg-white/15" />

          <button
            type="button"
            onClick={() => setShowStations((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap font-medium text-white transition-colors hover:text-[#ebd08b]"
          >
            <span
              style={{ opacity: showStations ? 1 : 0.25 }}
              className="h-2 w-2 rounded-full bg-[#ebd08b] transition-opacity"
            />
            <span>Labels</span>
          </button>

          <span className="hidden h-3.5 w-px bg-white/15 sm:block" />

          <div className="hidden items-center gap-1.5 whitespace-nowrap text-slate-300 sm:flex">
            <span>Strata:</span>
            <input
              type="range"
              min={4}
              max={10}
              value={layers}
              onChange={(e) => setLayers(parseInt(e.target.value, 10) || 7)}
              className="h-1 w-14 cursor-pointer appearance-none rounded-full bg-white/20 accent-[#d4a338] outline-none"
            />
            <span className="min-w-[14px] text-center font-bold tabular-nums text-[#ebd08b]">
              {layers}
            </span>
          </div>

          <span className="h-3.5 w-px bg-white/15" />

          <button
            type="button"
            onClick={() => setIsTableOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#1b5e20] via-[#689f38] to-[#c86428] px-3 py-1 font-semibold text-white shadow-[0_4px_14px_rgba(104,159,56,0.28)] transition-all hover:opacity-95"
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>Data Table</span>
          </button>
          </div>
        </div>
      </header>

      {/* CLEAN LEGEND BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white/[0.02] px-5 py-2 text-[11px] border-b border-white/[0.05]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-200">
            <span className="h-0.5 w-4 rounded-full bg-[#ebd08b] shadow-[0_0_6px_#ebd08b]" />
            <span>{topLabel} (Crest)</span>
          </span>
          {hasSecondary && (
            <span className="inline-flex items-center gap-1.5 text-slate-200">
              <span className="h-0.5 w-4 border-b-2 border-dashed border-[#34d399]" />
              <span>{secondaryLabel}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-slate-200">
            <span className="h-2 w-4 rounded-full bg-gradient-to-r from-[#2e7d32] via-[#d4a338] to-[#c86428]" />
            <span>{baseLabel} (Base)</span>
          </span>
        </div>
        <span className="text-[10.5px] text-slate-400">
          Hover to inspect &bull; Click any point to pin
        </span>
      </div>

      {/* CLEAN NON-OVERLAPPING HIGHLIGHT CARDS */}
      {showAnnotations && peakEntry && stLatest && (
        <div className="grid grid-cols-1 gap-2.5 px-5 pt-3.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => handlePinStation(peakEntry.idx)}
            className="text-left rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 transition-all hover:border-[#d4a338]/50 hover:bg-white/[0.05] cursor-pointer"
          >
            <div className="flex items-center justify-between text-[10.5px] font-medium text-slate-400">
              <span>Peak {topLabel}</span>
              <span className="rounded bg-[#d4a338]/20 px-1.5 py-0.5 font-semibold text-[#ebd08b]">
                {peakEntry.item.sta}
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base font-bold tabular-nums text-white">
                {formatVal(peakEntry.item.top, 0)}
              </span>
              <span className="text-[10.5px] text-slate-400">
                {baseLabel}: {formatVal(peakEntry.item.base, 0)}
              </span>
            </div>
          </button>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
            <div className="flex items-center justify-between text-[10.5px] font-medium text-slate-400">
              <span>Period Average</span>
              <span className="rounded bg-[#2e7d32]/25 px-1.5 py-0.5 font-semibold text-[#81c784]">
                {stations.length} Points
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base font-bold tabular-nums text-white">
                {formatVal(avgTop, 0)}
              </span>
              <span className="text-[10.5px] text-slate-400">
                Avg {baseLabel}: {formatVal(avgBase, 0)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handlePinStation(latestIdx)}
            className="text-left rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 transition-all hover:border-[#d4a338]/50 hover:bg-white/[0.05] cursor-pointer"
          >
            <div className="flex items-center justify-between text-[10.5px] font-medium text-slate-400">
              <span>Latest ({stLatest.sta})</span>
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold',
                  stLatest.slope >= 0
                    ? 'bg-[#2e7d32]/25 text-[#81c784]'
                    : 'bg-[#c86428]/25 text-[#f0a875]'
                )}
              >
                {stLatest.slope >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {stLatest.slope >= 0 ? '+' : ''}
                {formatNum(stLatest.slope, 1)}%
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base font-bold tabular-nums text-white">
                {formatVal(stLatest.top, 0)}
              </span>
              <span className="text-[10.5px] text-slate-400 truncate max-w-[120px]">
                {stLatest.morph}
              </span>
            </div>
          </button>
        </div>
      )}

      {/* MAIN CONTOUR WAVE VISUALIZATION */}
      <section className="relative flex w-full flex-col justify-end pt-2">
        <div ref={stageRef} className={cn('relative w-full', heightClassName)}>
          <canvas
            ref={canvasRef}
            onMouseMove={(e) => handlePointerMove(e.clientX)}
            onMouseLeave={() => setHoveredIdx(null)}
            onClick={() => {
              if (hoveredIdx !== null) handlePinStation(hoveredIdx);
            }}
            onTouchMove={(e) => {
              if (e.touches && e.touches[0]) handlePointerMove(e.touches[0].clientX);
            }}
            onTouchEnd={() => setHoveredIdx(null)}
            className="block h-full w-full cursor-crosshair touch-pan-y"
          />

          {/* CROSSHAIR HOVER TOOLTIP */}
          {hoveredStation && hoveredIdx !== null && (
            <div
              style={{ left: `${tooltipPos.x}px`, top: `${tooltipPos.y}px` }}
              className="pointer-events-none absolute z-30 w-[248px] rounded-2xl border border-white/16 bg-gradient-to-br from-[#101018]/95 to-[#06060a]/96 px-[15px] py-[13px] text-xs shadow-[0_20px_45px_rgba(0,0,0,0.95)] backdrop-blur-md transition-opacity duration-150"
            >
              <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        hoveredStation.top - hoveredStation.base > 0 ? '#81c784' : '#f0a875',
                    }}
                  />
                  <span className="font-bold text-white">{hoveredStation.sta}</span>
                </div>
                <span className="text-[11px] text-slate-400">{hoveredStation.morph}</span>
              </div>
              <div className="grid grid-cols-[1fr_auto] gap-x-2.5 gap-y-1.5 text-[11px]">
                <span className="text-slate-300">{topLabel}:</span>
                <span className="text-right font-semibold tabular-nums text-[#ebd08b]">
                  {formatVal(hoveredStation.top, 0)}
                </span>
                {hoveredStation.secondary !== undefined && (
                  <>
                    <span className="text-slate-300">{secondaryLabel}:</span>
                    <span className="text-right font-semibold tabular-nums text-[#34d399]">
                      {formatVal(hoveredStation.secondary, 0)}
                    </span>
                  </>
                )}
                <span className="text-slate-300">{baseLabel}:</span>
                <span className="text-right font-semibold tabular-nums text-[#f0a875]">
                  {formatVal(hoveredStation.base, 0)}
                </span>
                <span className="text-slate-300">Net Spread:</span>
                <span className="text-right font-semibold tabular-nums text-white">
                  {formatVal(hoveredStation.top - hoveredStation.base, 0)}
                </span>
                <span className="text-slate-300">Period Change:</span>
                <span
                  className="text-right font-semibold tabular-nums"
                  style={{
                    color:
                      hoveredStation.slope > 0
                        ? '#81c784'
                        : hoveredStation.slope < 0
                        ? '#f0a875'
                        : '#e2e4f0',
                  }}
                >
                  {hoveredStation.slope > 0 ? '+' : ''}
                  {formatNum(hoveredStation.slope, 1)}%
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* DATA TABLE MODAL */}
      {isTableOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsTableOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-md"
        >
          <div className="flex max-h-[90vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#12121a]/98 to-[#07070b]/98 shadow-[0_28px_70px_rgba(0,0,0,0.98)]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-[#2e7d32] via-[#d4a338] to-[#c86428]" />
                  <h2 className="text-base font-bold tracking-tight text-white">
                    {title} &bull; Detailed Breakdown
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-300/60">
                  Click any row to pin it on the chart, or edit values inline for live simulation.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetDataset}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.12] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1b5e20] via-[#689f38] to-[#c86428] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_4px_14px_rgba(104,159,56,0.28)] transition-opacity hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTableOpen(false)}
                  aria-label="Close Modal"
                  className="inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-xl border border-white/12 bg-white/8 text-white transition-colors hover:bg-white/16"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 border-b border-white/10 bg-white/[0.02] px-5 py-3 sm:grid-cols-4 sm:px-6">
              <div className="rounded-xl border border-white/8 bg-[#0b0b10]/90 px-3.5 py-2.5">
                <div className="text-[10.5px] font-medium uppercase tracking-wider text-slate-400">
                  Min {baseLabel}
                </div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-[#81c784]">
                  {formatVal(minElev, 0)}
                </div>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#0b0b10]/90 px-3.5 py-2.5">
                <div className="text-[10.5px] font-medium uppercase tracking-wider text-slate-400">
                  Peak {topLabel}
                </div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-[#ebd08b]">
                  {formatVal(maxElev, 0)}
                </div>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#0b0b10]/90 px-3.5 py-2.5">
                <div className="text-[10.5px] font-medium uppercase tracking-wider text-slate-400">
                  Avg {topLabel}
                </div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-white">
                  {formatVal(avgTop, 0)}
                </div>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#0b0b10]/90 px-3.5 py-2.5">
                <div className="text-[10.5px] font-medium uppercase tracking-wider text-slate-400">
                  Max Net Spread
                </div>
                <div className="mt-0.5 text-sm font-bold tabular-nums text-[#f0a875]">
                  {formatVal(maxSpread, 0)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0a0a0f]/75 px-5 py-2.5 sm:px-6">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search period or status..."
                  className="w-full rounded-lg border border-white/12 bg-white/[0.05] py-1.5 pr-3 pl-8 text-xs text-white placeholder-slate-400/70 outline-none transition-colors focus:border-[#d4a338]"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="mr-1 hidden text-[11px] text-slate-400 sm:inline">Trend:</span>
                {(['all', 'ascending', 'descending'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSlopeFilter(mode)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                      slopeFilter === mode
                        ? 'bg-[#d4a338]/25 text-[#ebd08b] border border-[#d4a338]/45'
                        : 'border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.09]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full border-collapse text-left text-[12.5px]">
                <thead>
                  <tr>
                    <th className="sticky top-0 z-10 whitespace-nowrap border-b border-white/14 bg-[#0d0d14] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300/80">
                      Period
                    </th>
                    <th className="sticky top-0 z-10 whitespace-nowrap border-b border-white/14 bg-[#0d0d14] px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-300/80">
                      {baseLabel}
                    </th>
                    <th className="sticky top-0 z-10 whitespace-nowrap border-b border-white/14 bg-[#0d0d14] px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-300/80">
                      {topLabel}
                    </th>
                    <th className="sticky top-0 z-10 whitespace-nowrap border-b border-white/14 bg-[#0d0d14] px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-300/80">
                      Net Spread
                    </th>
                    <th className="sticky top-0 z-10 whitespace-nowrap border-b border-white/14 bg-[#0d0d14] px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-300/80">
                      Change (%)
                    </th>
                    <th className="sticky top-0 z-10 whitespace-nowrap border-b border-white/14 bg-[#0d0d14] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300/80">
                      Performance Zone
                    </th>
                    <th className="sticky top-0 z-10 whitespace-nowrap border-b border-white/14 bg-[#0d0d14] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-300/80">
                      Summary
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredStations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-400">
                        No records match your current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredStations.map(({ st, idx }) => {
                      const spread = st.top - st.base;
                      const isPinned = pinnedIdx === idx;
                      const zone = getZoneBadge(st);
                      const slopeBadge =
                        st.slope > 0
                          ? 'bg-[#2e7d32]/25 text-[#81c784] border-[#2e7d32]/40'
                          : st.slope < 0
                          ? 'bg-[#c86428]/25 text-[#f0a875] border-[#c86428]/40'
                          : 'bg-white/8 text-slate-300 border-white/12';

                      return (
                        <tr
                          key={`${st.sta}-${idx}`}
                          className={`transition-colors hover:bg-white/[0.045] ${
                            isPinned
                              ? 'bg-gradient-to-r from-[#2e7d32]/25 via-[#d4a338]/12 to-transparent'
                              : idx % 2 === 1
                              ? 'bg-white/[0.015]'
                              : ''
                          }`}
                        >
                          <td
                            onClick={() => handlePinStation(idx)}
                            className="cursor-pointer whitespace-nowrap px-4 py-2.5 font-bold text-white"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                style={{ backgroundColor: isPinned ? '#d4a338' : zone.dot }}
                                className="inline-block h-2 w-2 rounded-full"
                              />
                              <span>{st.sta}</span>
                              {isPinned && (
                                <span className="rounded bg-[#d4a338]/25 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#ebd08b]">
                                  Pinned
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                            <input
                              type="number"
                              step="1"
                              min={0}
                              value={st.base}
                              onChange={(e) => handleElevationEdit(idx, 'base', e.target.value)}
                              className="w-[92px] rounded-lg border border-white/15 bg-[#161620] px-2.5 py-1 text-right text-xs font-semibold text-white transition-colors outline-none hover:border-white/30 focus:border-[#d4a338]"
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                            <input
                              type="number"
                              step="1"
                              min={0}
                              value={st.top}
                              onChange={(e) => handleElevationEdit(idx, 'top', e.target.value)}
                              className="w-[92px] rounded-lg border border-white/15 bg-[#161620] px-2.5 py-1 text-right text-xs font-semibold text-white transition-colors outline-none hover:border-white/30 focus:border-[#d4a338]"
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums font-medium text-slate-200">
                            {formatVal(spread, 0)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${slopeBadge}`}
                            >
                              {st.slope > 0 ? '+' : ''}
                              {formatNum(st.slope, 1)}%
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${zone.cls}`}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: zone.dot }}
                              />
                              {zone.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-slate-200/90">
                            {st.morph}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0a0a0f]/90 px-5 py-2.5 text-[11px] text-slate-400 sm:px-6">
              <span>
                Showing <strong className="text-slate-200">{filteredStations.length}</strong> of{' '}
                <strong className="text-slate-200">{stations.length}</strong> periods
              </span>
              <span>Interactive Contour Analytics</span>
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATION TOAST */}
      {toastMsg && (
        <div className="pointer-events-none fixed top-[22px] left-1/2 z-60 -translate-x-1/2 rounded-full border border-white/16 bg-[#12121a]/95 px-4 py-2 text-xs font-medium text-white shadow-[0_12px_30px_rgba(0,0,0,0.85)]">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default ContourLineChart;

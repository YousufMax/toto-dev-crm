import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Receipt, ShoppingBag } from 'lucide-react';
import { api } from '../api';
import { DashboardKPIs, Order } from '../types';
import { DeliveryBadge } from '../components/Badges';
import { formatCurrency } from '../utils/formatters';
import { ContourLineChart, ContourStationPoint } from '../components/ui/countour-line-chart';
import { bdtTickFormatter } from '../utils/contourAnalytics';
import { useAuth } from '../context/AuthContext';
import {
  Avatar,
  KpiCard,
  Panel,
  Ring,
  Segmented,
  Spark,
  TweenNum,
} from '../components/ui/creator-dashboard';

interface DashboardViewProps {
  onSelectOrder: (order: Order) => void;
  onOpenNewOrder: () => void;
  onOpenNewExpense: () => void;
}

const DONUT_HUES = [214, 152, 268, 28, 330, 196];

export const DashboardView: React.FC<DashboardViewProps> = ({
  onSelectOrder,
  onOpenNewOrder,
  onOpenNewExpense,
}) => {
  const { user } = useAuth();
  const [datePreset, setDatePreset] = useState<'today' | '7days' | 'month' | 'year' | 'all'>('month');
  const [kpis, setKpis] = useState<DashboardKPIs | null>(null);
  const [dailyData, setDailyData] = useState<any[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [breakdowns, setBreakdowns] = useState<any>({ categoryBreakdown: [], repBreakdown: [] });
  const [loading, setLoading] = useState(true);
  const [activeMetric, setActiveMetric] = useState<'sales' | 'collections' | 'expenses' | 'net'>('sales');
  const [hoverDonut, setHoverDonut] = useState<number>(-1);

  const getDateRange = (): Record<string, string> => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    if (datePreset === 'today') return { startDate: todayStr, endDate: todayStr };
    if (datePreset === '7days') {
      const d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return { startDate: d.toISOString().slice(0, 10), endDate: todayStr };
    }
    if (datePreset === 'month') {
      const startOfMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      return { startDate: startOfMonth, endDate: todayStr };
    }
    if (datePreset === 'year') {
      return { startDate: `${now.getFullYear()}-01-01`, endDate: todayStr };
    }
    return {};
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const range = getDateRange();
      const [kpiRes, dailyRes, ordersRes, breakRes] = await Promise.all([
        api.getKPIs(range),
        api.getDailyReport(14),
        api.getOrders(),
        api.getBreakdowns(range),
      ]);

      setKpis(kpiRes.kpis);
      setDailyData(dailyRes.dailyData || []);
      setRecentOrders((ordersRes.orders || []).slice(0, 8));
      setBreakdowns(breakRes);
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [datePreset]);

  const salesSpark = useMemo(() => dailyData.map((d) => Number(d.sales || 0)), [dailyData]);
  const collSpark = useMemo(() => dailyData.map((d) => Number(d.collections || 0)), [dailyData]);
  const expSpark = useMemo(() => dailyData.map((d) => Number(d.expenses || 0)), [dailyData]);
  const netSpark = useMemo(
    () => dailyData.map((d) => Math.max(0, Number(d.collections || 0) - Number(d.expenses || 0))),
    [dailyData]
  );

  const totalSales = Number(kpis?.sales.totalSales || 0);
  const totalCollection = Number(kpis?.sales.totalCollection || 0);
  const totalExpenses = Number(kpis?.expenses.totalExpenses || 0);
  const netResult = Number(kpis?.profitability.estimatedOperatingResult || 0);
  const profitMargin = Number(kpis?.profitability.profitMarginPercent || 0);
  const collectionRate = totalSales > 0 ? Math.min(100, (totalCollection / totalSales) * 100) : 0;

  const totalAgreedPayout = Number(kpis?.payouts.totalPayoutAgreed || 0);
  const totalAdvancePaid = Number(kpis?.payouts.totalAdvancePaid || 0);
  const totalDuePayable = Number(kpis?.payouts.totalDuePayable || 0);
  const payoutProgress = totalAgreedPayout > 0 ? Math.min(1, totalAdvancePaid / totalAgreedPayout) : 0;

  const totalOrdersCount = Number(kpis?.sales.ordersCount || 0);
  const activeOrdersCount = Number(kpis?.sales.activeOrders || 0);
  const completedOrdersCount = Number(kpis?.sales.completedOrders || 0);
  const paidOrdersCount = recentOrders.filter((o) => o.paymentStatus === 'Paid').length;

  const funnelSteps = [
    { label: 'Total Booked Orders', count: totalOrdersCount, pct: 100 },
    { label: 'Active In Progress', count: activeOrdersCount + completedOrdersCount, pct: totalOrdersCount ? Math.round(((activeOrdersCount + completedOrdersCount) / totalOrdersCount) * 100) : 0 },
    { label: 'Delivered / Completed', count: completedOrdersCount, pct: totalOrdersCount ? Math.round((completedOrdersCount / totalOrdersCount) * 100) : 0 },
    { label: 'Cash Collection Rate', count: Math.round(collectionRate), pct: Math.round(collectionRate), isPct: true },
  ];

  const topCategories = (breakdowns.categoryBreakdown || []).slice(0, 5);
  const donutTotal = topCategories.reduce((s: number, c: any) => s + Number(c.amount || 0), 0) || 1;

  if (loading && !kpis) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#8b7dff] border-t-transparent" />
      </div>
    );
  }

  return (
    <div
      className="relative w-full overflow-hidden rounded-[20px] border text-[#f2f2f4]"
      style={{
        background: '#09090b',
        borderColor: 'rgba(255,255,255,0.07)',
        ['--bg' as any]: '#09090b',
        ['--card' as any]: '#111113',
        ['--card2' as any]: '#16161a',
        ['--bd' as any]: 'rgba(255,255,255,.07)',
        ['--bd2' as any]: 'rgba(255,255,255,.12)',
        ['--tx' as any]: '#f2f2f4',
        ['--tx2' as any]: 'rgba(242,242,244,.62)',
        ['--tx3' as any]: 'rgba(242,242,244,.38)',
        ['--hv' as any]: 'rgba(255,255,255,.04)',
        ['--grid' as any]: 'rgba(255,255,255,.06)',
        ['--acc' as any]: '#8b7dff',
        ['--acc2' as any]: 'rgba(139,125,255,.16)',
        ['--good' as any]: '#34d399',
        ['--bad' as any]: '#fb7185',
        ['--shadow' as any]: '0 1px 0 rgba(255,255,255,.03) inset, 0 10px 30px -12px rgba(0,0,0,.6)',
      }}
    >
      {/* Top Bar */}
      <div
        className="flex flex-wrap items-center gap-3 border-b px-4 py-3.5 sm:px-6"
        style={{ borderColor: 'var(--bd)' }}
      >
        <div className="mr-auto flex min-w-0 items-center gap-3">
          <Avatar name={user?.name || 'TOTO Admin'} />
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-2">
              <span className="truncate text-[15px] font-semibold tracking-[-0.01em]">
                {user?.name || 'Executive Control'}
              </span>
              <span
                className="rounded-full px-2 py-[1px] text-[10px] font-semibold"
                style={{ background: 'var(--acc2)', color: 'var(--acc)' }}
              >
                {user?.role || 'Super Admin'}
              </span>
            </div>
            <div className="truncate text-[12px]" style={{ color: 'var(--tx3)' }}>
              TOTO Dev CRM · {totalOrdersCount} orders · {completedOrdersCount} delivered
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewExpense}
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border px-3 text-xs font-medium transition-colors hover:bg-[var(--hv)]"
            style={{ borderColor: 'var(--bd2)', background: 'var(--card)' }}
          >
            <Receipt className="h-3.5 w-3.5 text-rose-400" />
            <span>+ Expense</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewOrder}
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: 'var(--acc)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Order</span>
          </button>
          <Segmented
            value={datePreset}
            onChange={(v) => setDatePreset(v as any)}
            options={[
              { v: 'today', l: '1D' },
              { v: '7days', l: '7D' },
              { v: 'month', l: '30D' },
              { v: 'year', l: '12M' },
              { v: 'all', l: 'ALL' },
            ]}
          />
        </div>
      </div>

      <div className="grid gap-4 p-4 sm:p-6">
        {/* 5-Column KPI Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <KpiCard
            label="Booked Sales"
            value={totalSales}
            money="৳"
            valueFormatter={(n) => formatCurrency(Math.round(n))}
            delta={totalSales > 0 ? 12.4 : 0}
            spark={salesSpark}
            active={activeMetric === 'sales'}
            onClick={() => setActiveMetric('sales')}
            delay={0}
          />
          <KpiCard
            label="Cash Collected"
            value={totalCollection}
            money="৳"
            valueFormatter={(n) => formatCurrency(Math.round(n))}
            delta={collectionRate}
            spark={collSpark}
            active={activeMetric === 'collections'}
            onClick={() => setActiveMetric('collections')}
            delay={40}
          />
          <KpiCard
            label="Total Expenses"
            value={totalExpenses}
            money="৳"
            valueFormatter={(n) => formatCurrency(Math.round(n))}
            delta={-Math.abs(kpis?.expenses.expensesCount || 0)}
            spark={expSpark}
            active={activeMetric === 'expenses'}
            onClick={() => setActiveMetric('expenses')}
            delay={80}
          />
          <KpiCard
            label="Net Operating"
            value={netResult}
            money="৳"
            valueFormatter={(n) => formatCurrency(Math.round(n))}
            delta={profitMargin}
            spark={netSpark}
            active={activeMetric === 'net'}
            onClick={() => setActiveMetric('net')}
            delay={120}
          />

          {/* Collection Efficiency Ring Card */}
          <div
            className="col-span-2 flex flex-col justify-between rounded-[14px] border p-4 lg:col-span-1"
            style={{
              background: 'var(--card)',
              borderColor: 'var(--bd)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div className="text-[12px] font-medium" style={{ color: 'var(--tx2)' }}>
              Collection Rate
            </div>
            <div className="mt-1 flex items-end justify-between gap-2">
              <TweenNum
                value={collectionRate}
                format={(n) => n.toFixed(1) + '%'}
                className="text-[24px] font-semibold tracking-[-0.03em]"
              />
              <Ring value={Math.min(1, collectionRate / 100)} />
            </div>
            <div className="mt-1 text-[11px]" style={{ color: 'var(--tx3)' }}>
              Due: <span className="font-mono text-rose-400">{formatCurrency(kpis?.sales.totalOutstanding)}</span>
            </div>
          </div>
        </div>

        {/* Main Contour Chart (UNCHANGED) + Live Operations Feed */}
        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <ContourLineChart
            title="Daily Financial Trajectory (Last 14 Days)"
            subtitle="Booked Sales vs Cash Collections vs Operational Costs"
            baseLabel="Expenses"
            topLabel="Peak Sales"
            secondaryLabel="Cash Collected"
            valueFormatter={(val) => formatCurrency(val)}
            tickFormatter={bdtTickFormatter}
            csvFilename="daily_financial_trajectory_14d.csv"
            heightClassName="h-[300px]"
            data={dailyData.map((d, idx, arr): ContourStationPoint => {
              const expenses = Number(d.expenses || 0);
              const collections = Number(d.collections || 0);
              const sales = Number(d.sales || 0);
              const top = Math.max(sales, collections, expenses);
              const prevTop =
                idx > 0
                  ? Math.max(
                      Number(arr[idx - 1].sales || 0),
                      Number(arr[idx - 1].collections || 0),
                      Number(arr[idx - 1].expenses || 0)
                    )
                  : top;
              const slope = prevTop > 0 ? ((top - prevTop) / prevTop) * 100 : 0;
              return {
                sta: String(d.date || `Day ${idx + 1}`).slice(-5),
                dist: idx + 1,
                base: expenses,
                top,
                secondary: collections,
                slope,
                morph: collections >= expenses ? 'Net Positive Flow' : 'Cost Heavy Day',
              };
            })}
          />

          {/* Live Order & Workload Feed */}
          <Panel>
            <div className="flex items-center justify-between px-5 pb-2 pt-4">
              <div>
                <div className="text-[13px] font-semibold">Live Pipeline</div>
                <div className="text-[11.5px]" style={{ color: 'var(--tx3)' }}>
                  Latest order activity
                </div>
              </div>
              <div
                className="flex items-center gap-2 rounded-full border px-2.5 py-1 text-[12px]"
                style={{ borderColor: 'var(--bd)' }}
              >
                <span className="relative grid h-2 w-2 place-items-center">
                  <span
                    className="cd-ping absolute h-2 w-2 rounded-full"
                    style={{ background: 'var(--good)' }}
                  />
                  <span className="h-2 w-2 rounded-full" style={{ background: 'var(--good)' }} />
                </span>
                <span className="font-mono font-semibold tabular-nums">{activeOrdersCount}</span>
                <span style={{ color: 'var(--tx3)' }}>active</span>
              </div>
            </div>

            <div className="flex flex-col px-3 pb-3">
              {recentOrders.slice(0, 6).map((o, i) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelectOrder(o)}
                  className="flex items-center gap-3 rounded-[10px] px-2 py-2 text-left transition-colors hover:bg-[var(--hv)]"
                  style={{ opacity: 1 - i * 0.06 }}
                >
                  <span
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] text-[11px] font-bold"
                    style={{ background: 'var(--acc2)', color: 'var(--acc)' }}
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-[12.5px] font-medium text-white">
                      {o.clientName}
                    </div>
                    <div className="truncate text-[11px]" style={{ color: 'var(--tx3)' }}>
                      {o.id} · {o.serviceName}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11.5px] font-semibold tabular-nums text-emerald-400">
                    {formatCurrency(o.totalAmount)}
                  </span>
                </button>
              ))}
              {recentOrders.length === 0 && (
                <p className="px-3 py-6 text-center text-xs" style={{ color: 'var(--tx3)' }}>
                  No recent orders recorded yet.
                </p>
              )}
            </div>
          </Panel>
        </div>

        {/* 3-Column Row: Pipeline Funnel / Expense Donut / 14-Day Activity Intensity */}
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Funnel */}
          <Panel title="Delivery & Collection Funnel" sub="Order progression across stages">
            <div className="flex flex-col gap-3 px-5 pb-5 pt-1">
              {funnelSteps.map((f, i) => (
                <div key={f.label}>
                  <div className="mb-1.5 flex items-baseline justify-between text-[12px]">
                    <span style={{ color: 'var(--tx2)' }}>{f.label}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {f.isPct ? `${f.count}%` : f.count}
                      <span className="ml-2 text-[10.5px]" style={{ color: 'var(--tx3)' }}>
                        {f.pct}%
                      </span>
                    </span>
                  </div>
                  <div className="h-[20px] overflow-hidden rounded-[6px]" style={{ background: 'var(--hv)' }}>
                    <div
                      className="cd-grow h-full rounded-[6px]"
                      style={{
                        width: `${Math.max(4, f.pct)}%`,
                        animationDelay: `${i * 70}ms`,
                        background: `linear-gradient(90deg, var(--acc), color-mix(in srgb, var(--acc) ${100 - i * 18}%, #22d3ee))`,
                        opacity: 1 - i * 0.12,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          {/* Expense Breakdown Donut */}
          <Panel title="Expense Distribution" sub="Cost centers by category">
            <div className="flex items-center gap-4 px-5 pb-5 pt-1">
              <div className="relative shrink-0">
                <svg width="120" height="120" viewBox="0 0 120 120" className="-rotate-90">
                  <circle cx="60" cy="60" r={46} fill="none" strokeWidth="14" style={{ stroke: 'var(--hv)' }} />
                  {(() => {
                    const c = 2 * Math.PI * 46;
                    let acc = 0;
                    return topCategories.map((cat: any, i: number) => {
                      const share = Number(cat.amount || 0) / donutTotal;
                      const el = (
                        <circle
                          key={cat.category}
                          cx="60"
                          cy="60"
                          r={46}
                          fill="none"
                          strokeWidth={hoverDonut === i ? 17 : 14}
                          strokeDasharray={`${Math.max(0, share * c - 2)} ${c}`}
                          strokeDashoffset={-acc * c}
                          style={{
                            stroke: `hsl(${DONUT_HUES[i % DONUT_HUES.length]} 72% 56%)`,
                            transition: 'stroke-width .15s',
                            opacity: hoverDonut >= 0 && hoverDonut !== i ? 0.35 : 1,
                          }}
                          onPointerEnter={() => setHoverDonut(i)}
                          onPointerLeave={() => setHoverDonut(-1)}
                        />
                      );
                      acc += share;
                      return el;
                    });
                  })()}
                </svg>
                <div className="pointer-events-none absolute inset-0 grid place-items-center text-center leading-tight">
                  <div>
                    <div className="font-mono text-[13px] font-semibold tabular-nums">
                      {hoverDonut >= 0 && topCategories[hoverDonut]
                        ? `${Math.round((Number(topCategories[hoverDonut].amount) / donutTotal) * 100)}%`
                        : formatCurrency(totalExpenses)}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--tx3)' }}>
                      {hoverDonut >= 0 && topCategories[hoverDonut]
                        ? topCategories[hoverDonut].category
                        : 'total cost'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                {topCategories.map((cat: any, i: number) => (
                  <div
                    key={cat.category}
                    className="flex items-center gap-2 rounded-[6px] px-1 text-[12px]"
                    onPointerEnter={() => setHoverDonut(i)}
                    onPointerLeave={() => setHoverDonut(-1)}
                    style={{ background: hoverDonut === i ? 'var(--hv)' : undefined }}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-[3px]"
                      style={{ background: `hsl(${DONUT_HUES[i % DONUT_HUES.length]} 72% 56%)` }}
                    />
                    <span className="min-w-0 flex-1 truncate" style={{ color: 'var(--tx2)' }}>
                      {cat.category}
                    </span>
                    <span className="font-mono tabular-nums">
                      {Math.round((Number(cat.amount || 0) / donutTotal) * 100)}%
                    </span>
                  </div>
                ))}
                {topCategories.length === 0 && (
                  <p className="text-xs" style={{ color: 'var(--tx3)' }}>
                    No expense categories yet.
                  </p>
                )}
              </div>
            </div>
          </Panel>

          {/* 14-Day Activity Intensity */}
          <Panel title="14-Day Revenue Heatmap" sub="Daily booking intensity">
            <div className="px-5 pb-5 pt-1">
              <div className="grid grid-cols-7 gap-2">
                {dailyData.map((d, idx) => {
                  const maxS = Math.max(1, ...dailyData.map((x) => Number(x.sales || 0)));
                  const ratio = Number(d.sales || 0) / maxS;
                  return (
                    <div
                      key={d.date || idx}
                      title={`${d.date}: ${formatCurrency(d.sales)}`}
                      className="flex flex-col items-center gap-1 rounded-[8px] border p-2"
                      style={{
                        borderColor: 'var(--bd)',
                        background:
                          ratio <= 0
                            ? 'var(--hv)'
                            : `color-mix(in srgb, var(--acc) ${Math.round(18 + ratio * 75)}%, transparent)`,
                      }}
                    >
                      <span className="text-[10px]" style={{ color: 'var(--tx2)' }}>
                        {String(d.date || '').slice(-2)}
                      </span>
                      <span className="font-mono text-[10px] font-semibold">
                        {bdtTickFormatter(Number(d.sales || 0))}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-[10px] border p-2.5" style={{ borderColor: 'var(--bd)', background: 'var(--card2)' }}>
                  <div className="text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--tx3)' }}>Active</div>
                  <div className="mt-0.5 font-mono text-[14px] font-semibold">{activeOrdersCount}</div>
                </div>
                <div className="rounded-[10px] border p-2.5" style={{ borderColor: 'var(--bd)', background: 'var(--card2)' }}>
                  <div className="text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--tx3)' }}>Delivered</div>
                  <div className="mt-0.5 font-mono text-[14px] font-semibold text-emerald-400">{completedOrdersCount}</div>
                </div>
                <div className="rounded-[10px] border p-2.5" style={{ borderColor: 'var(--bd)', background: 'var(--card2)' }}>
                  <div className="text-[10px] uppercase tracking-[0.06em]" style={{ color: 'var(--tx3)' }}>Paid</div>
                  <div className="mt-0.5 font-mono text-[14px] font-semibold">{paidOrdersCount}</div>
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* Bottom 2-Column Row: Recent Orders Table + Resource Payouts Card */}
        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <Panel title="Recent Orders" sub="Click any row to open order details">
            <div className="cd-scroll overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-[12.5px]">
                <thead>
                  <tr
                    className="text-left text-[11px] font-medium uppercase tracking-[0.06em]"
                    style={{ color: 'var(--tx3)' }}
                  >
                    <th className="py-2 pl-5 pr-2 font-medium">Order</th>
                    <th className="px-2 py-2 font-medium">Client & Service</th>
                    <th className="px-2 py-2 font-medium">Rep</th>
                    <th className="px-2 py-2 text-right font-medium">Amount</th>
                    <th className="px-2 py-2 text-right font-medium">Collected</th>
                    <th className="py-2 pl-2 pr-5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.slice(0, 6).map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => onSelectOrder(o)}
                      className="cursor-pointer border-t transition-colors hover:bg-[var(--hv)]"
                      style={{ borderColor: 'var(--bd)' }}
                    >
                      <td className="py-2.5 pl-5 pr-2 font-mono text-[11.5px] font-semibold text-[#8b7dff]">
                        {o.id}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="font-medium text-white">{o.clientName}</div>
                        <div className="text-[11px]" style={{ color: 'var(--tx3)' }}>
                          {o.serviceName}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-[12px]" style={{ color: 'var(--tx2)' }}>
                        {o.salesRep}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatCurrency(o.totalAmount)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                        {formatCurrency(o.paidAmount)}
                      </td>
                      <td className="py-2.5 pl-2 pr-5 text-right">
                        <DeliveryBadge status={o.deliveryStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Resource Payouts Card (CreatorDashboard Payout Style) */}
          <div
            className="relative overflow-hidden rounded-[16px] border p-5"
            style={{
              borderColor: 'var(--bd)',
              background: 'linear-gradient(160deg, color-mix(in srgb, var(--acc) 22%, var(--card)), var(--card) 60%)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div
              aria-hidden
              className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full"
              style={{
                background: 'radial-gradient(closest-side, color-mix(in srgb, var(--acc) 35%, transparent), transparent)',
              }}
            />
            <div className="relative">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold">Resource Payouts</span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{
                    background: totalDuePayable === 0 ? 'rgba(52,211,153,.15)' : 'var(--hv)',
                    color: totalDuePayable === 0 ? 'var(--good)' : 'var(--tx2)',
                  }}
                >
                  {totalDuePayable === 0 ? 'Settled' : 'Payable Due'}
                </span>
              </div>

              <div className="mt-3 text-[11.5px]" style={{ color: 'var(--tx3)' }}>
                Outstanding Worker Payable
              </div>
              <div className="text-[30px] font-semibold tracking-[-0.03em] tabular-nums">
                {formatCurrency(totalDuePayable)}
              </div>

              <div className="mt-3 h-2 overflow-hidden rounded-full" style={{ background: 'var(--hv)' }}>
                <div
                  className="h-full rounded-full transition-[width] duration-700"
                  style={{
                    width: `${payoutProgress * 100}%`,
                    background: 'linear-gradient(90deg, var(--acc), #22d3ee)',
                  }}
                />
              </div>

              <div className="mt-1.5 flex justify-between text-[11px]" style={{ color: 'var(--tx3)' }}>
                <span>Advance Paid: {formatCurrency(totalAdvancePaid)}</span>
                <span>{Math.round(payoutProgress * 100)}%</span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-[12px]">
                <div
                  className="rounded-[10px] border p-2.5"
                  style={{ borderColor: 'var(--bd)', background: 'var(--card)' }}
                >
                  <div className="text-[10.5px] uppercase tracking-[0.06em]" style={{ color: 'var(--tx3)' }}>
                    Total Agreed
                  </div>
                  <div className="mt-0.5 font-mono font-medium tabular-nums">
                    {formatCurrency(totalAgreedPayout)}
                  </div>
                </div>
                <div
                  className="rounded-[10px] border p-2.5"
                  style={{ borderColor: 'var(--bd)', background: 'var(--card)' }}
                >
                  <div className="text-[10.5px] uppercase tracking-[0.06em]" style={{ color: 'var(--tx3)' }}>
                    Today Sales
                  </div>
                  <div className="mt-0.5 font-mono font-medium tabular-nums text-emerald-400">
                    {formatCurrency(kpis?.sales.todaySales)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

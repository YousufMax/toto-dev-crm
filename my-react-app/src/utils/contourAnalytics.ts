import { Order, Expense, Payout } from '../types';
import { ContourStationPoint } from '../components/ui/countour-line-chart';

export function bdtTickFormatter(val: number): string {
  if (val >= 1_000_000) return `৳${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `৳${(val / 1_000).toFixed(val % 1_000 === 0 ? 0 : 1)}k`;
  return `৳${Math.round(val)}`;
}

function getDhakaHour(isoOrDate?: string): number {
  if (!isoOrDate) return 0;
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return 0;
  // Convert to Asia/Dhaka (UTC+6)
  const utc = d.getTime() + d.getTimezoneOffset() * 60000;
  const dhaka = new Date(utc + 6 * 3600 * 1000);
  return dhaka.getHours();
}

function getDateKey(raw?: string): string {
  if (!raw) return 'Unknown';
  const match = raw.match(/\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return raw.slice(0, 10);
}

function computeSlope(prev: number, curr: number): number {
  if (prev <= 0) return curr > 0 ? 100 : 0;
  return ((curr - prev) / prev) * 100;
}

export function buildSalesContourData(
  orders: Order[],
  mode: 'daily' | 'hourly'
): ContourStationPoint[] {
  if (mode === 'hourly') {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      sales: 0,
      paid: 0,
      due: 0,
      count: 0,
    }));

    orders.forEach((o) => {
      const h = getDhakaHour(o.createdAt || o.bookingDate);
      buckets[h].sales += Number(o.totalAmount || 0);
      buckets[h].paid += Number(o.paidAmount || 0);
      buckets[h].due += Number(o.dueAmount || 0);
      buckets[h].count += 1;
    });

    return buckets.map((b, idx, arr) => {
      const prevTop = idx > 0 ? arr[idx - 1].sales : b.sales;
      const collRate = b.sales > 0 ? Math.round((b.paid / b.sales) * 100) : 0;
      return {
        sta: `${String(b.hour).padStart(2, '0')}:00`,
        dist: b.hour,
        base: b.due,
        top: b.sales,
        secondary: b.paid,
        slope: computeSlope(prevTop, b.sales),
        morph: b.count > 0 ? `${b.count} orders • ${collRate}% paid` : 'No orders',
      };
    });
  }

  const byDate = new Map<string, { sales: number; paid: number; due: number; count: number }>();
  orders.forEach((o) => {
    const key = getDateKey(o.bookingDate || o.createdAt);
    const cur = byDate.get(key) || { sales: 0, paid: 0, due: 0, count: 0 };
    cur.sales += Number(o.totalAmount || 0);
    cur.paid += Number(o.paidAmount || 0);
    cur.due += Number(o.dueAmount || 0);
    cur.count += 1;
    byDate.set(key, cur);
  });

  const sorted = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b));
  return sorted.map(([date, val], idx, arr) => {
    const prevTop = idx > 0 ? arr[idx - 1][1].sales : val.sales;
    const collRate = val.sales > 0 ? Math.round((val.paid / val.sales) * 100) : 0;
    return {
      sta: date.slice(5),
      dist: idx + 1,
      base: val.due,
      top: val.sales,
      secondary: val.paid,
      slope: computeSlope(prevTop, val.sales),
      morph: `${val.count} orders • ${collRate}% paid`,
    };
  });
}

export function buildExpensesContourData(
  expenses: Expense[],
  mode: 'daily' | 'hourly'
): ContourStationPoint[] {
  if (mode === 'hourly') {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      total: 0,
      approved: 0,
      pending: 0,
      count: 0,
    }));

    expenses.forEach((e) => {
      const h = getDhakaHour(e.dateTime || e.createdAt);
      const amt = Number(e.amount || 0);
      const isApproved = e.approvalStatus === 'Approved' || e.approvalStatus === 'Paid';
      buckets[h].total += amt;
      if (isApproved) buckets[h].approved += amt;
      else buckets[h].pending += amt;
      buckets[h].count += 1;
    });

    return buckets.map((b, idx, arr) => {
      const prevTop = idx > 0 ? arr[idx - 1].total : b.total;
      return {
        sta: `${String(b.hour).padStart(2, '0')}:00`,
        dist: b.hour,
        base: b.pending,
        top: b.total,
        secondary: b.approved,
        slope: computeSlope(prevTop, b.total),
        morph: b.count > 0 ? `${b.count} expenses` : 'No expenses',
      };
    });
  }

  const byDate = new Map<
    string,
    { total: number; approved: number; pending: number; count: number; cats: Map<string, number> }
  >();
  expenses.forEach((e) => {
    const key = getDateKey(e.dateTime || e.createdAt);
    const cur = byDate.get(key) || {
      total: 0,
      approved: 0,
      pending: 0,
      count: 0,
      cats: new Map<string, number>(),
    };
    const amt = Number(e.amount || 0);
    const isApproved = e.approvalStatus === 'Approved' || e.approvalStatus === 'Paid';
    cur.total += amt;
    if (isApproved) cur.approved += amt;
    else cur.pending += amt;
    cur.count += 1;
    const cat = e.category || 'General';
    cur.cats.set(cat, (cur.cats.get(cat) || 0) + amt);
    byDate.set(key, cur);
  });

  const sorted = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b));
  return sorted.map(([date, val], idx, arr) => {
    const prevTop = idx > 0 ? arr[idx - 1][1].total : val.total;
    let topCat = 'General';
    let topCatAmt = -1;
    val.cats.forEach((amt, cat) => {
      if (amt > topCatAmt) {
        topCatAmt = amt;
        topCat = cat;
      }
    });
    return {
      sta: date.slice(5),
      dist: idx + 1,
      base: val.pending,
      top: val.total,
      secondary: val.approved,
      slope: computeSlope(prevTop, val.total),
      morph: `${val.count} items • ${topCat}`,
    };
  });
}

export function buildPayoutsContourData(
  payouts: Payout[],
  mode: 'daily' | 'hourly' | 'resource'
): ContourStationPoint[] {
  if (mode === 'resource') {
    const byWorker = new Map<
      string,
      { agreed: number; advance: number; due: number; budget: number; count: number }
    >();
    payouts.forEach((p) => {
      const worker = p.resourceWorkerName || 'Unassigned';
      const cur = byWorker.get(worker) || { agreed: 0, advance: 0, due: 0, budget: 0, count: 0 };
      cur.agreed += Number(p.agreedPayoutAmount || 0);
      cur.advance += Number(p.advancePaid || 0);
      cur.due += Number(p.dueFinalPayable || 0);
      cur.budget += Number(p.totalProjectBudget || 0);
      cur.count += 1;
      byWorker.set(worker, cur);
    });

    const sorted = Array.from(byWorker.entries()).sort(([, a], [, b]) => b.agreed - a.agreed);
    return sorted.map(([worker, val], idx, arr) => {
      const prevTop = idx > 0 ? arr[idx - 1][1].agreed : val.agreed;
      const ratio = val.budget > 0 ? Math.round((val.agreed / val.budget) * 100) : 0;
      return {
        sta: worker.split(' ')[0],
        dist: idx + 1,
        base: val.due,
        top: val.agreed,
        secondary: val.advance,
        slope: computeSlope(prevTop, val.agreed),
        morph: `${val.count} projects • ${ratio}% of budget`,
      };
    });
  }

  if (mode === 'hourly') {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      agreed: 0,
      advance: 0,
      due: 0,
      count: 0,
    }));

    payouts.forEach((p) => {
      const h = getDhakaHour(p.createdAt || p.updatedAt);
      buckets[h].agreed += Number(p.agreedPayoutAmount || 0);
      buckets[h].advance += Number(p.advancePaid || 0);
      buckets[h].due += Number(p.dueFinalPayable || 0);
      buckets[h].count += 1;
    });

    return buckets.map((b, idx, arr) => {
      const prevTop = idx > 0 ? arr[idx - 1].agreed : b.agreed;
      return {
        sta: `${String(b.hour).padStart(2, '0')}:00`,
        dist: b.hour,
        base: b.due,
        top: b.agreed,
        secondary: b.advance,
        slope: computeSlope(prevTop, b.agreed),
        morph: b.count > 0 ? `${b.count} payouts` : 'No payouts',
      };
    });
  }

  const byDate = new Map<string, { agreed: number; advance: number; due: number; count: number }>();
  payouts.forEach((p) => {
    const key = getDateKey(p.createdAt || p.updatedAt);
    const cur = byDate.get(key) || { agreed: 0, advance: 0, due: 0, count: 0 };
    cur.agreed += Number(p.agreedPayoutAmount || 0);
    cur.advance += Number(p.advancePaid || 0);
    cur.due += Number(p.dueFinalPayable || 0);
    cur.count += 1;
    byDate.set(key, cur);
  });

  const sorted = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b));
  return sorted.map(([date, val], idx, arr) => {
    const prevTop = idx > 0 ? arr[idx - 1][1].agreed : val.agreed;
    const paidPct = val.agreed > 0 ? Math.round((val.advance / val.agreed) * 100) : 0;
    return {
      sta: date.slice(5),
      dist: idx + 1,
      base: val.due,
      top: val.agreed,
      secondary: val.advance,
      slope: computeSlope(prevTop, val.agreed),
      morph: `${val.count} payouts • ${paidPct}% advance`,
    };
  });
}

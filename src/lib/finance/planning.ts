export type DayRuleType = 'fixed' | 'business_before' | 'last_day';

export interface PlanningItem {
  id: string;
  title: string;
  type: 'income' | 'expense';
  amount: number;
  day: number; // 1..31 (ignored when dayRule === 'last_day')
  dayRule: DayRuleType;
  category: string;
  isVA?: boolean;
  startMonth?: string; // YYYY-MM
  endMonth?: string; // YYYY-MM
  isActive: boolean;
}

export interface DailyProjectionRow {
  day: number;
  dateISO: string;
  weekdayLabel: string;
  incomes: Array<{ id: string; title: string; amount: number; category: string; isVA?: boolean }>;
  expenses: Array<{ id: string; title: string; amount: number; category: string }>;
  dayIncome: number;
  dayExpense: number;
  netDay: number;
  projectedBalance: number;
}

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/**
 * Resolves the actual day-of-month (1..daysInMonth) when an item occurs in `yearMonth` (YYYY-MM).
 * - 'last_day': always the last calendar day of the month (28/29/30/31)
 * - 'business_before': if `day` falls on Saturday (6) or Sunday (0), moves back to Friday
 *   (and clamps to at least day 1 if the 1st were a weekend, though day 5/20 always stay in-month)
 * - 'fixed': exact day clamped to daysInMonth
 */
export function resolveEffectiveDay(
  year: number,
  month: number, // 1..12
  day: number,
  dayRule: DayRuleType
): number {
  const daysInMonth = new Date(year, month, 0).getDate();
  if (dayRule === 'last_day') {
    return daysInMonth;
  }

  const clamped = Math.max(1, Math.min(day, daysInMonth));
  if (dayRule === 'business_before') {
    const dt = new Date(year, month - 1, clamped);
    const dow = dt.getDay(); // 0 = Sun, 6 = Sat
    if (dow === 6) return Math.max(1, clamped - 1);
    if (dow === 0) return Math.max(1, clamped - 2);
  }

  return clamped;
}

export function isItemActiveInMonth(item: PlanningItem, yearMonth: string): boolean {
  if (!item.isActive) return false;
  if (item.startMonth && yearMonth < item.startMonth) return false;
  if (item.endMonth && yearMonth > item.endMonth) return false;
  return true;
}

export function buildDailyProjection(
  yearMonth: string, // YYYY-MM
  items: PlanningItem[],
  options?: {
    initialBalance?: number;
  }
): {
  days: DailyProjectionRow[];
  totalIncome: number;
  totalExpense: number;
  endingBalance: number;
  lowestBalance: number;
  lowestDay: number;
} {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || new Date().getMonth() + 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const initialBalance = Number(options?.initialBalance ?? 0);

  const activeItems = items.filter((item) => isItemActiveInMonth(item, yearMonth));

  const byDay = new Map<number, PlanningItem[]>();
  for (const item of activeItems) {
    const effDay = resolveEffectiveDay(year, month, item.day, item.dayRule);
    const list = byDay.get(effDay) || [];
    list.push(item);
    byDay.set(effDay, list);
  }

  const days: DailyProjectionRow[] = [];
  let running = initialBalance;
  let totalIncome = 0;
  let totalExpense = 0;
  let lowestBalance = initialBalance;
  let lowestDay = 1;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, month - 1, d);
    const dateISO = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const weekdayLabel = WEEKDAY_SHORT[dateObj.getDay()];
    const dayItems = byDay.get(d) || [];

    const incomes = dayItems
      .filter((i) => i.type === 'income')
      .map((i) => ({
        id: i.id,
        title: i.title,
        amount: i.amount,
        category: i.category,
        isVA: i.isVA,
      }));

    const expenses = dayItems
      .filter((i) => i.type === 'expense')
      .map((i) => ({
        id: i.id,
        title: i.title,
        amount: i.amount,
        category: i.category,
      }));

    const dayIncome = incomes.reduce((s, i) => s + i.amount, 0);
    const dayExpense = expenses.reduce((s, e) => s + e.amount, 0);
    const netDay = Math.round((dayIncome - dayExpense) * 100) / 100;
    running = Math.round((running + netDay) * 100) / 100;

    totalIncome = Math.round((totalIncome + dayIncome) * 100) / 100;
    totalExpense = Math.round((totalExpense + dayExpense) * 100) / 100;

    if (running < lowestBalance || d === 1) {
      if (d === 1 || running < lowestBalance) {
        lowestBalance = running;
        lowestDay = d;
      }
    }

    days.push({
      day: d,
      dateISO,
      weekdayLabel,
      incomes,
      expenses,
      dayIncome,
      dayExpense,
      netDay,
      projectedBalance: running,
    });
  }

  return {
    days,
    totalIncome,
    totalExpense,
    endingBalance: running,
    lowestBalance,
    lowestDay,
  };
}

/**
 * Sums remaining planned expenses in the month strictly after `currentDay`.
 */
export function sumRemainingMonthExpenses(
  days: DailyProjectionRow[],
  currentDay: number
): number {
  const sum = days
    .filter((d) => d.day > currentDay)
    .reduce((acc, d) => acc + d.dayExpense, 0);
  return Math.round(sum * 100) / 100;
}

/**
 * D = S - G - P
 * S: real bank balance
 * G: unpaid future expenses in the rest of the month
 * P: operational floor (default R$ 1.000,00)
 */
export function computeAvailableToSave(
  realBalance: number,
  futureUnpaidExpenses: number,
  operationalFloor = 1000
): {
  rawDelta: number;
  availableToSave: number;
  S: number;
  G: number;
  P: number;
} {
  const S = Math.round((Number(realBalance) || 0) * 100) / 100;
  const G = Math.round((Number(futureUnpaidExpenses) || 0) * 100) / 100;
  const P = Math.round((Number(operationalFloor) || 0) * 100) / 100;
  const rawDelta = Math.round((S - G - P) * 100) / 100;
  return {
    rawDelta,
    availableToSave: Math.max(0, rawDelta),
    S,
    G,
    P,
  };
}

export const DEFAULT_JOAO_PEDRO_PLANNING_ITEMS: PlanningItem[] = [
  // Entradas
  {
    id: 'plan-inc-vw1',
    title: 'Volkswagen Salário (1ª)',
    type: 'income',
    amount: 1329.78,
    day: 5,
    dayRule: 'business_before',
    category: 'Salário',
    isActive: true,
  },
  {
    id: 'plan-inc-va',
    title: 'Volkswagen Vale Alimentação',
    type: 'income',
    amount: 1000.0,
    day: 5,
    dayRule: 'fixed',
    category: 'Benefício',
    isVA: true,
    isActive: true,
  },
  {
    id: 'plan-inc-vw2',
    title: 'Volkswagen Salário (2ª)',
    type: 'income',
    amount: 1454.63,
    day: 20,
    dayRule: 'business_before',
    category: 'Salário',
    isActive: true,
  },
  {
    id: 'plan-inc-sesi',
    title: 'SESI Salário',
    type: 'income',
    amount: 1620.0,
    day: 31,
    dayRule: 'last_day',
    category: 'Salário',
    isActive: true,
  },

  // Saídas Dia 4
  {
    id: 'plan-exp-casamento',
    title: 'Casamento',
    type: 'expense',
    amount: 1800.0,
    day: 4,
    dayRule: 'fixed',
    category: 'Casa & Casamento',
    isActive: true,
  },

  // Saídas Dia 5
  {
    id: 'plan-exp-casa',
    title: 'Casa',
    type: 'expense',
    amount: 1331.89,
    day: 5,
    dayRule: 'fixed',
    category: 'Casa & Casamento',
    isActive: true,
  },
  {
    id: 'plan-exp-ajuda',
    title: 'Ajuda mensal',
    type: 'expense',
    amount: 200.0,
    day: 5,
    dayRule: 'fixed',
    category: 'Fixo',
    isActive: true,
  },
  {
    id: 'plan-exp-canal',
    title: 'Canal (parcela 4x)',
    type: 'expense',
    amount: 375.0,
    day: 5,
    dayRule: 'fixed',
    category: 'Parcelamento',
    endMonth: '2027-01',
    isActive: true,
  },
  {
    id: 'plan-exp-cabelo',
    title: 'Cabelo',
    type: 'expense',
    amount: 85.0,
    day: 5,
    dayRule: 'fixed',
    category: 'Saúde',
    isActive: true,
  },
  {
    id: 'plan-exp-gasolina-1',
    title: 'Gasolina (1ª quinzena)',
    type: 'expense',
    amount: 300.0,
    day: 5,
    dayRule: 'fixed',
    category: 'Carro',
    isActive: true,
  },

  // Saídas Dia 7 (Faturas de Cartão — ciclo do mês anterior pago no dia 7)
  {
    id: 'plan-exp-inter',
    title: 'Fatura Inter (ciclo anterior: Canva + Mobills)',
    type: 'expense',
    amount: 54.9,
    day: 7,
    dayRule: 'fixed',
    category: 'Cartão Inter',
    isActive: true,
  },
  {
    id: 'plan-exp-itau',
    title: 'Fatura Itaú (ciclo anterior: Seguro, Google, Processador, Monitor)',
    type: 'expense',
    amount: 450.43,
    day: 7,
    dayRule: 'fixed',
    category: 'Cartão Itaú',
    isActive: true,
  },

  // Saídas Dia 10
  {
    id: 'plan-exp-internet',
    title: 'Conta internet',
    type: 'expense',
    amount: 115.0,
    day: 10,
    dayRule: 'fixed',
    category: 'Fixo',
    isActive: true,
  },

  // Saídas Dia 20
  {
    id: 'plan-exp-dados',
    title: 'Plano Dados',
    type: 'expense',
    amount: 64.0,
    day: 20,
    dayRule: 'fixed',
    category: 'Fixo',
    isActive: true,
  },
  {
    id: 'plan-exp-gasolina-2',
    title: 'Gasolina (2ª quinzena)',
    type: 'expense',
    amount: 300.0,
    day: 20,
    dayRule: 'fixed',
    category: 'Carro',
    isActive: true,
  },
];

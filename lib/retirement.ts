/**
 * Year-by-year retirement projection in today's money.
 *
 * Returns are entered after inflation, so every figure keeps today's buying
 * power and no separate inflation term is needed. Contributions arrive at the
 * end of each working year; spending is taken at the start of each retired
 * year. Both are the cautious choice. Taxes are not modelled.
 */

export interface IncomeStream {
  id: string;
  name: string;
  startAge: number;
  annualAmount: number;
}

export interface RetirementInputs {
  currentAge: number;
  retirementAge: number;
  /** The plan must last through this age. */
  endAge: number;
  currentSavings: number;
  annualContribution: number;
  annualSpending: number;
  /** Percent, after inflation. */
  realReturnBefore: number;
  realReturnAfter: number;
  streams: IncomeStream[];
}

export interface RetirementPoint {
  age: number;
  balance: number;
}

export interface RetirementProjection {
  /** Balance at each birthday from the current age to the year after `endAge`. */
  points: RetirementPoint[];
  balanceAtRetirement: number;
  requiredAtRetirement: number;
  /** First retired age whose spending is not fully covered; null when the plan lasts. */
  depletionAge: number | null;
  /** Earliest age at which retiring lasts through `endAge`; null when none does. */
  earliestRetirementAge: number | null;
  /** Extra yearly saving that closes the gap; null when no working years remain. */
  extraAnnualSavings: number | null;
}

/** Returns the first problem with the inputs, or null. */
export function retirementInputError(input: RetirementInputs): string | null {
  const ages = [input.currentAge, input.retirementAge, input.endAge, ...input.streams.map((s) => s.startAge)];
  if (ages.some((age) => !Number.isInteger(age) || age < 0 || age > 120)) {
    return "Ages must be whole numbers from 0 to 120.";
  }
  if (input.retirementAge < input.currentAge) return "Retirement age cannot be before your current age.";
  if (input.endAge < input.retirementAge) return "The plan must last until at least your retirement age.";
  const amounts = [
    input.currentSavings, input.annualContribution, input.annualSpending,
    ...input.streams.map((s) => s.annualAmount),
  ];
  if (amounts.some((amount) => !Number.isFinite(amount) || amount < 0)) {
    return "Amounts must be zero or more.";
  }
  const returns = [input.realReturnBefore, input.realReturnAfter];
  if (returns.some((rate) => !Number.isFinite(rate) || rate < -20 || rate > 20)) {
    return "Returns must be between -20% and 20%.";
  }
  return null;
}

function netSpendingAt(input: RetirementInputs, age: number): number {
  const income = input.streams
    .filter((stream) => age >= stream.startAge)
    .reduce((sum, stream) => sum + stream.annualAmount, 0);
  return input.annualSpending - income;
}

function simulate(input: RetirementInputs, retirementAge: number) {
  const points: RetirementPoint[] = [];
  let balance = input.currentSavings;
  let depletionAge: number | null = null;
  for (let age = input.currentAge; age <= input.endAge; age += 1) {
    points.push({ age, balance });
    if (age < retirementAge) {
      balance = balance * (1 + input.realReturnBefore / 100) + input.annualContribution;
      continue;
    }
    const left = balance - netSpendingAt(input, age);
    // Sub-cent shortfalls are rounding, not an unfunded year.
    if (left < -0.005) depletionAge ??= age;
    balance = Math.max(0, left) * (1 + input.realReturnAfter / 100);
  }
  points.push({ age: input.endAge + 1, balance });
  return { points, depletionAge };
}

/** Smallest balance on the retirement birthday that covers every later year. */
function requiredBalance(input: RetirementInputs): number {
  const growth = 1 + input.realReturnAfter / 100;
  let needed = 0;
  for (let age = input.endAge; age >= input.retirementAge; age -= 1) {
    needed = Math.max(0, needed / growth + netSpendingAt(input, age));
  }
  return needed;
}

function extraSavings(input: RetirementInputs, gap: number): number | null {
  if (gap <= 0) return 0;
  const years = input.retirementAge - input.currentAge;
  if (years === 0) return null;
  const rate = input.realReturnBefore / 100;
  const growthOfOne = rate === 0 ? years : Math.expm1(years * Math.log1p(rate)) / rate;
  return gap / growthOfOne;
}

/** Callers must check `retirementInputError` first. */
export function projectRetirement(input: RetirementInputs): RetirementProjection {
  const { points, depletionAge } = simulate(input, input.retirementAge);
  const balanceAtRetirement = points[input.retirementAge - input.currentAge]!.balance;
  const requiredAtRetirement = requiredBalance(input);
  let earliestRetirementAge: number | null = null;
  for (let age = input.currentAge; age <= input.endAge; age += 1) {
    if (simulate(input, age).depletionAge === null) {
      earliestRetirementAge = age;
      break;
    }
  }
  return {
    points,
    balanceAtRetirement,
    requiredAtRetirement,
    depletionAge,
    earliestRetirementAge,
    extraAnnualSavings: extraSavings(input, requiredAtRetirement - balanceAtRetirement),
  };
}

/** Whole years between a birthday and today, both `YYYY-MM-DD`. */
export function ageOn(birthday: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4));
  return today.slice(5) < birthday.slice(5) ? years - 1 : years;
}

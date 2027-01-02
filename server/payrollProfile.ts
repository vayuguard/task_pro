export type PayrollProfile = {
  employeeCode: string;
  designation: string;
  department: string;
  dateOfJoining: string;
  dateOfBirth: string;
  pan: string;
  aadhaar: string;
  uan: string;
  esiNumber: string;
  bankAccount: string;
  ifsc: string;
  basic: number;
  hra: number;
  conveyance: number;
  specialAllowance: number;
  pfApplicable: boolean;
  esiApplicable: boolean;
  tds: number;
  advance: number;
  bonus: number;
  otherDeductions: number;
};

export const EMPTY_PAYROLL: PayrollProfile = {
  employeeCode: '',
  designation: '',
  department: '',
  dateOfJoining: '',
  dateOfBirth: '',
  pan: '',
  aadhaar: '',
  uan: '',
  esiNumber: '',
  bankAccount: '',
  ifsc: '',
  basic: 0,
  hra: 0,
  conveyance: 0,
  specialAllowance: 0,
  pfApplicable: true,
  esiApplicable: true,
  tds: 0,
  advance: 0,
  bonus: 0,
  otherDeductions: 0
};

function text(value: unknown, max = 80) {
  return String(value || '').trim().slice(0, max);
}

function money(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

export function readPayroll(doc: Record<string, unknown> | null | undefined): PayrollProfile {
  const src = (doc?.payroll && typeof doc.payroll === 'object' ? doc.payroll : doc) as Record<string, unknown> | undefined;
  return {
    employeeCode: text(src?.employeeCode, 40),
    designation: text(src?.designation, 80),
    department: text(src?.department, 80),
    dateOfJoining: text(src?.dateOfJoining, 10),
    dateOfBirth: text(src?.dateOfBirth, 10),
    pan: text(src?.pan, 16).toUpperCase(),
    aadhaar: text(src?.aadhaar, 20),
    uan: text(src?.uan, 20),
    esiNumber: text(src?.esiNumber, 24),
    bankAccount: text(src?.bankAccount, 32),
    ifsc: text(src?.ifsc, 16).toUpperCase(),
    basic: money(src?.basic),
    hra: money(src?.hra),
    conveyance: money(src?.conveyance),
    specialAllowance: money(src?.specialAllowance),
    pfApplicable: src?.pfApplicable !== false,
    esiApplicable: src?.esiApplicable !== false,
    tds: money(src?.tds),
    advance: money(src?.advance),
    bonus: money(src?.bonus),
    otherDeductions: money(src?.otherDeductions)
  };
}

export function payrollBreakupSet(payroll: PayrollProfile) {
  return payroll.basic + payroll.hra + payroll.conveyance + payroll.specialAllowance > 0;
}

export function grossSalary(payroll: PayrollProfile, monthlySalary: number) {
  if (payrollBreakupSet(payroll)) {
    return Math.round((payroll.basic + payroll.hra + payroll.conveyance + payroll.specialAllowance) * 100) / 100;
  }
  return Math.max(0, Number(monthlySalary) || 0);
}

export function basicSalary(payroll: PayrollProfile, monthlySalary: number) {
  if (payroll.basic > 0) return payroll.basic;
  return Math.max(0, Number(monthlySalary) || 0);
}

export function pfAmount(basic: number, applicable: boolean) {
  if (!applicable || basic <= 0) return 0;
  return Math.round(basic * 0.12);
}

export function esiAmount(basic: number, applicable: boolean) {
  if (!applicable || basic <= 0) return 0;
  return Math.round(basic * 0.0075);
}

export function sanitizePayroll(input: Partial<PayrollProfile>): PayrollProfile {
  return readPayroll({ payroll: input });
}

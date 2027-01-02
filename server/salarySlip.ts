import type { MonthResult } from './attendanceCalc.ts';
import { basicSalary, esiAmount, pfAmount, readPayroll } from './payrollProfile.ts';

export const COMPANY = {
  name: 'VAYUGUARD CLIMATE TECH PRIVATE LIMITED',
  address: 'S-98 2nd Floor, Okhla Phase-2 Industrial Area-110020, New Delhi',
  cin: 'U29308DL2022PTC402752'
};

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type SalarySlipData = {
  month: string;
  monthLabel: string;
  employeeName: string;
  employeeId: string;
  department: string;
  designation: string;
  dateOfJoining: string;
  uan: string;
  esiNumber: string;
  bankAccount: string;
  pan: string;
  aadhaar: string;
  basic: number;
  hra: number;
  conveyance: number;
  specialAllowance: number;
  overtime: number;
  bonus: number;
  totalEarnings: number;
  pf: number;
  esi: number;
  tds: number;
  advance: number;
  lwp: number;
  otherDeductions: number;
  totalDeductions: number;
  netPayable: number;
  totalDays: number;
  presentDays: number;
  slCl: number;
  workingDaysAfterLeave: number;
};

function money(n: number) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function dash(value: string) {
  return value.trim() ? value.trim() : 'N/A';
}

function formatJoinDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return dash(value);
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(dt);
}

export function slipMonthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_SHORT[m - 1]}-${String(y).slice(-2)}`;
}

export function buildSalarySlipData(
  month: string,
  result: MonthResult,
  user: Record<string, unknown>
): SalarySlipData {
  const payroll = readPayroll(user);
  const monthlySalary = Number(user.monthlySalary) || result.monthlySalary || 0;
  const basic = basicSalary(payroll, monthlySalary);
  const hra = payroll.hra;
  const conveyance = payroll.conveyance;
  const specialAllowance = payroll.specialAllowance;
  const overtime = money((result.overtimePay || 0) + (result.extraDayPay || 0));
  const bonus = money(payroll.bonus + (result.allowances || 0));
  const totalEarnings = money(basic + hra + conveyance + specialAllowance + overtime + bonus);
  const pf = pfAmount(basic, payroll.pfApplicable);
  const esi = esiAmount(basic, payroll.esiApplicable);
  const tds = payroll.tds;
  const advance = payroll.advance;
  const lwp = money(result.deduction || 0);
  const otherDeductions = money(payroll.otherDeductions + (result.extraDeductions || 0));
  const totalDeductions = money(pf + esi + tds + advance + lwp + otherDeductions);
  const presentDays =
    result.counts.present + result.counts.wfh + result.counts.site + result.counts.external;
  const slCl = result.counts.cl + result.counts.sl;
  return {
    month,
    monthLabel: slipMonthLabel(month),
    employeeName: result.name,
    employeeId: dash(payroll.employeeCode || String(user.id || '')),
    department: dash(payroll.department),
    designation: dash(payroll.designation),
    dateOfJoining: formatJoinDate(payroll.dateOfJoining),
    uan: dash(payroll.uan),
    esiNumber: dash(payroll.esiNumber),
    bankAccount: dash(payroll.bankAccount),
    pan: dash(payroll.pan),
    aadhaar: dash(payroll.aadhaar),
    basic,
    hra,
    conveyance,
    specialAllowance,
    overtime,
    bonus,
    totalEarnings,
    pf,
    esi,
    tds,
    advance,
    lwp,
    otherDeductions,
    totalDeductions,
    netPayable: money(totalEarnings - totalDeductions),
    totalDays: result.workingDays,
    presentDays,
    slCl,
    workingDaysAfterLeave: money(presentDays + slCl + result.counts.adminLeave)
  };
}

function pdfEscape(text: string) {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function inr(n: number) {
  return `Rs. ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

class PdfDoc {
  private ops: string[] = [];

  text(x: number, y: number, value: string, size = 10, bold = false) {
    const font = bold ? '/F2' : '/F1';
    this.ops.push(`BT ${font} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${pdfEscape(value)}) Tj ET`);
  }

  line(x1: number, y1: number, x2: number, y2: number) {
    this.ops.push(`${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`);
  }

  rect(x: number, y: number, w: number, h: number) {
    this.ops.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re S`);
  }

  stream() {
    return this.ops.join('\n');
  }
}

function wrap(text: string, max: number) {
  if (text.length <= max) return [text];
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (next.length > max) {
      if (cur) lines.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function buildSalarySlipPdf(data: SalarySlipData): Buffer {
  const page = new PdfDoc();
  page.rect(36, 36, 523, 770);
  page.text(170, 780, 'SALARY SLIP', 16, true);
  page.text(48, 752, COMPANY.name, 12, true);
  wrap(COMPANY.address, 78).forEach((line, i) => page.text(48, 736 - i * 12, line, 9));
  page.text(48, 708, `CIN NO  ${COMPANY.cin}`, 9);
  page.text(400, 752, 'Salary Month', 9, true);
  page.text(400, 738, data.monthLabel, 12, true);
  page.line(48, 696, 547, 696);

  const left = [
    ['Employee Name', data.employeeName],
    ['Department', data.department],
    ['Date of Joining', data.dateOfJoining],
    ['ESI Number', data.esiNumber],
    ['PAN NO', data.pan]
  ];
  const right = [
    ['Employee ID', data.employeeId],
    ['Designation', data.designation],
    ['UAN Number', data.uan],
    ['Bank Account No.', data.bankAccount],
    ['AADHAAR NO', data.aadhaar]
  ];
  left.forEach((row, i) => {
    const y = 676 - i * 16;
    page.text(48, y, row[0], 8, true);
    page.text(140, y, row[1], 9);
    page.text(310, y, right[i][0], 8, true);
    page.text(400, y, right[i][1], 9);
  });

  page.line(48, 590, 547, 590);
  page.text(48, 572, 'Earnings', 10, true);
  page.text(200, 572, 'Amount (Rs.)', 10, true);
  page.text(310, 572, 'Deductions', 10, true);
  page.text(470, 572, 'Amount (Rs.)', 10, true);
  page.line(48, 566, 547, 566);

  const earnings: Array<[string, number]> = [
    ['Basic Salary', data.basic],
    ['HRA', data.hra],
    ['Conveyance Allowance', data.conveyance],
    ['Special Allowance', data.specialAllowance],
    ['Overtime', data.overtime],
    ['Bonus', data.bonus]
  ];
  const deductions: Array<[string, number]> = [
    ['Provident Fund (PF)', data.pf],
    ['Employee State Insurance (ESI)', data.esi],
    ['TDS', data.tds],
    ['Advance / Loan', data.advance],
    ['LWP', data.lwp],
    ['Other Deductions', data.otherDeductions]
  ];
  earnings.forEach((row, i) => {
    const y = 548 - i * 18;
    page.text(48, y, row[0], 9);
    page.text(200, y, inr(row[1]), 9);
    page.text(310, y, deductions[i][0], 9);
    page.text(470, y, inr(deductions[i][1]), 9);
  });

  page.line(48, 430, 547, 430);
  page.text(48, 412, 'Total Earnings', 10, true);
  page.text(200, 412, inr(data.totalEarnings), 10, true);
  page.text(310, 412, 'Total Deductions', 10, true);
  page.text(470, 412, inr(data.totalDeductions), 10, true);

  page.rect(48, 360, 499, 36);
  page.text(60, 374, 'Net Payable amount', 11, true);
  page.text(360, 374, inr(data.netPayable), 12, true);

  page.text(48, 330, 'Total Days', 8, true);
  page.text(160, 330, 'Present Days', 8, true);
  page.text(270, 330, 'SL/CL', 8, true);
  page.text(360, 330, 'Working Days After Leave adjustment', 8, true);
  page.text(70, 312, String(data.totalDays), 11, true);
  page.text(185, 312, String(data.presentDays), 11, true);
  page.text(280, 312, String(data.slCl), 11, true);
  page.text(430, 312, String(data.workingDaysAfterLeave), 11, true);

  page.text(48, 270, 'PF is 12% of Basic when PF is applicable. ESI is 0.75% of Basic when ESI is applicable.', 8);
  page.text(48, 256, 'LWP is the attendance deduction for absent days, unpaid leave, incomplete days, and late half-day cuts.', 8);
  page.text(48, 242, 'Overtime includes approved overtime pay and extra-day pay for this month.', 8);

  const content = page.stream();
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(content, 'utf8')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

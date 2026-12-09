export interface TaskMonthSelection {
  year: string;
  month: string;
  suffix: string;
  legacyLabel: string;
}

export function currentTaskMonth(): TaskMonthSelection {
  const now = new Date();
  return { year: String(now.getFullYear()), month: String(now.getMonth() + 1), suffix: '', legacyLabel: '' };
}

export function parseTaskMonth(label: string): TaskMonthSelection {
  const match = label.match(/^(\d{4})(?:年|[-/])(\d{1,2})(?:月)?(.*)$/u);
  if (match && Number(match[2]) >= 1 && Number(match[2]) <= 12) {
    return { year: match[1], month: String(Number(match[2])), suffix: match[3], legacyLabel: '' };
  }
  return { year: '', month: '', suffix: '', legacyLabel: label };
}

export function formatTaskMonth(value: TaskMonthSelection): string {
  if (!value.year && !value.month) return value.legacyLabel;
  if (!/^\d{4}$/.test(value.year) || !/^\d{1,2}$/.test(value.month) || Number(value.month) < 1 || Number(value.month) > 12) return '';
  return `${value.year}年${Number(value.month)}月${value.suffix}`;
}

export function taskMonthYears(selectedYear: string): string[] {
  const year = new Date().getFullYear();
  const years = Array.from({ length: 11 }, (_, index) => String(year - 5 + index));
  if (/^\d{4}$/.test(selectedYear) && !years.includes(selectedYear)) years.push(selectedYear);
  return years.sort();
}

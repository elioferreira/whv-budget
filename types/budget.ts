export type FixedData = {
  hourly_rate: number;
  hours_per_week: number;
  holiday_pay_rate: number;
  tax_rate: number;
  exchange_rate: number;
  payday_weekday: number;
};

export type MonthEntry = {
  month: string;
  weeks: number;
  acc_gross?: number;
  acc_holiday_pay?: number;
  acc_tax?: number;
  acc_net?: number;
  fuel: number;
  camping: number;
  food: number;
  internet: number;
  leisure: number;
  contingencies: number;
};

export type MonthRow = {
  month: string;
  label: string;
  weeks: number;
  gross: number;
  holidayPay: number;
  tax: number;
  net: number;
  fuel: number;
  camping: number;
  food: number;
  internet: number;
  leisure: number;
  contingencies: number;
  totalExpenses: number;
  savings: number;
  accumulated: number;
};
export type Metric = {
  label: string;
  value: string;
  note?: string;
  tone?: "blue" | "sky" | "green" | "amber" | "red";
};

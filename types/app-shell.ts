export type SearchItem = {
  label: string;
  detail: string;
  href: string;
  kind: "page" | "account" | "category" | "transaction";
};

export type ShellNotification = {
  id: string;
  description: string;
  date: string;
  amountCents: number;
  type: "income" | "expense";
};

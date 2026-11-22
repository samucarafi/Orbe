import type { TransactionStatus, TransactionType } from "@/models/Transaction";


export type FinancialMovement = { type: TransactionType; amountCents: number; status?: TransactionStatus; date?: Date | string };

export function isMovementSettled(status?: TransactionStatus): boolean {
  return status === "settled" || status === "realized" || status === undefined;
}

export function movementNetCents(movement: Pick<FinancialMovement, "type" | "amountCents">): number {
  return movement.type === "income" ? movement.amountCents : -movement.amountCents;
}
export function calculateAccountBalance(initialBalanceCents: number, movements: FinancialMovement[], adjustmentsCents = 0): number {
  return initialBalanceCents + movements.filter((movement) => isMovementSettled(movement.status)).reduce((sum, movement) => sum + movementNetCents(movement), 0) + adjustmentsCents;
}

"use server";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongodb";
import Account from "@/models/Account";
import Category from "@/models/Category";
import Transaction from "@/models/Transaction";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import { calculateAccountBalance } from "@/lib/finance";
import InvestmentAsset, { INVESTMENT_ASSET_TYPES } from "@/models/InvestmentAsset";
import InvestmentContribution from "@/models/InvestmentContribution";
import InvestmentOperation from "@/models/InvestmentOperation";
import InvestmentWallet from "@/models/InvestmentWallet";
import InvestmentRecurringRule from "@/models/InvestmentRecurringRule";
import { revalidatePath } from "next/cache";
function cents(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim().replace(/\s/g, "");
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : Number.NaN;
}
function todayKey() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; }
function dateValue(value: FormDataEntryValue | null) {
  const text = String(value ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [year, month, day] = text.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text ? date : null;
}
async function owner() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Sessão expirada. Entre novamente.");
  return session.user.id;
}
async function walletFor(userId: string) {
  await InvestmentWallet.updateOne({ userId }, { $setOnInsert: { userId: new Types.ObjectId(userId), availableCents: 0 } }, { upsert: true });
  const wallet = await InvestmentWallet.findOne({ userId }).lean();
  if (!wallet) throw new Error("Não foi possível carregar a carteira de investimentos.");
  return wallet;
}
function refresh() { ["/", "/accounts", "/planning", "/investments", "/reports"].forEach((path) => revalidatePath(path)); }
export async function createContributionAction(formData: FormData) {
  const userId = await owner();
  const accountId = String(formData.get("accountId") ?? "");
  const amountCents = cents(formData.get("amount"));
  const date = dateValue(formData.get("date"));
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  if (!Types.ObjectId.isValid(accountId) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !date) throw new Error("Confira a conta, o valor e a data do aporte.");
  await connectMongo();
  const account = await Account.findOne({ _id: accountId, userId, isArchived: { $ne: true } }).select("_id").lean();
  if (!account) throw new Error("Selecione uma conta ativa.");
  await InvestmentContribution.create({ userId, accountId, amountCents, date, notes, status: "pending" });
  refresh();
}
export async function createRecurringContributionAction(formData: FormData) {
  const userId = await owner();
  const accountId = String(formData.get("accountId") ?? "");
  const amountCents = cents(formData.get("amount"));
  const startDate = String(formData.get("date") ?? "");
  const interval = String(formData.get("interval") ?? "monthly");
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  if (!Types.ObjectId.isValid(accountId) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !dateValue(startDate) || !["weekly", "fortnightly", "monthly", "yearly"].includes(interval)) throw new Error("Confira a conta, valor, data e frequência do aporte.");
  await connectMongo();
  const account = await Account.findOne({ _id: accountId, userId, isArchived: { $ne: true } }).select("_id").lean();
  if (!account) throw new Error("Selecione uma conta ativa.");
  await InvestmentRecurringRule.create({ userId, accountId, amountCents, startDate, interval, notes, active: true });
  refresh();
}
export async function stopRecurringContributionAction(formData: FormData) {
  const userId = await owner();
  const ruleId = String(formData.get("ruleId") ?? "");
  if (!Types.ObjectId.isValid(ruleId)) throw new Error("Regra de recorrência inválida.");
  await connectMongo();
  const result = await InvestmentRecurringRule.updateOne({ _id: ruleId, userId, active: true }, { $set: { active: false } });
  if (!result.modifiedCount) throw new Error("Recorrência ativa não encontrada.");
  refresh();
}
export async function settleContributionAction(formData: FormData) {
  const userId = await owner();
  const contributionId = String(formData.get("contributionId") ?? "");
  if (!Types.ObjectId.isValid(contributionId)) throw new Error("Aporte inválido.");
  await connectMongo();
  const contribution = await InvestmentContribution.findOne({ _id: contributionId, userId, status: "pending" }).lean();
  if (!contribution) throw new Error("Aporte pendente não encontrado.");
  if (new Date(contribution.date).toISOString().slice(0, 10) > todayKey()) throw new Error("Não é possível efetivar um aporte futuro.");
  const account = await Account.findOne({ _id: contribution.accountId, userId, isArchived: { $ne: true } }).select("_id initialBalanceCents").lean();
  if (!account) throw new Error("Restaure a conta de origem antes de efetivar o aporte.");
  const now = new Date();
  const [transactions, adjustments, settledContributions, withdrawals] = await Promise.all([
    Transaction.find({ userId, accountId: contribution.accountId, date: { $lte: now } }).lean(),
    BalanceAdjustment.find({ userId, accountId: contribution.accountId, effectiveAt: { $lte: now } }).lean(),
    InvestmentContribution.find({ userId, accountId: contribution.accountId, status: "settled", transactionId: { $exists: false }, date: { $lte: now } }).lean(),
    InvestmentOperation.find({ userId, accountId: contribution.accountId, kind: "withdrawal", date: { $lte: now } }).lean(),
  ]);
  const bankBalance = calculateAccountBalance(account.initialBalanceCents, transactions, adjustments.reduce((sum, item) => sum + item.deltaCents, 0)) - settledContributions.reduce((sum, item) => sum + item.amountCents, 0) + withdrawals.reduce((sum, item) => sum + item.amountCents, 0);
  if (bankBalance < contribution.amountCents) throw new Error("Saldo insuficiente na conta de origem para efetivar este aporte.");
  await walletFor(userId);
  const expenseCategory = await Category.findOneAndUpdate(
    { userId, type: "expense", name: "Investimentos" },
    { $setOnInsert: { userId, type: "expense", name: "Investimentos", color: "#0ea5e9", icon: "trending-up", isDefault: true } },
    { upsert: true, new: true },
  );
  const changed = await InvestmentContribution.updateOne(
    { _id: contributionId, userId, status: "pending" },
    { $set: { status: "settled" } },
  );
  if (!changed.modifiedCount) throw new Error("Este aporte já foi efetivado.");
  try {
    const movement = await Transaction.create({
      userId, accountId: contribution.accountId, categoryId: expenseCategory._id,
      type: "expense", description: "Aporte para investimentos", amountCents: contribution.amountCents,
      date: contribution.date, status: "settled", mode: "single",
      notes: [contribution.notes, `ORBE_INVESTMENT_CONTRIBUTION:${contributionId}`].filter(Boolean).join(" · "),
    });
    await InvestmentContribution.updateOne({ _id: contributionId, userId }, { $set: { transactionId: movement._id } });
    await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: contribution.amountCents } });
  } catch (error) {
    await InvestmentContribution.updateOne({ _id: contributionId, userId, status: "settled" }, { $set: { status: "pending" } });
    throw error;
  }
  refresh();
}
export async function createAssetAction(formData: FormData) {
  const userId = await owner();
  const name = String(formData.get("name") ?? "").trim();
  const type = String(formData.get("type") ?? "fixed_income");
  const institution = String(formData.get("institution") ?? "").trim().slice(0, 80);
  const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase().slice(0, 16);
  if (!name || name.length > 80 || !INVESTMENT_ASSET_TYPES.includes(type as typeof INVESTMENT_ASSET_TYPES[number])) throw new Error("Confira o nome e o tipo do ativo.");
  await connectMongo();
  await InvestmentAsset.create({ userId, name, type, institution, ticker, active: true });
  refresh();
}
export async function allocateInvestmentAction(formData: FormData) {
  const userId = await owner();
  const assetId = String(formData.get("assetId") ?? "");
  const amountCents = cents(formData.get("amount"));
  const date = dateValue(formData.get("date"));
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  if (!Types.ObjectId.isValid(assetId) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !date || date.toISOString().slice(0, 10) > todayKey()) throw new Error("Confira o ativo, valor e uma data não futura para a aplicação.");
  await connectMongo();
  const asset = await InvestmentAsset.findOne({ _id: assetId, userId, active: true }).select("_id marketValueCents").lean();
  if (!asset) throw new Error("Ativo não encontrado.");
  await walletFor(userId);
  const updated = await InvestmentWallet.updateOne({ userId, availableCents: { $gte: amountCents } }, { $inc: { availableCents: -amountCents } });
  if (!updated.modifiedCount) throw new Error("Saldo disponível para investir insuficiente.");
  const assetUpdated = await InvestmentAsset.updateOne({ _id: assetId, userId, active: true }, { $inc: { investedCents: amountCents, marketValueCents: amountCents } });
  if (!assetUpdated.modifiedCount) { await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: amountCents } }); throw new Error("Não foi possível atualizar a posição do ativo."); }
  try { await InvestmentOperation.create({ userId, kind: "allocation", assetId, amountCents, date, notes }); }
  catch (error) { await InvestmentAsset.updateOne({ _id: assetId, userId }, { $inc: { investedCents: -amountCents, marketValueCents: -amountCents }, ...(asset.marketValueCents === undefined ? { $unset: { marketValueCents: 1 } } : {}) }); await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: amountCents } }); throw error; }
  refresh();
}
export async function redeemInvestmentAction(formData: FormData) {
  const userId = await owner();
  const assetId = String(formData.get("assetId") ?? "");
  const amountCents = cents(formData.get("amount"));
  const date = dateValue(formData.get("date"));
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  if (!Types.ObjectId.isValid(assetId) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !date || date.toISOString().slice(0, 10) > todayKey()) throw new Error("Confira o ativo, valor e uma data não futura para o resgate.");
  await connectMongo();
  const asset = await InvestmentAsset.findOne({ _id: assetId, userId }).select("_id investedCents marketValueCents").lean();
  if (!asset) throw new Error("Ativo não encontrado.");
  const currentValue = asset.marketValueCents ?? asset.investedCents;
  if (amountCents > currentValue || currentValue <= 0) throw new Error("O resgate não pode ser maior que o valor atual deste ativo.");
  const remainingValue = currentValue - amountCents;
  const remainingCost = Math.round(asset.investedCents * remainingValue / currentValue);
  await walletFor(userId);
  const assetUpdated = await InvestmentAsset.updateOne(
    { _id: assetId, userId, investedCents: asset.investedCents, ...(asset.marketValueCents === undefined ? { marketValueCents: { $exists: false } } : { marketValueCents: asset.marketValueCents }) },
    { $set: { investedCents: remainingCost, marketValueCents: remainingValue } },
  );
  if (!assetUpdated.modifiedCount) throw new Error("A posição foi atualizada em outra operação. Recarregue a página e tente novamente.");
  await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: amountCents } });
  try { await InvestmentOperation.create({ userId, kind: "redemption", assetId, amountCents, date, notes }); }
  catch (error) { await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: -amountCents } }); await InvestmentAsset.updateOne({ _id: assetId, userId, investedCents: remainingCost, marketValueCents: remainingValue }, { $set: { investedCents: asset.investedCents, ...(asset.marketValueCents === undefined ? {} : { marketValueCents: asset.marketValueCents }) }, ...(asset.marketValueCents === undefined ? { $unset: { marketValueCents: 1 } } : {}) }); throw error; }
  refresh();
}
export async function withdrawInvestmentCashAction(formData: FormData) {
  const userId = await owner();
  const accountId = String(formData.get("accountId") ?? "");
  const amountCents = cents(formData.get("amount"));
  const date = dateValue(formData.get("date"));
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  if (!Types.ObjectId.isValid(accountId) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !date || date.toISOString().slice(0, 10) > todayKey()) throw new Error("Confira a conta, valor e uma data não futura para a transferência.");
  await connectMongo();
  const account = await Account.findOne({ _id: accountId, userId, isArchived: { $ne: true } }).select("_id").lean();
  if (!account) throw new Error("Selecione uma conta ativa.");
  await walletFor(userId);
  const updated = await InvestmentWallet.updateOne({ userId, availableCents: { $gte: amountCents } }, { $inc: { availableCents: -amountCents } });
  if (!updated.modifiedCount) throw new Error("Saldo disponível para investir insuficiente.");
  try { await InvestmentOperation.create({ userId, kind: "withdrawal", accountId, amountCents, date, notes }); }
  catch (error) { await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: amountCents } }); throw error; }
  refresh();
}
export async function recordInvestmentReturnAction(formData: FormData) {
  const userId = await owner();
  const assetId = String(formData.get("assetId") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const amountCents = cents(formData.get("amount"));
  const date = dateValue(formData.get("date"));
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  if (!Types.ObjectId.isValid(assetId) || !["dividend", "capital_gain"].includes(kind) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !date || date.toISOString().slice(0, 10) > todayKey()) throw new Error("Confira o ativo, tipo, valor e data do rendimento.");
  await connectMongo();
  const asset = await InvestmentAsset.findOne({ _id: assetId, userId, active: true }).select("_id marketValueCents investedCents").lean();
  if (!asset) throw new Error("Ativo não encontrado.");
  if (kind === "dividend") await walletFor(userId).then(() => InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: amountCents } }));
  else await InvestmentAsset.updateOne({ _id: assetId, userId }, { $inc: { marketValueCents: amountCents } });
  try { await InvestmentOperation.create({ userId, kind, assetId, amountCents, date, notes }); }
  catch (error) {
    if (kind === "dividend") await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: -amountCents } });
    else await InvestmentAsset.updateOne({ _id: assetId, userId }, { $inc: { marketValueCents: -amountCents } });
    throw error;
  }
  refresh();
}

export async function updateAssetValueAction(formData: FormData) {
  const userId = await owner();
  const assetId = String(formData.get("assetId") ?? "");
  const marketValueCents = cents(formData.get("marketValue"));
  if (!Types.ObjectId.isValid(assetId) || !Number.isSafeInteger(marketValueCents) || marketValueCents < 0) throw new Error("Informe um valor de mercado válido.");
  await connectMongo();
  const result = await InvestmentAsset.updateOne({ _id: assetId, userId }, { $set: { marketValueCents } });
  if (!result.matchedCount) throw new Error("Ativo não encontrado.");
  refresh();
}
export async function archiveAssetAction(formData: FormData) {
  const userId = await owner();
  const assetId = String(formData.get("assetId") ?? "");
  if (!Types.ObjectId.isValid(assetId)) throw new Error("Ativo inválido.");
  await connectMongo();
  const asset = await InvestmentAsset.findOne({ _id: assetId, userId }).select("investedCents marketValueCents").lean();
  if (!asset) throw new Error("Ativo não encontrado.");
  if (asset.investedCents > 0 || (asset.marketValueCents ?? 0) > 0) throw new Error("Resgate ou transfira a posição antes de arquivar este ativo.");
  const result = await InvestmentAsset.updateOne({ _id: assetId, userId }, { $set: { active: false } });
  if (!result.matchedCount) throw new Error("Ativo não encontrado.");
  refresh();
}

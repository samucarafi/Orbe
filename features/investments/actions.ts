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

function decimalValue(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim().replace(/\s/g, "");
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}
export async function createAssetAndBuyAction(formData: FormData) {
  const userId = await owner();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const type = String(formData.get("type") ?? "other");
  const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase().slice(0, 16);
  const institution = String(formData.get("institution") ?? "").trim().slice(0, 80);
  const amountCents = cents(formData.get("amount"));
  const unitPriceCents = cents(formData.get("unitPrice"));
  const feesCents = cents(formData.get("fees") ?? "0");
  const quantity = decimalValue(formData.get("quantity") ?? "1");
  const marketValueCents = Number.isFinite(quantity) && quantity > 0 && Number.isSafeInteger(unitPriceCents) ? Math.round(quantity * unitPriceCents) : amountCents;
  const date = dateValue(formData.get("date"));
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  const allowedTypes = ["fixed_income", "stock", "fund", "reit", "crypto", "other"];
  if (!name || !allowedTypes.includes(type) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !Number.isSafeInteger(unitPriceCents) || unitPriceCents <= 0 || !Number.isSafeInteger(feesCents) || feesCents < 0 || !Number.isFinite(quantity) || quantity <= 0 || !date || date.toISOString().slice(0, 10) > todayKey()) {
    throw new Error("Confira o ativo, quantidade, preço, taxas e data da compra.");
  }
  await connectMongo();
  await walletFor(userId);
  const walletUpdate = await InvestmentWallet.updateOne({ userId, availableCents: { $gte: amountCents } }, { $inc: { availableCents: -amountCents } });
  if (!walletUpdate.modifiedCount) throw new Error("Saldo disponível para investir insuficiente. Efetive um aporte ou transfira dinheiro para a carteira.");

  let assetId: Types.ObjectId | null = null;
  let createdAsset = false;
  let previousAsset: { quantity?: number; averagePriceCents?: number; referencePriceCents?: number } | null = null;
  try {
    const existing = ticker ? await InvestmentAsset.findOne({ userId, ticker, active: true }).select("_id quantity investedCents averagePriceCents referencePriceCents").lean() : null;
    if (existing) previousAsset = { quantity: existing.quantity, averagePriceCents: existing.averagePriceCents, referencePriceCents: existing.referencePriceCents };
    if (existing) {
      assetId = existing._id as Types.ObjectId;
      const oldQuantity = Number(existing.quantity ?? 0);
      const newQuantity = oldQuantity + quantity;
      const newCost = Number(existing.investedCents ?? 0) + amountCents;
      const updated = await InvestmentAsset.updateOne({ _id: assetId, userId, active: true }, { $inc: { investedCents: amountCents, marketValueCents }, $set: { quantity: newQuantity, averagePriceCents: quantity > 0 ? Math.round(newCost / newQuantity) : undefined, referencePriceCents: unitPriceCents } });
      if (!updated.modifiedCount) throw new Error("Não foi possível atualizar o ativo existente.");
    } else {
      const created = await InvestmentAsset.create({ userId, name, type, ticker: ticker || undefined, institution, active: true, investedCents: amountCents, marketValueCents, quantity, averagePriceCents: Math.round(amountCents / quantity), referencePriceCents: unitPriceCents });
      assetId = created._id as Types.ObjectId;
      createdAsset = true;
    }
    await InvestmentOperation.create({
      userId, kind: "allocation", assetId, amountCents, date, notes,
      quantity, unitPriceCents, feesCents,
      indexer: String(formData.get("indexer") ?? "").slice(0, 20) || undefined,
      ratePercent: decimalValue(formData.get("ratePercent") ?? "") || undefined,
    });
  } catch (error) {
    if (assetId) {
      if (createdAsset) await InvestmentAsset.deleteOne({ _id: assetId, userId });
      else await InvestmentAsset.updateOne({ _id: assetId, userId }, { $inc: { investedCents: -amountCents, marketValueCents: -marketValueCents }, $set: { quantity: Number(previousAsset?.quantity ?? 0), ...(previousAsset?.averagePriceCents !== undefined ? { averagePriceCents: previousAsset.averagePriceCents } : {}), ...(previousAsset?.referencePriceCents !== undefined ? { referencePriceCents: previousAsset.referencePriceCents } : {}) } });
    }
    await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: amountCents } });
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
  const quantity = decimalValue(formData.get("quantity") ?? "");
  const unitPriceCents = cents(formData.get("unitPrice"));
  const feesCents = cents(formData.get("fees") ?? "0");
  const totalField = cents(formData.get("amount"));
  const amountCents = Number.isFinite(quantity) && quantity > 0 && Number.isSafeInteger(unitPriceCents) && unitPriceCents > 0
    ? Math.round(quantity * unitPriceCents) + (Number.isSafeInteger(feesCents) && feesCents > 0 ? feesCents : 0)
    : totalField;
  const date = dateValue(formData.get("date"));
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  if (!Types.ObjectId.isValid(assetId) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !date || date.toISOString().slice(0, 10) > todayKey()) throw new Error("Confira quantidade, preço ou valor aplicado e a data.");
  await connectMongo();
  const asset = await InvestmentAsset.findOne({ _id: assetId, userId, active: true }).select("_id quantity investedCents marketValueCents averagePriceCents referencePriceCents").lean();
  if (!asset) throw new Error("Ativo não encontrado.");
  await walletFor(userId);
  const updated = await InvestmentWallet.updateOne({ userId, availableCents: { $gte: amountCents } }, { $inc: { availableCents: -amountCents } });
  if (!updated.modifiedCount) throw new Error("Saldo disponível para investir insuficiente.");
  const hasUnits = Number.isFinite(quantity) && quantity > 0 && Number.isSafeInteger(unitPriceCents) && unitPriceCents > 0;
  const marketIncrementCents = hasUnits ? Math.round(quantity * unitPriceCents) : amountCents;
  const oldQuantity = Number(asset.quantity ?? 0);
  const newQuantity = hasUnits ? oldQuantity + quantity : oldQuantity;
  const newCost = Number(asset.investedCents ?? 0) + amountCents;
  const set: Record<string, number> = {};
  if (hasUnits) { set.quantity = newQuantity; set.averagePriceCents = Math.round(newCost / newQuantity); set.referencePriceCents = unitPriceCents; }
  const assetUpdated = await InvestmentAsset.updateOne({ _id: assetId, userId, active: true }, { $inc: { investedCents: amountCents, marketValueCents: marketIncrementCents }, ...(Object.keys(set).length ? { $set: set } : {}) });
  if (!assetUpdated.modifiedCount) { await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: amountCents } }); throw new Error("Não foi possível atualizar a posição do ativo."); }
  try { await InvestmentOperation.create({ userId, kind: "allocation", assetId, amountCents, date, notes, ...(hasUnits ? { quantity, unitPriceCents, feesCents: Math.max(0, feesCents) } : {}) }); }
  catch (error) { await InvestmentAsset.updateOne({ _id: assetId, userId }, { $inc: { investedCents: -amountCents, marketValueCents: -marketIncrementCents }, ...(hasUnits ? { $set: { quantity: oldQuantity, ...(asset.averagePriceCents !== undefined ? { averagePriceCents: asset.averagePriceCents } : {}), ...(asset.referencePriceCents !== undefined ? { referencePriceCents: asset.referencePriceCents } : {}) } } : {}) }); await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: amountCents } }); throw error; }
  refresh();
}
export async function redeemInvestmentAction(formData: FormData) {
  const userId = await owner();
  const assetId = String(formData.get("assetId") ?? "");
  const quantity = decimalValue(formData.get("quantity") ?? "");
  const unitPriceCents = cents(formData.get("unitPrice"));
  const amountField = cents(formData.get("amount"));
  const date = dateValue(formData.get("date"));
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  if (!Types.ObjectId.isValid(assetId) || !date || date.toISOString().slice(0, 10) > todayKey()) throw new Error("Confira o ativo e a data do resgate.");
  await connectMongo();
  const asset = await InvestmentAsset.findOne({ _id: assetId, userId, active: true }).select("_id quantity investedCents marketValueCents").lean();
  if (!asset) throw new Error("Ativo não encontrado.");
  const currentValue = asset.marketValueCents ?? asset.investedCents;
  const currentQuantity = Number(asset.quantity ?? 0);
  const byUnits = Number.isFinite(quantity) && quantity > 0 && Number.isSafeInteger(unitPriceCents) && unitPriceCents > 0;
  const amountCents = byUnits ? Math.round(quantity * unitPriceCents) : amountField;
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > currentValue || currentValue <= 0) throw new Error("O resgate deve ser positivo e não pode superar o valor da posição.");
  if (byUnits && currentQuantity > 0 && quantity > currentQuantity) throw new Error("A quantidade de resgate supera a quantidade disponível.");
  const remainingValue = currentValue - amountCents;
  const remainingCost = Math.round(asset.investedCents * remainingValue / currentValue);
  const remainingQuantity = byUnits ? Math.max(0, currentQuantity - quantity) : currentQuantity > 0 ? Math.max(0, currentQuantity * (remainingValue / currentValue)) : 0;
  await walletFor(userId);
  const assetUpdated = await InvestmentAsset.updateOne({ _id: assetId, userId, active: true, investedCents: asset.investedCents }, { $set: { investedCents: remainingCost, marketValueCents: remainingValue, ...(currentQuantity > 0 ? { quantity: Number(remainingQuantity.toFixed(8)) } : {}) } });
  if (!assetUpdated.modifiedCount) throw new Error("A posição foi atualizada em outra operação. Recarregue e tente novamente.");
  await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: amountCents } });
  try { await InvestmentOperation.create({ userId, kind: "redemption", assetId, amountCents, date, notes, ...(byUnits ? { quantity, unitPriceCents } : {}) }); }
  catch (error) { await InvestmentWallet.updateOne({ userId }, { $inc: { availableCents: -amountCents } }); await InvestmentAsset.updateOne({ _id: assetId, userId }, { $set: { investedCents: asset.investedCents, marketValueCents: currentValue, ...(currentQuantity > 0 ? { quantity: currentQuantity } : {}) } }); throw error; }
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

// Keeps the market-search component compatible with the server action contract.
export async function linkMarketAssetAction(formData: FormData) {
  const userId = await owner();
  const assetId = String(formData.get("assetId") ?? "");
  const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase().slice(0, 24);
  const name = String(formData.get("marketName") ?? "").trim().slice(0, 80);
  const treasurySymbol = String(formData.get("treasurySymbol") ?? "").trim().slice(0, 80);
  if (!Types.ObjectId.isValid(assetId) || !ticker || !name) throw new Error("Selecione um ativo válido da busca de mercado.");
  await connectMongo();
  const result = await InvestmentAsset.updateOne({ _id: assetId, userId, active: true }, { $set: { ticker, name, ...(treasurySymbol ? { treasurySymbol } : {}) } });
  if (!result.matchedCount) throw new Error("Ativo da carteira não encontrado.");
  refresh();
}

export async function saveInvestmentAllocationTargetsAction(formData: FormData) {
  const userId = await owner();
  let targets: unknown;
  try { targets = JSON.parse(String(formData.get("targets") ?? "[]")); } catch { throw new Error("Configuração de percentuais inválida."); }
  if (!Array.isArray(targets) || targets.length > 250) throw new Error("Configuração de percentuais inválida.");
  const clean = targets.map((item) => {
    if (!item || typeof item !== "object") throw new Error("Meta de alocação inválida.");
    const row = item as Record<string, unknown>;
    const scope = row.scope === "asset" ? "asset" : row.scope === "type" ? "type" : "";
    const key = String(row.key ?? "").trim().slice(0, 80);
    const groupKey = scope === "asset" ? String(row.groupKey ?? "").trim().slice(0, 80) : undefined;
    const targetPercent = Number(row.targetPercent);
    if (!scope || !key || (scope === "asset" && !groupKey) || !Number.isFinite(targetPercent) || targetPercent < 0 || targetPercent > 100) throw new Error("Confira as metas: cada percentual deve ficar entre 0 e 100.");
    return { scope, key, ...(groupKey ? { groupKey } : {}), targetPercent };
  });
  const typeSum = clean.filter((item) => item.scope === "type").reduce((total, item) => total + item.targetPercent, 0);
  if (typeSum > 100.01) throw new Error("A soma das metas por tipo não pode ultrapassar 100%.");
  const groups = new Map<string, number>();
  for (const item of clean.filter((entry) => entry.scope === "asset")) groups.set(item.groupKey ?? "", (groups.get(item.groupKey ?? "") ?? 0) + item.targetPercent);
  if ([...groups.values()].some((sum) => sum > 100.01)) throw new Error("A soma das metas dos ativos dentro de cada tipo não pode ultrapassar 100%.");
  await connectMongo();
  await InvestmentWallet.updateOne({ userId }, { $set: { allocationTargets: clean } });
  refresh();
}

export async function updateContributionAction(formData: FormData) {
  const userId = await owner();
  const contributionId = String(formData.get("contributionId") ?? "");
  const amountCents = cents(formData.get("amount"));
  const date = dateValue(formData.get("date"));
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 250);
  if (!Types.ObjectId.isValid(contributionId) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !date || date.toISOString().slice(0, 10) > todayKey()) throw new Error("Confira valor e data do aporte.");
  await connectMongo();
  const contribution = await InvestmentContribution.findOne({ _id: contributionId, userId }).lean();
  if (!contribution) throw new Error("Aporte não encontrado.");
  if (contribution.status === "settled" && contribution.transactionId) {
    const updated = await Transaction.updateOne({ _id: contribution.transactionId, userId, notes: `ORBE_INVESTMENT_CONTRIBUTION:${contributionId}` }, { $set: { amountCents, date, description: "Aporte para investimentos" } });
    if (!updated.matchedCount) throw new Error("Movimentação bancária vinculada não encontrada; o aporte não foi alterado.");
  }
  await InvestmentContribution.updateOne({ _id: contributionId, userId }, { $set: { amountCents, date, notes } });
  refresh();
}

export async function deleteContributionAction(formData: FormData) {
  const userId = await owner();
  const contributionId = String(formData.get("contributionId") ?? "");
  if (!Types.ObjectId.isValid(contributionId)) throw new Error("Aporte inválido.");
  await connectMongo();
  const contribution = await InvestmentContribution.findOne({ _id: contributionId, userId }).lean();
  if (!contribution) throw new Error("Aporte não encontrado.");
  if (contribution.status === "settled" && contribution.transactionId) {
    await Transaction.deleteOne({ _id: contribution.transactionId, userId, notes: `ORBE_INVESTMENT_CONTRIBUTION:${contributionId}` });
  }
  await InvestmentContribution.deleteOne({ _id: contributionId, userId });
  refresh();
}

export async function updateAssetUnitPriceAction(formData: FormData) {
  const userId = await owner();
  const assetId = String(formData.get("assetId") ?? "");
  const unitPriceCents = cents(formData.get("unitPrice"));
  if (!Types.ObjectId.isValid(assetId) || !Number.isSafeInteger(unitPriceCents) || unitPriceCents <= 0) throw new Error("Informe um preço unitário válido.");
  await connectMongo();
  const asset = await InvestmentAsset.findOne({ _id: assetId, userId, active: true }).select("quantity").lean();
  if (!asset) throw new Error("Ativo não encontrado.");
  const quantity = Number(asset.quantity ?? 0);
  if (quantity <= 0) throw new Error("Cadastre a quantidade antes de atualizar a cotação unitária.");
  const result = await InvestmentAsset.updateOne({ _id: assetId, userId, active: true }, { $set: { referencePriceCents: unitPriceCents, marketValueCents: Math.round(quantity * unitPriceCents), lastQuoteAt: new Date() } });
  if (!result.modifiedCount) throw new Error("Não foi possível atualizar a cotação do ativo.");
  refresh();
}

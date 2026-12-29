import type { BusinessTransaction } from "../types/businessTransaction";
import type { Category } from "../types/category";


export function getBusinessTransaction(category: Category): BusinessTransaction {
  if (["sale", "grant", "divident", "interest income", "other taxable income", "tax-exempt revenue"].includes(category)) return "income"
  else if (["purchase", "depreciation", "entertainment expense", "rental expense", "interest", "tax", "fine", "other non-deductible expense"].includes(category)) return "expense"
  else return "financing transaction"
}
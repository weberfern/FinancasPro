"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  Upload,
  X,
  FileSpreadsheet,
  Check,
  Loader2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import {
  decodeCsvBuffer,
  markDuplicateCsvRows,
  parseCardStatementCsv,
  type ExistingTransactionRef,
  type ParsedCsvRow,
} from "@/lib/csv-import";
import { importCardCsvTransactionsAction } from "@/lib/actions";
import {
  formatCurrency,
  formatDateBR,
  formatMonthYear,
  MONTH_NAMES,
} from "@/lib/format";
import type {
  Category,
  CreditCardSummary,
  Invoice,
  Transaction,
} from "@/types/finance";

interface ImportCardCsvModalProps {
  open: boolean;
  onClose: () => void;
  card: CreditCardSummary;
  month: number;
  year: number;
  categories: Category[];
  invoices: Invoice[];
  transactions: Transaction[];
}

export function ImportCardCsvModal({
  open,
  onClose,
  card,
  month,
  year,
  categories,
  invoices,
  transactions,
}: ImportCardCsvModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [targetMonth, setTargetMonth] = useState(month);
  const [targetYear, setTargetYear] = useState(year);
  const [rawCsvText, setRawCsvText] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedCsvRow[]>([]);
  const [rowCategories, setRowCategories] = useState<Record<string, string>>({});
  const [skippedCount, setSkippedCount] = useState(0);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [projectInstallments, setProjectInstallments] = useState(true);
  const [projectFixed, setProjectFixed] = useState(true);
  const [statementTotal, setStatementTotal] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (open) {
      setTargetMonth(month);
      setTargetYear(year);
    }
  }, [open, month, year]);

  if (!open) return null;

  const expenseCategories = categories.filter((c) => c.type === "expense");
  const selectedRows = rows.filter((r) => r.selected);
  const selectedNetTotal = selectedRows.reduce(
    (s, r) => s + (r.isCredit ? -r.amount : r.amount),
    0
  );
  const matchesStatementTotal =
    statementTotal !== null &&
    Math.abs(selectedNetTotal - statementTotal) < 0.02;

  function buildExistingRefs(refM: number, refY: number): ExistingTransactionRef[] {
    const cardInvoices = invoices.filter((inv) => inv.credit_card_id === card.id);
    const cardInvoiceIds = new Set(cardInvoices.map((inv) => inv.id));
    const targetInvoiceId =
      cardInvoices.find(
        (inv) => inv.reference_month === refM && inv.reference_year === refY
      )?.id ?? null;

    return transactions
      .filter((tx) => tx.invoice_id && cardInvoiceIds.has(tx.invoice_id))
      .map((tx) => ({
        date: tx.date,
        description: tx.description,
        amount: Number(tx.amount),
        type: tx.type,
        inTargetInvoice: tx.invoice_id === targetInvoiceId,
        installmentCurrent: tx.installment_current,
        installmentTotal: tx.installment_total,
      }));
  }

  function resetState() {
    setRawCsvText(null);
    setFileName(null);
    setRows([]);
    setRowCategories({});
    setSkippedCount(0);
    setDuplicateCount(0);
    setStatementTotal(null);
    setError(null);
  }

  function applyParse(text: string, refM: number, refY: number) {
    const parsed = parseCardStatementCsv(text, refM, refY);
    if (parsed.error) {
      setError(parsed.error);
      setRows([]);
      setSkippedCount(parsed.skippedCount);
      setDuplicateCount(0);
      setStatementTotal(null);
    } else {
      const { rows: checkedRows, duplicateCount: dupCount } =
        markDuplicateCsvRows(parsed.rows, buildExistingRefs(refM, refY));
      setError(null);
      setRows(checkedRows);
      setSkippedCount(parsed.skippedCount);
      setDuplicateCount(dupCount);
      setStatementTotal(parsed.statementTotal ?? null);
    }
  }

  function handleTargetMonthChange(nextMonth: number) {
    setTargetMonth(nextMonth);
    if (rawCsvText) applyParse(rawCsvText, nextMonth, targetYear);
  }

  function handleTargetYearChange(nextYear: number) {
    setTargetYear(nextYear);
    if (rawCsvText) applyParse(rawCsvText, targetMonth, nextYear);
  }

  function handleClose() {
    if (isPending) return;
    resetState();
    onClose();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const text = decodeCsvBuffer(buffer);
      setRawCsvText(text);
      applyParse(text, targetMonth, targetYear);
    } catch {
      setError("Não foi possível ler o arquivo selecionado.");
    }
  }

  function toggleRow(id: string) {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r))
    );
  }

  function toggleAll() {
    const allSelected = rows.length > 0 && selectedRows.length === rows.length;
    setRows((prev) => prev.map((r) => ({ ...r, selected: !allSelected })));
  }

  function selectOnlyNew() {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        selected: !r.duplicateOf && r.ignoreReason !== "Saldo/Pagamento anterior",
      }))
    );
  }

  function toggleRowRecurrence(id: string) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id || r.isCredit || r.installmentCurrent) return r;
        return {
          ...r,
          recurrenceType: r.recurrenceType === "fixed" ? "variable" : "fixed",
        };
      })
    );
  }

  function handleImport() {
    if (selectedRows.length === 0) return;
    setError(null);

    startTransition(async () => {
      const res = await importCardCsvTransactionsAction({
        creditCardId: card.id,
        referenceMonth: targetMonth,
        referenceYear: targetYear,
        projectInstallments,
        projectFixedMonths: projectFixed ? 11 : 0,
        rows: selectedRows.map((r) => ({
          date: r.date,
          description: r.description,
          amount: r.amount,
          isCredit: r.isCredit,
          cardSuffix: r.cardSuffix,
          categoryId: rowCategories[r.id] || null,
          installmentCurrent: r.installmentCurrent,
          installmentTotal: r.installmentTotal,
          recurrenceType: r.recurrenceType,
        })),
      });

      if (res.error) {
        setError(res.error);
      } else {
        resetState();
        onClose();
      }
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Importar CSV na Fatura
              </h2>
              <p className="text-xs text-slate-500">
                {card.name} · Destino: {formatMonthYear(targetMonth, targetYear)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isPending}
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Seletor de Fatura de Destino */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
              <Calendar className="h-4 w-4 text-indigo-600" />
              <span>Em qual fatura deseja lançar estas transações?</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={targetMonth}
                onChange={(e) => handleTargetMonthChange(Number(e.target.value))}
                className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {MONTH_NAMES.map((label, idx) => (
                  <option key={label} value={idx + 1}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                value={targetYear}
                onChange={(e) => handleTargetYearChange(Number(e.target.value))}
                className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {Array.from({ length: 7 }, (_, i) => year - 2 + i).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                fileInputRef.current?.click();
              }
            }}
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30"
          >
            <Upload className="mb-2 h-7 w-7 text-indigo-500" />
            <p className="text-sm font-semibold text-slate-800">
              {fileName
                ? `Arquivo selecionado: ${fileName}`
                : "Clique para selecionar o arquivo CSV da fatura"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Compatível com Bradesco (múltiplos cartões, Valor R$/US$, estornos e
              parcelas), Nubank, Inter, Itaú, C6 e CSVs padrão.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {rows.length > 0 && (
            <div className="mt-5">
              {duplicateCount > 0 && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      <strong>
                        {duplicateCount}{" "}
                        {duplicateCount === 1
                          ? "transação já lançada"
                          : "transações já lançadas"}
                      </strong>{" "}
                      {duplicateCount === 1 ? "foi encontrada" : "foram encontradas"}{" "}
                      e desmarcada(s) automaticamente para evitar duplicidade.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={selectOnlyNew}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100"
                  >
                    Marcar apenas novas
                  </button>
                </div>
              )}

              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">
                  {selectedRows.length} de {rows.length} lançamento(s)
                  selecionado(s)
                  {skippedCount > 0 && (
                    <span className="ml-1.5 font-normal text-slate-400">
                      ({skippedCount} linha(s) ignorada(s))
                    </span>
                  )}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {matchesStatementTotal && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Bate exatamente com o total do banco
                    </span>
                  )}
                  <span className="font-bold text-indigo-700">
                    Total líquido: {formatCurrency(selectedNetTotal)}
                  </span>
                </div>
              </div>

              <div className="mb-3 flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={projectInstallments}
                    onChange={(e) => setProjectInstallments(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  Projetar parcelas futuras nas próximas faturas
                </label>
                <label className="flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={projectFixed}
                    onChange={(e) => setProjectFixed(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  Projetar despesas fixas/recorrentes (12 meses)
                </label>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="max-h-80 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="w-10 px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={
                              rows.length > 0 &&
                              selectedRows.length === rows.length
                            }
                            onChange={toggleAll}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                          />
                        </th>
                        <th className="px-3 py-2.5">Data</th>
                        <th className="px-3 py-2.5">Descrição</th>
                        <th className="px-3 py-2.5">Categoria</th>
                        <th className="px-3 py-2.5 text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row) => (
                        <tr
                          key={row.id}
                          className={
                            row.duplicateOf
                              ? row.selected
                                ? "bg-amber-50/70 hover:bg-amber-50"
                                : "bg-amber-50/40 opacity-75 hover:opacity-100"
                              : row.selected
                                ? "bg-white hover:bg-slate-50"
                                : "bg-slate-50/70 opacity-50"
                          }
                        >
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={() => toggleRow(row.id)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                            />
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                            {formatDateBR(row.date)}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-slate-800">
                                {row.description}
                              </span>
                              {row.installmentCurrent &&
                                row.installmentTotal && (
                                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                    {row.installmentCurrent}/
                                    {row.installmentTotal}
                                  </span>
                                )}
                              {!row.isCredit && !row.installmentCurrent && (
                                <button
                                  type="button"
                                  onClick={() => toggleRowRecurrence(row.id)}
                                  title="Clique para alternar entre Fixa (recorrente) e Variável"
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                                    row.recurrenceType === "fixed"
                                      ? "bg-violet-100 text-violet-700 hover:bg-violet-200"
                                      : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                                  }`}
                                >
                                  {row.recurrenceType === "fixed"
                                    ? "Fixa"
                                    : "Variável"}
                                </button>
                              )}
                              {row.cardSuffix && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                  final {row.cardSuffix}
                                </span>
                              )}
                              {row.duplicateOf && (
                                <span
                                  title={
                                    row.duplicateOf === "invoice"
                                      ? "Já existe uma transação idêntica nesta fatura"
                                      : "Já existe uma transação idêntica em outra fatura deste cartão"
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                                >
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  {row.duplicateOf === "invoice"
                                    ? "Duplicada nesta fatura"
                                    : "Já lançada no cartão"}
                                </span>
                              )}
                              {row.ignoreReason && (
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                    row.isCredit && row.selected
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-amber-50 text-amber-700"
                                  }`}
                                >
                                  {row.ignoreReason}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            {row.isCredit ? (
                              <span className="text-[11px] text-emerald-600">
                                Crédito na fatura
                              </span>
                            ) : (
                              <select
                                value={rowCategories[row.id] ?? ""}
                                onChange={(e) =>
                                  setRowCategories((prev) => ({
                                    ...prev,
                                    [row.id]: e.target.value,
                                  }))
                                }
                                className="w-full max-w-[140px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                              >
                                <option value="">Sem categoria</option>
                                {expenseCategories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td
                            className={`whitespace-nowrap px-3 py-2 text-right font-bold ${
                              row.isCredit
                                ? "text-emerald-600"
                                : "text-slate-900"
                            }`}
                          >
                            {row.isCredit ? "+" : "-"}
                            {formatCurrency(row.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            disabled={isPending}
            onClick={handleClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isPending || selectedRows.length === 0}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            Importar {selectedRows.length > 0 ? `(${selectedRows.length})` : ""} em{" "}
            {formatMonthYear(targetMonth, targetYear)}
          </button>
        </div>
      </div>
    </div>
  );
}

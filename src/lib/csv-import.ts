export interface ParsedCsvRow {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // sempre positivo
  isCredit: boolean; // true = estorno/crédito que abate a fatura
  cardSuffix: string | null; // ex.: "0002", "8302", "4773"
  installmentCurrent: number | null;
  installmentTotal: number | null;
  recurrenceType: "fixed" | "installment" | "variable";
  selected: boolean;
  ignoreReason?: string;
  duplicateOf?: "invoice" | "card" | null;
}

export interface ExistingTransactionRef {
  date: string;
  description: string;
  amount: number;
  type: "income" | "expense" | "transfer";
  inTargetInvoice: boolean;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
}

export interface CsvParseResult {
  rows: ParsedCsvRow[];
  skippedCount: number;
  statementTotal?: number | null;
  error?: string;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function parseAmount(raw: string): number | null {
  let cleaned = raw
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "");

  if (!cleaned) return null;

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(",", ".");
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function extractInstallment(description: string): {
  current: number | null;
  total: number | null;
} {
  // Suporta "1/10", "2/12", "13/60", "Parcela 2/10"
  const match = description.match(/(?:parcela\s*|-|\s)(\d{1,2})\s*\/\s*(\d{1,2})\b/i);
  if (!match) return { current: null, total: null };
  const current = Number(match[1]);
  const total = Number(match[2]);
  if (current >= 1 && total >= 2 && current <= total && total <= 60) {
    return { current, total };
  }
  return { current: null, total: null };
}

const FIXED_RECURRING_PATTERNS = [
  /google\s*one/i,
  /youtube\s*premium/i,
  /google\s*my\s*finances/i,
  /microsoft\s*\*\s*subscription/i,
  /brisanet/i,
  /internet/i,
  /selfit/i,
  /academia/i,
  /melimais/i,
  /amazon\s*prime/i,
  /clube\s*livelo/i,
  /pet\s*love/i,
  /netflix/i,
  /spotify/i,
  /icloud/i,
  /disney\s*\+/i,
  /max\b/i,
  /globoplay/i,
  /assinatura/i,
  /mensalidade/i,
  /uniday\s*studio/i,
];

export function isLikelyRecurringDescription(description: string): boolean {
  return FIXED_RECURRING_PATTERNS.some((re) => re.test(description));
}

export function getInstallmentBaseDescription(description: string): string {
  return description
    .replace(/(?:parcela\s*)?\b\d{1,2}\s*\/\s*\d{1,2}\b/gi, "")
    .replace(/[-\s]+$/g, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatNextInstallmentDescription(
  description: string,
  nextCurrent: number,
  total: number
): string {
  const re = /\b(\d{1,2})\s*\/\s*(\d{1,2})\b/;
  if (re.test(description)) {
    return description.replace(re, `${nextCurrent}/${total}`);
  }
  return `${description.trim()} ${nextCurrent}/${total}`;
}

function parseDateToISO(
  raw: string,
  refMonth: number,
  refYear: number,
  installmentCurrent: number | null
): string | null {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return null;

  // YYYY-MM-DD
  const isoMatch = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // DD/MM/YYYY ou DD-MM-YY
  const fullBrMatch = cleaned.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (fullBrMatch) {
    const [, d, m, yRaw] = fullBrMatch;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // DD/MM sem ano (formato Bradesco: "21/11", "30/12", "23/01")
  const shortBrMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (shortBrMatch) {
    const day = Number(shortBrMatch[1]);
    const month = Number(shortBrMatch[2]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;

    let inferredYear = refYear;
    // Se mês da compra é maior que o mês de referência da fatura (ou mesmo mês em parcela antiga), pertence ao ano anterior
    if (
      month > refMonth ||
      (month === refMonth && installmentCurrent && installmentCurrent > 1)
    ) {
      inferredYear = refYear - 1;
    }

    return `${inferredYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  return null;
}

function detectHeaderColumns(cols: string[]): {
  dateIdx: number;
  descIdx: number;
  amountIdx: number;
} | null {
  const norm = cols.map(normalizeHeader);

  const dateIdx = norm.findIndex((h) =>
    ["date", "data", "dt", "datacompra", "datadacompra", "datalancamento"].includes(h)
  );
  const descIdx = norm.findIndex((h) =>
    [
      "title",
      "description",
      "descricao",
      "estabelecimento",
      "historico",
      "lancamento",
      "nome",
      "memo",
    ].includes(h)
  );

  // Prioriza Valor(R$) sobre Valor(US$) (ex.: Bradesco tem ambos!)
  let amountIdx = norm.findIndex((h) =>
    ["valorr", "valorrs", "valoremrs", "valorbrl"].includes(h)
  );
  if (amountIdx < 0) {
    amountIdx = norm.findIndex(
      (h) =>
        ["amount", "valor", "value", "preco"].includes(h) &&
        !h.includes("us") &&
        !h.includes("dolar")
    );
  }

  if (dateIdx >= 0 && descIdx >= 0 && amountIdx >= 0) {
    return { dateIdx, descIdx, amountIdx };
  }
  return null;
}

/**
 * Decodifica ArrayBuffer suportando UTF-8 e Windows-1252 (comum em bancos brasileiros como Bradesco).
 */
export function decodeCsvBuffer(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  if (!utf8.includes("\uFFFD")) return utf8;
  return new TextDecoder("windows-1252").decode(buffer);
}

export function parseCardStatementCsv(
  content: string,
  referenceMonth = new Date().getMonth() + 1,
  referenceYear = new Date().getFullYear()
): CsvParseResult {
  const cleanContent = content.replace(/^\uFEFF/, "").trim();
  if (!cleanContent) {
    return { rows: [], skippedCount: 0, error: "Arquivo CSV vazio." };
  }

  // Aceita quebras \r\n (Windows), \n (Unix) e \r isolado (exportações antigas de bancos)
  const lines = cleanContent
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Arquivo sem quebras de linha utilizáveis (ex.: Bradesco em linha única) → varredura contínua
  if (lines.length < 3) {
    return scanStatementStream(cleanContent, referenceMonth, referenceYear);
  }

  // Detecta ano/mês do cabeçalho se presente (ex.: "Data: 21/12/2026 10:05:07")
  let refMonth = referenceMonth;
  let refYear = referenceYear;
  for (const line of lines.slice(0, 6)) {
    const metaDate = line.match(/^Data:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
    if (metaDate) {
      refMonth = Number(metaDate[2]);
      refYear = Number(metaDate[3]);
      break;
    }
  }

  // Detecta delimitador predominante (; vs ,)
  const sample = lines.slice(0, 15).join("\n");
  const delimiter =
    (sample.match(/;/g) ?? []).length >= (sample.match(/,/g) ?? []).length
      ? ";"
      : ",";

  const rows: ParsedCsvRow[] = [];
  let skippedCount = 0;
  let statementTotal: number | null = null;
  let currentCardSuffix: string | null = null;
  let activeCols: { dateIdx: number; descIdx: number; amountIdx: number } | null =
    null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const normLine = normalizeHeader(line);

    // Encerra ao chegar no bloco de resumo / taxas do Bradesco
    if (
      normLine.startsWith("totaldafaturaemreal") ||
      normLine.startsWith("resumodasdespesas") ||
      normLine.startsWith("taxas")
    ) {
      if (normLine.startsWith("totaldafaturaemreal")) {
        const cols = splitCsvLine(line, delimiter);
        const lastNonEmpty = [...cols].reverse().find((c) => c.trim() !== "");
        if (lastNonEmpty) statementTotal = parseAmount(lastNonEmpty);
      }
      break;
    }

    const cols = splitCsvLine(line, delimiter);

    // Detecta seção de cartão (ex.: "WEBER FERNANDES ;;; 0002")
    const lastCol = cols[cols.length - 1]?.trim() ?? "";
    if (
      cols.length >= 3 &&
      /^\d{4}$/.test(lastCol) &&
      cols.slice(1, -1).every((c) => c === "")
    ) {
      currentCardSuffix = lastCol;
      continue;
    }

    // Detecta linha de cabeçalho (inclusive repetida em cada sub-cartão)
    const headerCols = detectHeaderColumns(cols);
    if (headerCols) {
      activeCols = headerCols;
      continue;
    }

    // Se ainda não encontrou cabeçalho explícito e é linha 0 de um CSV simples sem cabeçalho reconhecido
    if (!activeCols) {
      if (i === 0 && cols.length >= 3 && !/^(data:|situacao)/i.test(line)) {
        activeCols = { dateIdx: 0, descIdx: 1, amountIdx: cols.length - 1 };
      } else {
        continue;
      }
    }

    const rawDate = cols[activeCols.dateIdx] ?? "";
    const rawDesc = (cols[activeCols.descIdx] ?? "").replace(/\s+/g, " ").trim();
    const rawAmount = cols[activeCols.amountIdx] ?? "";

    const { current, total } = extractInstallment(rawDesc);
    const isoDate = parseDateToISO(rawDate, refMonth, refYear, current);
    const parsedAmount = parseAmount(rawAmount);

    if (!isoDate || !rawDesc || parsedAmount === null || parsedAmount === 0) {
      skippedCount++;
      continue;
    }

    // Identifica linhas administrativas da fatura (Saldo Anterior e Pagamento da Fatura Anterior)
    const isAdminLine =
      /^(saldo\s+anterior|pag\s+boleto|pagamento\s+recebido|pagto\s+fatura)/i.test(
        rawDesc
      );

    const isCredit = parsedAmount < 0;
    const recurrenceType: "fixed" | "installment" | "variable" =
      current && total
        ? "installment"
        : !isCredit && !isAdminLine && isLikelyRecurringDescription(rawDesc)
          ? "fixed"
          : "variable";

    rows.push({
      id: `csv-${i}-${isoDate}`,
      date: isoDate,
      description: rawDesc,
      amount: Math.abs(parsedAmount),
      isCredit,
      cardSuffix: currentCardSuffix,
      installmentCurrent: current,
      installmentTotal: total,
      recurrenceType,
      selected: !isAdminLine,
      ignoreReason: isAdminLine
        ? "Saldo/Pagamento anterior"
        : isCredit
          ? "Estorno / Crédito"
          : undefined,
    });
  }

  if (rows.length === 0) {
    const streamResult = scanStatementStream(cleanContent, refMonth, refYear);
    if (streamResult.rows.length > 0) return streamResult;
    return {
      rows: [],
      skippedCount,
      error:
        "Nenhuma transação válida encontrada. Verifique se o CSV possui colunas de Data, Histórico/Descrição e Valor.",
    };
  }

  return { rows, skippedCount, statementTotal };
}

function isAdminDescription(desc: string): boolean {
  return /^(saldo\s+anterior|pag\s+boleto|pagamento\s+recebido|pagto\s+fatura)/i.test(
    desc
  );
}

/**
 * Varredura contínua independente de quebras de linha (formato Bradesco):
 * captura marcadores de cartão (";;; 0002") e registros "DD/MM;Histórico;ValorUS$;ValorR$".
 * Valores sempre têm 2 casas decimais, o que separa "79,49" da data seguinte "21/11".
 */
function scanStatementStream(
  content: string,
  referenceMonth: number,
  referenceYear: number
): CsvParseResult {
  let refMonth = referenceMonth;
  let refYear = referenceYear;
  const meta = content.match(/Data:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
  if (meta) {
    refMonth = Number(meta[2]);
    refYear = Number(meta[3]);
  }

  // Corta o bloco de resumo/taxas e captura o total oficial do banco
  let body = content;
  let statementTotal: number | null = null;
  const totalMatch = content.match(/Total da fatura em Real:\s*;*\s*(-?[\d.]*,\d{2})/i);
  if (totalMatch) {
    statementTotal = parseAmount(totalMatch[1]);
    body = content.slice(0, totalMatch.index);
  }

  const tokenRe =
    /;;;\s*(\d{4})|(\d{2}\/\d{2});([^;\r\n]*?);\s*(-?[\d.]*,\d{2})\s*;\s*(-?[\d.]*,\d{2})/g;

  const rows: ParsedCsvRow[] = [];
  let currentCardSuffix: string | null = null;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(body)) !== null) {
    if (match[1]) {
      currentCardSuffix = match[1];
      continue;
    }

    const rawDate = match[2];
    const desc = match[3].replace(/\s+/g, " ").trim();
    const amountBRL = parseAmount(match[5]);
    if (!desc || amountBRL === null || amountBRL === 0) continue;

    const { current, total } = extractInstallment(desc);
    const isoDate = parseDateToISO(rawDate, refMonth, refYear, current);
    if (!isoDate) continue;

    const isAdmin = isAdminDescription(desc);
    const isCredit = amountBRL < 0;
    const recurrenceType: "fixed" | "installment" | "variable" =
      current && total
        ? "installment"
        : !isCredit && !isAdmin && isLikelyRecurringDescription(desc)
          ? "fixed"
          : "variable";

    rows.push({
      id: `stream-${idx++}-${isoDate}`,
      date: isoDate,
      description: desc,
      amount: Math.abs(amountBRL),
      isCredit,
      cardSuffix: currentCardSuffix,
      installmentCurrent: current,
      installmentTotal: total,
      recurrenceType,
      selected: !isAdmin,
      ignoreReason: isAdmin
        ? "Saldo/Pagamento anterior"
        : isCredit
          ? "Estorno / Crédito"
          : undefined,
    });
  }

  if (rows.length === 0) {
    return {
      rows: [],
      skippedCount: 0,
      error:
        "Nenhuma transação válida encontrada. Verifique se o CSV possui colunas de Data, Histórico/Descrição e Valor.",
    };
  }

  return { rows, skippedCount: 0, statementTotal };
}

function normalizeDescriptionForMatch(desc: string): string {
  return desc
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Compara as linhas do CSV com transações já cadastradas no cartão/fatura.
 * Cada transação existente é consumida no máximo uma vez para preservar compras
 * legitimamente repetidas no mesmo dia e valor.
 * Linhas duplicadas são desmarcadas automaticamente e recebem `duplicateOf`.
 */
export function markDuplicateCsvRows(
  rows: ParsedCsvRow[],
  existing: ExistingTransactionRef[]
): { rows: ParsedCsvRow[]; duplicateCount: number } {
  const pool = existing.filter((tx) => tx.type === "expense" || tx.type === "income");
  const consumed = new Set<number>();
  let duplicateCount = 0;

  const updated = rows.map((row) => {
    const rowDate = row.date.slice(0, 10);
    const rowDesc = normalizeDescriptionForMatch(row.description);
    const rowBaseDesc = getInstallmentBaseDescription(row.description);
    const isInstallment = Boolean(row.installmentCurrent && row.installmentTotal);

    // Prioriza correspondência na mesma fatura de destino.
    // Para parcelamentos, ignora diferença de data (bancos mantêm a data original da compra,
    // enquanto projeções podem ter data deslocada por mês).
    let matchIdx = pool.findIndex((tx, idx) => {
      if (consumed.has(idx) || !tx.inTargetInvoice) return false;
      if ((tx.type === "income") !== row.isCredit) return false;
      if (Math.abs(Number(tx.amount) - row.amount) >= 0.01) return false;

      if (
        isInstallment &&
        tx.installmentCurrent === row.installmentCurrent &&
        tx.installmentTotal === row.installmentTotal &&
        getInstallmentBaseDescription(tx.description) === rowBaseDesc
      ) {
        return true;
      }

      return (
        tx.date.slice(0, 10) === rowDate &&
        normalizeDescriptionForMatch(tx.description) === rowDesc
      );
    });

    let duplicateOf: "invoice" | "card" | null = null;

    if (matchIdx >= 0) {
      duplicateOf = "invoice";
    } else {
      // Fallback: verifica em outras faturas do mesmo cartão
      matchIdx = pool.findIndex(
        (tx, idx) =>
          !consumed.has(idx) &&
          !tx.inTargetInvoice &&
          tx.date.slice(0, 10) === rowDate &&
          Math.abs(Number(tx.amount) - row.amount) < 0.01 &&
          (tx.type === "income") === row.isCredit &&
          normalizeDescriptionForMatch(tx.description) === rowDesc
      );
      if (matchIdx >= 0) duplicateOf = "card";
    }

    if (matchIdx >= 0 && duplicateOf) {
      consumed.add(matchIdx);
      duplicateCount++;
      return {
        ...row,
        selected: false,
        duplicateOf,
      };
    }

    return {
      ...row,
      duplicateOf: null,
    };
  });

  return { rows: updated, duplicateCount };
}

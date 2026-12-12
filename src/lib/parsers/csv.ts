/**
 * Resilient Brazilian CSV Sniffer & Parser
 * Features:
 * - Dynamic delimiter sniffing (;, ,, \t) resilient to institution header metadata
 * - UTF-8 BOM sanitization (\uFEFF)
 * - Filtering of residual empty delimiter lines (;;; or ,,,)
 * - Automatic discarding of bank balance / summary lines (SALDO DO DIA, SALDO ANTERIOR, etc.)
 * - Flexible header regex mapping (supports "Valor (R$)", "Valor Líquido", etc.)
 * - Support for separate Credito / Debito columns
 * - Robust Brazilian (1.234,56) vs international (1234.56) decimal parsing
 */

export interface CSVParsedTransaction {
  date: string; // YYYY-MM-DD
  rawDate: string;
  amount: number; // positive or negative as represented in statement
  description: string;
  category?: string;
  identifier?: string;
}

export interface CSVParsedStatement {
  delimiter: string;
  hasHeaders: boolean;
  transactions: CSVParsedTransaction[];
}

export class CSVSniffer {
  /**
   * Automatically sniffs CSV structure and parses lines into structured transactions
   */
  static parse(csvContent: string): CSVParsedStatement {
    // 1. Sanitize UTF-8 BOM and initial whitespace
    let sanitized = csvContent.replace(/^\uFEFF/, '').trim();

    const rawLines = sanitized
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !this.isEmptyDelimiterLine(l));

    if (rawLines.length === 0) {
      return { delimiter: ',', hasHeaders: false, transactions: [] };
    }

    // 2. Sniff delimiter
    const delimiter = this.sniffDelimiter(rawLines);

    // 3. Identify header row index and column mapping
    const { headerIndex, columnMap } = this.findHeaderAndMapping(rawLines, delimiter);

    // 4. Parse data rows
    const transactions: CSVParsedTransaction[] = [];
    const startIndex = headerIndex >= 0 ? headerIndex + 1 : 0;

    for (let i = startIndex; i < rawLines.length; i++) {
      const line = rawLines[i];
      if (this.isEmptyDelimiterLine(line, delimiter)) continue;

      const cols = this.splitLine(line, delimiter);
      if (cols.length < 2) continue;

      const tx = this.parseRow(cols, columnMap);
      if (tx) {
        // Discard balance / summary rows that are not financial transactions
        if (this.isBalanceDescription(tx.description)) {
          continue;
        }
        transactions.push(tx);
      }
    }

    return {
      delimiter,
      hasHeaders: headerIndex >= 0,
      transactions,
    };
  }

  /**
   * Checks if a line consists only of empty delimiter characters (e.g. ';;;', ',,,')
   */
  static isEmptyDelimiterLine(line: string, delimiter?: string): boolean {
    const trimmed = line.trim();
    if (!trimmed) return true;
    if (delimiter) {
      return trimmed.split(delimiter).every((cell) => cell.trim().replace(/^"+|"+$/g, '') === '');
    }
    return /^[,;\t\s"]+$/.test(trimmed) && !/[a-zA-Z0-9]/.test(trimmed);
  }

  /**
   * Checks if a description indicates a statement balance line rather than a real transaction
   */
  static isBalanceDescription(desc: string): boolean {
    const normalized = desc
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    return (
      /\bsaldo\b/i.test(normalized) ||
      /\bsdo\s+atual\b/i.test(normalized) ||
      /\btotal\s+de\s+(?:entradas|saidas)\b/i.test(normalized) ||
      /\bresumo\b/i.test(normalized)
    );
  }

  /**
   * Determines whether ';' or ',' or '\t' is the intended delimiter
   */
  static sniffDelimiter(lines: string[]): string {
    const candidates = [';', ',', '\t'];
    let bestDelimiter = ',';
    let maxConsistencyScore = -1;

    // Evaluate up to top 25 non-empty lines
    const sampleLines = lines.slice(0, 25).filter((l) => !this.isEmptyDelimiterLine(l));

    for (const d of candidates) {
      const lineCounts = sampleLines.map((line) => this.splitLine(line, d).length);
      
      const countFrequency = new Map<number, number>();
      for (const count of lineCounts) {
        if (count >= 2) {
          countFrequency.set(count, (countFrequency.get(count) || 0) + 1);
        }
      }

      let bestModeCount = 0;
      let maxFrequency = 0;
      for (const [colCount, freq] of countFrequency.entries()) {
        if (freq > maxFrequency || (freq === maxFrequency && colCount > bestModeCount)) {
          maxFrequency = freq;
          bestModeCount = colCount;
        }
      }

      const score = maxFrequency * bestModeCount;
      if (score > maxConsistencyScore) {
        maxConsistencyScore = score;
        bestDelimiter = d;
      }
    }

    return bestDelimiter;
  }

  /**
   * Splits a CSV line into cells respecting double quotes
   */
  static splitLine(line: string, delimiter: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++; // skip escaped quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());

    // Clean leading and trailing surrounding quotes
    return result.map((cell) => {
      let c = cell.trim();
      if (c.startsWith('"') && c.endsWith('"') && c.length >= 2) {
        c = c.substring(1, c.length - 1);
      }
      return c;
    });
  }

  /**
   * Scans lines to locate the header row and map indices to date, description, amount, etc.
   */
  private static findHeaderAndMapping(
    lines: string[],
    delimiter: string
  ): {
    headerIndex: number;
    columnMap: {
      dateIdx: number;
      descIdx: number;
      amountIdx: number;
      creditIdx?: number;
      debitIdx?: number;
      catIdx?: number;
      idIdx?: number;
    };
  } {
    for (let i = 0; i < Math.min(lines.length, 20); i++) {
      const cols = this.splitLine(lines[i], delimiter).map((c) =>
        c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      );

      let dateIdx = -1;
      let descIdx = -1;
      let amountIdx = -1;
      let creditIdx: number | undefined;
      let debitIdx: number | undefined;
      let catIdx: number | undefined;
      let idIdx: number | undefined;

      cols.forEach((col, idx) => {
        if (/data|date|dia/i.test(col)) {
          if (dateIdx === -1) dateIdx = idx;
        } else if (/descri|historico|lancamento|titulo|title/i.test(col)) {
          if (descIdx === -1) descIdx = idx;
        } else if (/credito|credit/i.test(col)) {
          creditIdx = idx;
        } else if (/debito|debit/i.test(col)) {
          debitIdx = idx;
        } else if (/valor|amount|vlr/i.test(col)) {
          if (amountIdx === -1) amountIdx = idx;
        } else if (/categoria|category/i.test(col)) {
          catIdx = idx;
        } else if (/identificador|documento|id|docto/i.test(col)) {
          idIdx = idx;
        }
      });

      if (dateIdx !== -1 && (amountIdx !== -1 || (creditIdx !== undefined && debitIdx !== undefined))) {
        return {
          headerIndex: i,
          columnMap: {
            dateIdx,
            descIdx: descIdx !== -1 ? descIdx : 1,
            amountIdx,
            creditIdx,
            debitIdx,
            catIdx,
            idIdx,
          },
        };
      }
    }

    // Default positional fallback
    return {
      headerIndex: -1,
      columnMap: { dateIdx: 0, descIdx: 1, amountIdx: 2 },
    };
  }

  private static parseRow(cols: string[], map: any): CSVParsedTransaction | null {
    const rawDate = cols[map.dateIdx];
    if (!rawDate) return null;

    const formattedDate = this.parseDate(rawDate);
    if (!formattedDate) return null;

    let amount = 0;
    if (map.amountIdx !== -1 && cols[map.amountIdx] !== undefined && cols[map.amountIdx] !== '') {
      amount = this.parseNumber(cols[map.amountIdx]);
    } else if (map.creditIdx !== undefined && map.debitIdx !== undefined) {
      const crStr = cols[map.creditIdx] || '';
      const dbStr = cols[map.debitIdx] || '';
      if (crStr.trim()) {
        amount = Math.abs(this.parseNumber(crStr));
      } else if (dbStr.trim()) {
        amount = -Math.abs(this.parseNumber(dbStr));
      }
    }

    if (isNaN(amount)) return null;

    const description = (cols[map.descIdx] || 'Sem descrição').trim();
    const category = map.catIdx !== undefined && cols[map.catIdx] ? cols[map.catIdx].trim() : undefined;
    const identifier = map.idIdx !== undefined && cols[map.idIdx] ? cols[map.idIdx].trim() : undefined;

    return {
      date: formattedDate,
      rawDate,
      amount,
      description,
      category,
      identifier,
    };
  }

  /**
   * Robustly parses numbers in either Brazilian ('1.234,56') or US ('1,234.56' / '1234.56') format
   */
  static parseNumber(str: string): number {
    let s = str.trim();
    if (!s) return 0;

    // Check for Brazilian format: contains comma as decimal separator (e.g. '1.500,00' or '-120,50')
    if (s.includes(',')) {
      // Remove thousands dots, replace decimal comma with dot
      s = s.replace(/\./g, '').replace(',', '.');
    }

    const val = parseFloat(s);
    return isNaN(val) ? 0 : Math.round(val * 100) / 100;
  }

  /**
   * Normalizes dates (DD/MM/YYYY or YYYY-MM-DD) into standard ISO YYYY-MM-DD
   */
  static parseDate(dateStr: string): string | null {
    const s = dateStr.trim();
    // Match DD/MM/YYYY or DD-MM-YYYY
    const brMatch = /^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/.exec(s);
    if (brMatch) {
      const [, day, month, year] = brMatch;
      return `${year}-${month}-${day}`;
    }

    // Match YYYY-MM-DD
    const isoMatch = /^(\d{4})[\/\-](\d{2})[\/\-](\d{2})/.exec(s);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      return `${year}-${month}-${day}`;
    }

    return null;
  }
}

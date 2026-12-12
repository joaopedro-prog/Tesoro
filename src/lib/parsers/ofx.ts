/**
 * Resilient OFX Statement Parser
 * Supports both OFX 1.x (SGML with unclosed tags) and OFX 2.x (XML with closed tags).
 * Performs character set autodetection (Windows-1252 / CP1252 vs UTF-8).
 * Extracts metadata, accounts, balances, and transaction list (<STMTTRN>).
 */

export interface OFXParsedTransaction {
  fitId: string;
  type: 'CREDIT' | 'DEBIT' | 'OTHER';
  date: string; // YYYY-MM-DD
  rawDate: string;
  amount: number;
  name: string;
  memo: string;
  checkNum?: string;
}

export interface OFXParsedStatement {
  bankId?: string;
  accountId?: string;
  accountType?: string;
  currency: string;
  startDate?: string;
  endDate?: string;
  ledgerBalance?: number;
  transactions: OFXParsedTransaction[];
}

export class OFXParser {
  /**
   * Parses an OFX Buffer or string into structured statement data.
   */
  static parse(input: Buffer | string): OFXParsedStatement {
    const content = typeof input === 'string' ? input : this.decodeBuffer(input);

    const bankId = this.extractTag(content, 'BANKID') || this.extractTag(content, 'FID');
    const accountId = this.extractTag(content, 'ACCTID');
    const accountType = this.extractTag(content, 'ACCTTYPE') || (content.includes('CCSTMTRS') ? 'CREDITCARD' : undefined);
    const currency = this.extractTag(content, 'CURDEF') || 'BRL';
    const startDate = this.formatDate(this.extractTag(content, 'DTSTART'));
    const endDate = this.formatDate(this.extractTag(content, 'DTEND'));
    const balAmtStr = this.extractTag(content, 'BALAMT');
    const ledgerBalance = balAmtStr ? parseFloat(balAmtStr.replace(',', '.')) : undefined;

    const transactions: OFXParsedTransaction[] = [];
    // Match each <STMTTRN> block up to the next transaction or closing block (SGML or XML)
    const stmtRegex = /<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>|<\/BANKTRANLIST>|<\/CCSTMTRS>|<\/STMTRS>|$))/gi;
    let match: RegExpExecArray | null;

    while ((match = stmtRegex.exec(content)) !== null) {
      const block = match[1];
      const tx = this.parseTransactionBlock(block);
      if (tx) {
        transactions.push(tx);
      }
    }

    return {
      bankId,
      accountId,
      accountType,
      currency,
      startDate,
      endDate,
      ledgerBalance,
      transactions,
    };
  }

  /**
   * Decodes a buffer using Windows-1252 or UTF-8 depending on header inspection.
   */
  static decodeBuffer(buffer: Buffer): string {
    const asciiPrefix = buffer.subarray(0, 400).toString('latin1');
    const isWindows1252 = /CHARSET:1252/i.test(asciiPrefix) || (!asciiPrefix.includes('<?xml') && !asciiPrefix.includes('encoding="utf-8"'));

    if (isWindows1252) {
      try {
        const decoder = new TextDecoder('windows-1252');
        return decoder.decode(buffer);
      } catch {
        return buffer.toString('latin1');
      }
    }
    return buffer.toString('utf-8');
  }

  /**
   * Extracts value of a specified OFX tag supporting both SGML <TAG>value\n and XML <TAG>value</TAG>
   */
  static extractTag(text: string, tagName: string): string | undefined {
    // Supports both closed <TAG>value</TAG> and open SGML <TAG>value\r?\n
    const regex = new RegExp(`<${tagName}>([^<\\r\\n]+)(?:<\\/${tagName}>)?`, 'i');
    const match = regex.exec(text);
    return match ? match[1].trim() : undefined;
  }

  private static parseTransactionBlock(block: string): OFXParsedTransaction | null {
    const fitId = this.extractTag(block, 'FITID');
    const rawType = (this.extractTag(block, 'TRNTYPE') || 'OTHER').toUpperCase();
    const dtPosted = this.extractTag(block, 'DTPOSTED');
    const trnAmtStr = this.extractTag(block, 'TRNAMT');
    const name = this.extractTag(block, 'NAME') || '';
    const memo = this.extractTag(block, 'MEMO') || '';
    const checkNum = this.extractTag(block, 'CHECKNUM');

    // Missing vital fields = unparseable / corrupted transaction
    if (!fitId || !dtPosted || !trnAmtStr) {
      return null;
    }

    const amount = parseFloat(trnAmtStr.replace(',', '.'));
    if (isNaN(amount)) return null;

    const formattedDate = this.formatDate(dtPosted);
    if (!formattedDate) return null;

    const type = rawType === 'CREDIT' ? 'CREDIT' : rawType === 'DEBIT' ? 'DEBIT' : amount >= 0 ? 'CREDIT' : 'DEBIT';

    return {
      fitId,
      type,
      date: formattedDate,
      rawDate: dtPosted,
      amount,
      name,
      memo,
      checkNum,
    };
  }

  /**
   * Normalizes OFX dates (YYYYMMDD...) into ISO YYYY-MM-DD
   */
  static formatDate(rawDateStr?: string): string | undefined {
    if (!rawDateStr || rawDateStr.length < 8) return undefined;
    const year = rawDateStr.substring(0, 4);
    const month = rawDateStr.substring(4, 6);
    const day = rawDateStr.substring(6, 8);

    if (isNaN(Number(year)) || isNaN(Number(month)) || isNaN(Number(day))) {
      return undefined;
    }
    return `${year}-${month}-${day}`;
  }
}

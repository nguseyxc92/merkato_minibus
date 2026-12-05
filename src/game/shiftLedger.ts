// Shift money, kept as four separate numbers: gross passenger fares, fines, bribe payments, and net wallet.
// Net may go negative. Every entry is applied exactly once by the engine (see MerkatoEngine.respond).
export const FINE_ETB = 2000;
export const BRIBE_ETB = 500;
export const BRIBE_SAFETY_PENALTY = 25;

export interface LedgerEntry {
  kind: 'fine' | 'bribe';
  encounter: number;      // encounter serial within the shift
  reference: string;      // citation number for fines; "No citation" for bribes
  amount: number;         // ETB, always positive; subtracted from the wallet
  location: string;
  shiftSec: number;
  collected: boolean;     // fines: player took the paper citation
}

export class ShiftLedger {
  fines = 0;
  bribes = 0;
  entries: LedgerEntry[] = [];
  reset(): void { this.fines = 0; this.bribes = 0; this.entries = []; }
  net(grossFares: number): number { return grossFares - this.fines - this.bribes; }
  addFine(e: Omit<LedgerEntry, 'kind' | 'amount' | 'collected' | 'reference'>): LedgerEntry {
    const entry: LedgerEntry = { ...e, kind: 'fine', amount: FINE_ETB, reference: citationNumber(e.encounter), collected: false };
    this.fines += entry.amount; this.entries.push(entry); return entry;
  }
  addBribe(e: Omit<LedgerEntry, 'kind' | 'amount' | 'collected' | 'reference'>): LedgerEntry {
    const entry: LedgerEntry = { ...e, kind: 'bribe', amount: BRIBE_ETB, reference: 'No citation', collected: false };
    this.bribes += entry.amount; this.entries.push(entry); return entry;
  }
  markCollected(encounter: number): void {
    const e = this.entries.find(x => x.kind === 'fine' && x.encounter === encounter);
    if (e) e.collected = true;
  }
}
export function citationNumber(serial: number): string { return 'MM-' + String(serial).padStart(4, '0'); }
export function formatEtb(n: number): string { return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-US') + ' ETB'; }

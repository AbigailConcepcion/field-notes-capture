export const TRADES = [
  'Electrical',
  'HVAC',
  'Plumbing',
  'Structural',
  'Civil / Site',
  'Safety / QA',
  'General',
] as const;

export type TradeType = typeof TRADES[number];

export interface FieldNote {
  id: string;
  text: string;
  trade: TradeType;
  location: string;
  timestamp: string;
  synced: boolean;
}

export interface SearchResultItem {
  note: FieldNote;
  matchedFields: Array<'text' | 'trade' | 'location'>;
}

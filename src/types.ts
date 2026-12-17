export const TRADES = ['Electrical', 'Plumbing', 'HVAC', 'Carpentry', 'General', 'Other'] as const;
export type Trade = typeof TRADES[number];
export interface FieldNote { id: string; text: string; trade: Trade; location: string; createdAt: string; }

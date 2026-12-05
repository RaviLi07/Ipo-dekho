export type PriceAlertType =
  | 'ENTRY'
  | 'EXIT'
  | 'QIB_DAY3_SURGE'
  | 'GMP_THRESHOLD'
  | 'ALLOTMENT_OUT';

export type PriceAlertCondition = 'ABOVE_OR_EQUAL' | 'BELOW_OR_EQUAL' | 'EVENT';

export type PriceAlertStatus = 'ACTIVE' | 'TRIGGERED';

export type AlertDeliveryChannel = 'WEB_PUSH' | 'EMAIL' | 'BOTH';

export interface PriceAlert {
  id: string;
  cin: string;
  companyName: string;
  ticker: string;
  exchangeName: string;
  alertType: PriceAlertType;
  condition: PriceAlertCondition;
  targetPrice: number; // Represents ₹ for CMP/GMP, multiplier (x) for QIB Surge, or 0 for Allotment Out
  createdPrice: number;
  channel?: AlertDeliveryChannel;
  email?: string;
  note?: string;
  status: PriceAlertStatus;
  createdAt: string;
  triggeredAt?: string;
  triggeredPrice?: number;
  triggeredMetricLabel?: string;
  acknowledged: boolean;
}

export interface CreatePriceAlertInput {
  cin: string;
  companyName: string;
  ticker: string;
  exchangeName: string;
  alertType: PriceAlertType;
  condition: PriceAlertCondition;
  targetPrice: number;
  createdPrice: number;
  channel?: AlertDeliveryChannel;
  email?: string;
  note?: string;
}

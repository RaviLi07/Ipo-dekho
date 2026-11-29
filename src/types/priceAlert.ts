export type PriceAlertType = 'ENTRY' | 'EXIT';

export type PriceAlertCondition = 'ABOVE_OR_EQUAL' | 'BELOW_OR_EQUAL';

export type PriceAlertStatus = 'ACTIVE' | 'TRIGGERED';

export interface PriceAlert {
  id: string;
  cin: string;
  companyName: string;
  ticker: string;
  exchangeName: string;
  alertType: PriceAlertType;
  condition: PriceAlertCondition;
  targetPrice: number;
  createdPrice: number;
  note?: string;
  status: PriceAlertStatus;
  createdAt: string;
  triggeredAt?: string;
  triggeredPrice?: number;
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
  note?: string;
}

export const Role = {
  ADMIN: 'ADMIN',
  USER: 'USER',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const KycStatus = {
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
} as const;
export type KycStatus = (typeof KycStatus)[keyof typeof KycStatus];

export const PlacementSide = {
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
} as const;
export type PlacementSide = (typeof PlacementSide)[keyof typeof PlacementSide];

export const CommissionType = {
  TRADING_PROFIT: 'TRADING_PROFIT',
  DIRECT_SPONSOR: 'DIRECT_SPONSOR',
  GENERATION_BONUS: 'GENERATION_BONUS',
  LEVEL_ROI: 'LEVEL_ROI',
  REWARD: 'REWARD',
} as const;
export type CommissionType =
  (typeof CommissionType)[keyof typeof CommissionType];

export const CommissionStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REVERSED: 'REVERSED',
} as const;
export type CommissionStatus =
  (typeof CommissionStatus)[keyof typeof CommissionStatus];

export const WalletTxType = {
  CREDIT: 'CREDIT',
  DEBIT: 'DEBIT',
  REVERSAL: 'REVERSAL',
  REFUND: 'REFUND',
} as const;
export type WalletTxType = (typeof WalletTxType)[keyof typeof WalletTxType];

export const WithdrawalStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type WithdrawalStatus =
  (typeof WithdrawalStatus)[keyof typeof WithdrawalStatus];

export const UserPackageStatus = {
  PENDING: 'PENDING',
  ACTIVE: 'ACTIVE',
  CANCELLED: 'CANCELLED',
} as const;
export type UserPackageStatus =
  (typeof UserPackageStatus)[keyof typeof UserPackageStatus];

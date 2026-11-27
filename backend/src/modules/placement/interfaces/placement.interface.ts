export type PlacementSide = 'LEFT' | 'RIGHT';

export interface PlacementResult {
  userId: string;
  parentId: string | null;
  side: PlacementSide | null;
}

export interface TeamVolumeSummary {
  userId: string;
  leftVolume: number;
  rightVolume: number;
  totalVolume: number;
  smallerSide: number;
  largerSide: number;
  balanceRatio: number;
  requiredRatio: number;
  isBalanced: boolean;
  leftMemberCount: number;
  rightMemberCount: number;
}

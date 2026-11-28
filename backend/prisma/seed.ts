import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const existingAdmin = await prisma.user.findUnique({
    where: { email: 'admin@dynex.io' },
  });
  if (existingAdmin) {
    // Ensure new policy rules and rank perks exist on already-seeded DBs
    const extraRules = [
      { key: 'WITHDRAWAL_DAY', type: 'SYSTEM_CONFIG', level: 0, percentage: 7, label: 'Allowed Withdrawal Day of Month (1-28)' },
      { key: 'ENFORCE_WITHDRAWAL_SCHEDULE', type: 'SYSTEM_CONFIG', level: 0, percentage: 1, label: 'Enforce Monthly Withdrawal Day (1 = On, 0 = Off)' },
    ];
    for (const r of extraRules) {
      await prisma.commissionRule.upsert({ where: { key: r.key }, update: {}, create: r });
    }
    const perkMap: Record<string, string> = {
      SUPERSTAR: 'International Trip',
      RUBY: 'International Trip',
      'CROWN DIAMOND': 'SUV / Corporate Car',
      'DYNEX KING': 'Dubai*',
    };
    for (const [name, perkDescription] of Object.entries(perkMap)) {
      await prisma.rank.updateMany({ where: { name, perkDescription: '' }, data: { perkDescription } });
    }
    console.log('Database already seeded. Synced policy rules & perks.');
    return;
  }

  console.log('Seeding DYNEX Commission System...');

  // Clean up any leftover test data before seeding
  await prisma.commissionLog.deleteMany();
  await prisma.tradingRecord.deleteMany();
  await prisma.userRank.deleteMany();
  await prisma.withdrawal.deleteMany();
  await prisma.walletTransaction.deleteMany();
  await prisma.commissionTransaction.deleteMany();
  await prisma.businessVolumeLedger.deleteMany();
  await prisma.userPackage.deleteMany();
  await prisma.placementNode.deleteMany();
  await prisma.wallet.deleteMany();
  await prisma.user.deleteMany();
  await prisma.package.deleteMany();
  await prisma.commissionRule.deleteMany();
  await prisma.rank.deleteMany();

  // 1. Packages
  const packagesData = [
    { name: 'Starter', amount: 100, monthlyRoiPercent: 5, description: 'Entry level package with 5% monthly trading ROI' },
    { name: 'Basic', amount: 300, monthlyRoiPercent: 6, description: 'Standard starter package with 6% monthly trading ROI' },
    { name: 'Pro', amount: 500, monthlyRoiPercent: 7, description: 'Popular growth package with 7% monthly trading ROI' },
    { name: 'Premium', amount: 1000, monthlyRoiPercent: 8, description: 'High-yield package with 8% monthly trading ROI' },
    { name: 'Elite', amount: 2000, monthlyRoiPercent: 9, description: 'Top-tier executive package with 9% monthly trading ROI' },
  ];

  const packages: Record<string, any> = {};
  for (const p of packagesData) {
    packages[p.name] = await prisma.package.create({ data: p });
  }

  // 2. Commission Rules
  const rules = [
    { key: 'DIRECT_SPONSOR_0', type: 'DIRECT_SPONSOR', level: 0, percentage: 5, label: 'Direct Sponsor Bonus (%)' },
    { key: 'GENERATION_BONUS_1', type: 'GENERATION_BONUS', level: 1, percentage: 6, label: 'Generation Level 1 (%)' },
    { key: 'GENERATION_BONUS_2', type: 'GENERATION_BONUS', level: 2, percentage: 3, label: 'Generation Level 2 (%)' },
    { key: 'GENERATION_BONUS_3', type: 'GENERATION_BONUS', level: 3, percentage: 2, label: 'Generation Level 3 (%)' },
    { key: 'GENERATION_BONUS_4', type: 'GENERATION_BONUS', level: 4, percentage: 1, label: 'Generation Level 4 (%)' },
    { key: 'GENERATION_BONUS_5', type: 'GENERATION_BONUS', level: 5, percentage: 1, label: 'Generation Level 5 (%)' },
    { key: 'GENERATION_BONUS_6', type: 'GENERATION_BONUS', level: 6, percentage: 0.5, label: 'Generation Level 6 (%)' },
    { key: 'GENERATION_BONUS_7', type: 'GENERATION_BONUS', level: 7, percentage: 0.5, label: 'Generation Level 7 (%)' },
    { key: 'GENERATION_BONUS_8', type: 'GENERATION_BONUS', level: 8, percentage: 0.4, label: 'Generation Level 8 (%)' },
    { key: 'GENERATION_BONUS_9', type: 'GENERATION_BONUS', level: 9, percentage: 0.3, label: 'Generation Level 9 (%)' },
    { key: 'GENERATION_BONUS_10', type: 'GENERATION_BONUS', level: 10, percentage: 0.3, label: 'Generation Level 10 (%)' },
    { key: 'LEVEL_ROI_1', type: 'LEVEL_ROI', level: 1, percentage: 10, label: 'ROI Level 1 (%)' },
    { key: 'LEVEL_ROI_2', type: 'LEVEL_ROI', level: 2, percentage: 5, label: 'ROI Level 2 (%)' },
    { key: 'LEVEL_ROI_3', type: 'LEVEL_ROI', level: 3, percentage: 3, label: 'ROI Level 3 (%)' },
    { key: 'LEVEL_ROI_4', type: 'LEVEL_ROI', level: 4, percentage: 1.5, label: 'ROI Level 4 (%)' },
    { key: 'LEVEL_ROI_5', type: 'LEVEL_ROI', level: 5, percentage: 1.5, label: 'ROI Level 5 (%)' },
    ...Array.from({ length: 5 }, (_, idx) => ({
      key: `LEVEL_ROI_${idx + 6}`,
      type: 'LEVEL_ROI',
      level: idx + 6,
      percentage: 0.5,
      label: `ROI Level ${idx + 6} (%)`,
    })),
    ...Array.from({ length: 5 }, (_, idx) => ({
      key: `LEVEL_ROI_${idx + 11}`,
      type: 'LEVEL_ROI',
      level: idx + 11,
      percentage: 0.3,
      label: `ROI Level ${idx + 11} (%)`,
    })),
    { key: 'BALANCE_RATIO', type: 'SYSTEM_CONFIG', level: 0, percentage: 0.6, label: 'Minimum Left/Right Balance Ratio (0.60 = 60:40)' },
    { key: 'WITHDRAWAL_FEE_PERCENT', type: 'SYSTEM_CONFIG', level: 0, percentage: 5, label: 'Withdrawal Admin Fee (%)' },
    { key: 'MIN_WITHDRAWAL', type: 'SYSTEM_CONFIG', level: 0, percentage: 10, label: 'Minimum Withdrawal ($)' },
    { key: 'WITHDRAWAL_DAY', type: 'SYSTEM_CONFIG', level: 0, percentage: 7, label: 'Allowed Withdrawal Day of Month (1-28)' },
    { key: 'ENFORCE_WITHDRAWAL_SCHEDULE', type: 'SYSTEM_CONFIG', level: 0, percentage: 1, label: 'Enforce Monthly Withdrawal Day (1 = On, 0 = Off)' },
  ];

  for (const r of rules) {
    await prisma.commissionRule.create({ data: r });
  }

  // 3. Ranks (60:40 split)
  const ranks = [
    { name: 'STAR', minTotalVolume: 5000, minSideRatio: 0.6, rewardAmount: 150, perkDescription: '', badgeColor: '#CD7F32', sortOrder: 1 },
    { name: 'MASTER', minTotalVolume: 15000, minSideRatio: 0.6, rewardAmount: 400, perkDescription: '', badgeColor: '#94A3B8', sortOrder: 2 },
    { name: 'SUPERSTAR', minTotalVolume: 35000, minSideRatio: 0.6, rewardAmount: 1000, perkDescription: 'International Trip', badgeColor: '#3B82F6', sortOrder: 3 },
    { name: 'RUBY', minTotalVolume: 100000, minSideRatio: 0.6, rewardAmount: 3000, perkDescription: 'International Trip', badgeColor: '#EF4444', sortOrder: 4 },
    { name: 'DIAMOND', minTotalVolume: 250000, minSideRatio: 0.6, rewardAmount: 5000, perkDescription: '', badgeColor: '#06B6D4', sortOrder: 5 },
    { name: 'CROWN DIAMOND', minTotalVolume: 600000, minSideRatio: 0.6, rewardAmount: 10000, perkDescription: 'SUV / Corporate Car', badgeColor: '#8B5CF6', sortOrder: 6 },
    { name: 'DYNEX KING', minTotalVolume: 1500000, minSideRatio: 0.6, rewardAmount: 50000, perkDescription: 'Dubai*', badgeColor: '#EAB308', sortOrder: 7 },
  ];
  for (const rank of ranks) {
    await prisma.rank.create({ data: rank });
  }

  // 4. Users
  const adminHash = await bcrypt.hash('admin123', 10);
  const demoHash = await bcrypt.hash('demo123', 10);

  const createUser = async (
    name: string,
    email: string,
    passwordHash: string,
    role: string,
    referralCode: string,
    sponsorId: string | null,
  ) => {
    const user = await prisma.user.create({
      data: { name, email, passwordHash, role, referralCode, sponsorId, isActive: true, kycStatus: 'VERIFIED' },
    });
    await prisma.wallet.create({ data: { userId: user.id } });
    const node = await prisma.placementNode.create({ data: { userId: user.id } });
    return { user, node };
  };

  const admin = await createUser('Admin Master', 'admin@dynex.io', adminHash, 'ADMIN', 'DYN-ADMIN-0001', null);
  const rahul = await createUser('Rahul Sharma', 'rahul@dynex.io', demoHash, 'USER', 'DYN-RAHU-1001', admin.user.id);
  const amit = await createUser('Amit Verma', 'amit@dynex.io', demoHash, 'USER', 'DYN-AMIT-1002', rahul.user.id);
  const priya = await createUser('Priya Patel', 'priya@dynex.io', demoHash, 'USER', 'DYN-PRIY-1003', rahul.user.id);
  const rohan = await createUser('Rohan Mehta', 'rohan@dynex.io', demoHash, 'USER', 'DYN-ROHA-1004', amit.user.id);
  const neha = await createUser('Neha Gupta', 'neha@dynex.io', demoHash, 'USER', 'DYN-NEHA-1005', amit.user.id);

  // Placement Tree
  await prisma.placementNode.update({ where: { id: rahul.node.id }, data: { parentId: admin.node.id, side: 'LEFT' } });
  await prisma.placementNode.update({ where: { id: amit.node.id }, data: { parentId: rahul.node.id, side: 'LEFT' } });
  await prisma.placementNode.update({ where: { id: priya.node.id }, data: { parentId: rahul.node.id, side: 'RIGHT' } });
  await prisma.placementNode.update({ where: { id: rohan.node.id }, data: { parentId: amit.node.id, side: 'LEFT' } });
  await prisma.placementNode.update({ where: { id: neha.node.id }, data: { parentId: amit.node.id, side: 'RIGHT' } });

  // Activate packages
  const activatePkg = async (userId: string, pkg: any) => {
    const up = await prisma.userPackage.create({
      data: {
        userId,
        packageId: pkg.id,
        amount: pkg.amount,
        monthlyRoiPercent: pkg.monthlyRoiPercent,
        status: 'ACTIVE',
        activatedAt: new Date(),
      },
    });
    await prisma.businessVolumeLedger.create({
      data: { userId, userPackageId: up.id, amount: pkg.amount },
    });
    return up;
  };

  await activatePkg(rahul.user.id, packages['Pro']); // $500
  await activatePkg(amit.user.id, packages['Premium']); // $1000
  await activatePkg(priya.user.id, packages['Elite']); // $2000
  await activatePkg(rohan.user.id, packages['Premium']); // $1000
  await activatePkg(neha.user.id, packages['Basic']); // $300

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

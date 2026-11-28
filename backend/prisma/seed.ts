import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const existingAdmin = await prisma.user.findUnique({
    where: { email: 'admin@dynex.io' },
  });
  if (existingAdmin) {
    // Sync Plan 4 packages, rules, policy settings, and rank perks on already-seeded DBs
    const plan4Packages: Record<string, { monthlyRoiPercent: number; description: string }> = {
      Starter: { monthlyRoiPercent: 8, description: 'Plan 4 entry package with 8% monthly ROI (~0.27%/day)' },
      Basic: { monthlyRoiPercent: 10, description: 'Plan 4 standard package with 10% monthly ROI (~0.33%/day)' },
      Pro: { monthlyRoiPercent: 12, description: 'Plan 4 growth package with 12% monthly ROI (0.40%/day)' },
      Premium: { monthlyRoiPercent: 14, description: 'Plan 4 high-yield package with 14% monthly ROI (~0.47%/day)' },
      Elite: { monthlyRoiPercent: 16, description: 'Plan 4 top-tier package with 16% monthly ROI (~0.53%/day)' },
    };
    for (const [name, info] of Object.entries(plan4Packages)) {
      await prisma.package.updateMany({ where: { name }, data: info });
    }

    const plan4Rules = [
      { key: 'DIRECT_SPONSOR_0', type: 'DIRECT_SPONSOR', level: 0, percentage: 0, label: 'Direct Sponsor Bonus (% — 0% in Plan 4)' },
      { key: 'GENERATION_BONUS_1', type: 'GENERATION_BONUS', level: 1, percentage: 5, label: 'Sales Generation Level 1 (%)' },
      { key: 'GENERATION_BONUS_2', type: 'GENERATION_BONUS', level: 2, percentage: 3, label: 'Sales Generation Level 2 (%)' },
      { key: 'GENERATION_BONUS_3', type: 'GENERATION_BONUS', level: 3, percentage: 2, label: 'Sales Generation Level 3 (%)' },
      { key: 'GENERATION_BONUS_4', type: 'GENERATION_BONUS', level: 4, percentage: 1, label: 'Sales Generation Level 4 (%)' },
      { key: 'GENERATION_BONUS_5', type: 'GENERATION_BONUS', level: 5, percentage: 0.5, label: 'Sales Generation Level 5 (%)' },
      ...Array.from({ length: 5 }, (_, idx) => ({
        key: `GENERATION_BONUS_${idx + 6}`,
        type: 'GENERATION_BONUS',
        level: idx + 6,
        percentage: 0.2,
        label: `Sales Generation Level ${idx + 6} (%)`,
      })),
      { key: 'LEVEL_ROI_1', type: 'LEVEL_ROI', level: 1, percentage: 10, label: 'ROI Generation Level 1 (%)' },
      { key: 'LEVEL_ROI_2', type: 'LEVEL_ROI', level: 2, percentage: 5, label: 'ROI Generation Level 2 (%)' },
      { key: 'LEVEL_ROI_3', type: 'LEVEL_ROI', level: 3, percentage: 3, label: 'ROI Generation Level 3 (%)' },
      { key: 'LEVEL_ROI_4', type: 'LEVEL_ROI', level: 4, percentage: 2, label: 'ROI Generation Level 4 (%)' },
      { key: 'LEVEL_ROI_5', type: 'LEVEL_ROI', level: 5, percentage: 2, label: 'ROI Generation Level 5 (%)' },
      ...Array.from({ length: 10 }, (_, idx) => ({
        key: `LEVEL_ROI_${idx + 6}`,
        type: 'LEVEL_ROI',
        level: idx + 6,
        percentage: 1,
        label: `ROI Generation Level ${idx + 6} (%)`,
      })),
    ];
    for (const r of plan4Rules) {
      await prisma.commissionRule.upsert({
        where: { key: r.key },
        update: { percentage: r.percentage, label: r.label },
        create: r,
      });
    }

    const extraRules = [
      { key: 'WITHDRAWAL_DAY', type: 'SYSTEM_CONFIG', level: 0, percentage: 7, label: 'Allowed Withdrawal Day of Month (1-28)' },
      { key: 'ENFORCE_WITHDRAWAL_SCHEDULE', type: 'SYSTEM_CONFIG', level: 0, percentage: 1, label: 'Enforce Monthly Withdrawal Day (1 = On, 0 = Off)' },
      { key: 'PASSIVE_CAP_MULTIPLIER', type: 'SYSTEM_CONFIG', level: 0, percentage: 2, label: 'Plan 4 Passive (ROI) Cap Multiplier (x)' },
      { key: 'WORKING_CAP_MULTIPLIER', type: 'SYSTEM_CONFIG', level: 0, percentage: 4, label: 'Plan 4 Working/Total Cap Multiplier (x)' },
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
    console.log('Database already seeded. Synced Plan 4 rules, packages & perks.');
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

  // 1. Packages (Plan 4: up to 16% monthly ROI)
  const packagesData = [
    { name: 'Starter', amount: 100, monthlyRoiPercent: 8, description: 'Plan 4 entry package with 8% monthly ROI (~0.27%/day)' },
    { name: 'Basic', amount: 300, monthlyRoiPercent: 10, description: 'Plan 4 standard package with 10% monthly ROI (~0.33%/day)' },
    { name: 'Pro', amount: 500, monthlyRoiPercent: 12, description: 'Plan 4 growth package with 12% monthly ROI (0.40%/day)' },
    { name: 'Premium', amount: 1000, monthlyRoiPercent: 14, description: 'Plan 4 high-yield package with 14% monthly ROI (~0.47%/day)' },
    { name: 'Elite', amount: 2000, monthlyRoiPercent: 16, description: 'Plan 4 top-tier package with 16% monthly ROI (~0.53%/day)' },
  ];

  const packages: Record<string, any> = {};
  for (const p of packagesData) {
    packages[p.name] = await prisma.package.create({ data: p });
  }

  // 2. Commission Rules (Plan 4)
  const rules = [
    { key: 'DIRECT_SPONSOR_0', type: 'DIRECT_SPONSOR', level: 0, percentage: 0, label: 'Direct Sponsor Bonus (% — 0% in Plan 4)' },
    { key: 'GENERATION_BONUS_1', type: 'GENERATION_BONUS', level: 1, percentage: 5, label: 'Sales Generation Level 1 (%)' },
    { key: 'GENERATION_BONUS_2', type: 'GENERATION_BONUS', level: 2, percentage: 3, label: 'Sales Generation Level 2 (%)' },
    { key: 'GENERATION_BONUS_3', type: 'GENERATION_BONUS', level: 3, percentage: 2, label: 'Sales Generation Level 3 (%)' },
    { key: 'GENERATION_BONUS_4', type: 'GENERATION_BONUS', level: 4, percentage: 1, label: 'Sales Generation Level 4 (%)' },
    { key: 'GENERATION_BONUS_5', type: 'GENERATION_BONUS', level: 5, percentage: 0.5, label: 'Sales Generation Level 5 (%)' },
    ...Array.from({ length: 5 }, (_, idx) => ({
      key: `GENERATION_BONUS_${idx + 6}`,
      type: 'GENERATION_BONUS',
      level: idx + 6,
      percentage: 0.2,
      label: `Sales Generation Level ${idx + 6} (%)`,
    })),
    { key: 'LEVEL_ROI_1', type: 'LEVEL_ROI', level: 1, percentage: 10, label: 'ROI Generation Level 1 (%)' },
    { key: 'LEVEL_ROI_2', type: 'LEVEL_ROI', level: 2, percentage: 5, label: 'ROI Generation Level 2 (%)' },
    { key: 'LEVEL_ROI_3', type: 'LEVEL_ROI', level: 3, percentage: 3, label: 'ROI Generation Level 3 (%)' },
    { key: 'LEVEL_ROI_4', type: 'LEVEL_ROI', level: 4, percentage: 2, label: 'ROI Generation Level 4 (%)' },
    { key: 'LEVEL_ROI_5', type: 'LEVEL_ROI', level: 5, percentage: 2, label: 'ROI Generation Level 5 (%)' },
    ...Array.from({ length: 10 }, (_, idx) => ({
      key: `LEVEL_ROI_${idx + 6}`,
      type: 'LEVEL_ROI',
      level: idx + 6,
      percentage: 1,
      label: `ROI Generation Level ${idx + 6} (%)`,
    })),
    { key: 'BALANCE_RATIO', type: 'SYSTEM_CONFIG', level: 0, percentage: 0.6, label: 'Minimum Left/Right Balance Ratio (0.60 = 60:40)' },
    { key: 'WITHDRAWAL_FEE_PERCENT', type: 'SYSTEM_CONFIG', level: 0, percentage: 5, label: 'Withdrawal Admin Fee (%)' },
    { key: 'MIN_WITHDRAWAL', type: 'SYSTEM_CONFIG', level: 0, percentage: 10, label: 'Minimum Withdrawal ($)' },
    { key: 'WITHDRAWAL_DAY', type: 'SYSTEM_CONFIG', level: 0, percentage: 7, label: 'Allowed Withdrawal Day of Month (1-28)' },
    { key: 'ENFORCE_WITHDRAWAL_SCHEDULE', type: 'SYSTEM_CONFIG', level: 0, percentage: 1, label: 'Enforce Monthly Withdrawal Day (1 = On, 0 = Off)' },
    { key: 'PASSIVE_CAP_MULTIPLIER', type: 'SYSTEM_CONFIG', level: 0, percentage: 2, label: 'Plan 4 Passive (ROI) Cap Multiplier (x)' },
    { key: 'WORKING_CAP_MULTIPLIER', type: 'SYSTEM_CONFIG', level: 0, percentage: 4, label: 'Plan 4 Working/Total Cap Multiplier (x)' },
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

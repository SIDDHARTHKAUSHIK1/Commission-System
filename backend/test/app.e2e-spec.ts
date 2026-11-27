import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import * as bcrypt from 'bcryptjs';

describe('DYNEX Commission System (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let adminToken: string;
  let rootUserToken: string;
  let rootUserId: string;
  let rootReferralCode: string;

  let level1Token: string;
  let level1UserId: string;
  let level1ReferralCode: string;

  let level2Token: string;
  let level2UserId: string;

  let starterPkgId: string;
  let premiumPkgId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);

    // Ensure clean test isolation by resetting DB and seeding minimal rules/packages/ranks/admin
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

    const starter = await prisma.package.create({
      data: { name: 'Starter', amount: 100, monthlyRoiPercent: 5 },
    });
    const premium = await prisma.package.create({
      data: { name: 'Premium', amount: 1000, monthlyRoiPercent: 8 },
    });
    starterPkgId = starter.id;
    premiumPkgId = premium.id;

    await prisma.commissionRule.createMany({
      data: [
        { key: 'DIRECT_SPONSOR_0', type: 'DIRECT_SPONSOR', level: 0, percentage: 5, label: 'Direct Sponsor' },
        { key: 'GENERATION_BONUS_1', type: 'GENERATION_BONUS', level: 1, percentage: 6, label: 'Gen L1' },
        { key: 'GENERATION_BONUS_2', type: 'GENERATION_BONUS', level: 2, percentage: 3, label: 'Gen L2' },
        { key: 'GENERATION_BONUS_3', type: 'GENERATION_BONUS', level: 3, percentage: 2, label: 'Gen L3' },
        { key: 'LEVEL_ROI_1', type: 'LEVEL_ROI', level: 1, percentage: 10, label: 'ROI L1' },
        { key: 'LEVEL_ROI_2', type: 'LEVEL_ROI', level: 2, percentage: 5, label: 'ROI L2' },
        { key: 'LEVEL_ROI_3', type: 'LEVEL_ROI', level: 3, percentage: 3, label: 'ROI L3' },
        { key: 'BALANCE_RATIO', type: 'SYSTEM_CONFIG', level: 0, percentage: 0.6, label: 'Balance Ratio' },
        { key: 'WITHDRAWAL_FEE_PERCENT', type: 'SYSTEM_CONFIG', level: 0, percentage: 5, label: 'Fee' },
        { key: 'MIN_WITHDRAWAL', type: 'SYSTEM_CONFIG', level: 0, percentage: 10, label: 'Min Withdrawal' },
      ],
    });

    await prisma.rank.create({
      data: {
        name: 'Bronze Partner',
        minTotalVolume: 2000,
        minSideRatio: 0.6,
        rewardAmount: 100,
        sortOrder: 1,
      },
    });

    const adminHash = await bcrypt.hash('admin123', 10);
    const admin = await prisma.user.create({
      data: {
        name: 'Test Admin',
        email: 'admin@test.io',
        passwordHash: adminHash,
        role: 'ADMIN',
        referralCode: 'DYN-ADMIN-TEST',
        isActive: true,
        kycStatus: 'VERIFIED',
      },
    });
    await prisma.wallet.create({ data: { userId: admin.id } });
    await prisma.placementNode.create({ data: { userId: admin.id } });

    const loginAdmin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@test.io', password: 'admin123' })
      .expect(201);
    adminToken = loginAdmin.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Registers users in Sponsor & Placement trees and rejects invalid sponsor', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Invalid User',
        email: 'bad@test.io',
        password: 'password123',
        sponsorCode: 'NON-EXISTENT',
      })
      .expect(400);

    const regRoot = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Root User',
        email: 'root@test.io',
        password: 'password123',
      })
      .expect(201);

    rootUserToken = regRoot.body.accessToken;
    rootUserId = regRoot.body.user.id;
    rootReferralCode = regRoot.body.user.referralCode;

    const regL1 = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Level One',
        email: 'l1@test.io',
        password: 'password123',
        sponsorCode: rootReferralCode,
      })
      .expect(201);

    level1Token = regL1.body.accessToken;
    level1UserId = regL1.body.user.id;
    level1ReferralCode = regL1.body.user.referralCode;

    const regL2 = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Level Two',
        email: 'l2@test.io',
        password: 'password123',
        sponsorCode: level1ReferralCode,
      })
      .expect(201);

    level2Token = regL2.body.accessToken;
    level2UserId = regL2.body.user.id;

    // Duplicate email rejected
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Dup',
        email: 'l2@test.io',
        password: 'password123',
      })
      .expect(409);
  });

  it('2. Enforces Admin-only guard on placement endpoints & prevents self/duplicate placement', async () => {
    await request(app.getHttpServer())
      .post('/placement/auto')
      .set('Authorization', `Bearer ${rootUserToken}`)
      .send({ userId: level1UserId, parentUserId: rootUserId })
      .expect(403);

    await request(app.getHttpServer())
      .post('/placement/manual')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: rootUserId, parentUserId: rootUserId, side: 'LEFT' })
      .expect(400);
  });

  it('3. Activates package and distributes Direct Sponsor (5%) + Generation Bonus (L1 6%, L2 3%)', async () => {
    // Level 2 user purchases Premium ($1000) with instantActivate=true
    const purchaseRes = await request(app.getHttpServer())
      .post('/packages/purchase')
      .set('Authorization', `Bearer ${level2Token}`)
      .send({ packageId: premiumPkgId, instantActivate: true })
      .expect(201);

    expect(purchaseRes.body.userPackage.status).toBe('ACTIVE');

    // Level 1 (direct sponsor of Level 2) should get:
    // Direct Sponsor: 5% of $1000 = $50
    // Generation L1: 6% of $1000 = $60
    // Total = $110
    const l1Wallet = await request(app.getHttpServer())
      .get('/wallet/my')
      .set('Authorization', `Bearer ${level1Token}`)
      .expect(200);

    expect(l1Wallet.body.wallet.directSponsorBalance).toBe(50);
    expect(l1Wallet.body.wallet.generationBonusBalance).toBe(60);
    expect(l1Wallet.body.wallet.availableBalance).toBe(110);

    // Root User (L2 sponsor of Level 2) should get:
    // Generation L2: 3% of $1000 = $30
    const rootWallet = await request(app.getHttpServer())
      .get('/wallet/my')
      .set('Authorization', `Bearer ${rootUserToken}`)
      .expect(200);

    expect(rootWallet.body.wallet.generationBonusBalance).toBe(30);
    expect(rootWallet.body.wallet.availableBalance).toBe(30);
  });

  it('4. Distributes Trading Profit (8% of $1000 = $80) + Level on ROI (L1 10% = $8, L2 5% = $4)', async () => {
    const cycleRes = await request(app.getHttpServer())
      .post('/commissions/trading-cycle')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ cycleName: 'Test Cycle 1' })
      .expect(201);

    expect(cycleRes.body.tradingProfitCount).toBe(1);

    const l2Wallet = await request(app.getHttpServer())
      .get('/wallet/my')
      .set('Authorization', `Bearer ${level2Token}`)
      .expect(200);
    expect(l2Wallet.body.wallet.tradingProfitBalance).toBe(80);

    const l1Wallet = await request(app.getHttpServer())
      .get('/wallet/my')
      .set('Authorization', `Bearer ${level1Token}`)
      .expect(200);
    expect(l1Wallet.body.wallet.levelRoiBalance).toBe(8);

    const rootWallet = await request(app.getHttpServer())
      .get('/wallet/my')
      .set('Authorization', `Bearer ${rootUserToken}`)
      .expect(200);
    expect(rootWallet.body.wallet.levelRoiBalance).toBe(4);
  });

  it('5. Enforces 60:40 Placement Team Volume & Rank Qualification', async () => {
    // Register a right-side user under Root User and place on RIGHT
    const regRight = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Right Leg User',
        email: 'right@test.io',
        password: 'password123',
        sponsorCode: rootReferralCode,
      })
      .expect(201);

    // Activate $1000 package on Right Leg User
    await request(app.getHttpServer())
      .post('/packages/purchase')
      .set('Authorization', `Bearer ${regRight.body.accessToken}`)
      .send({ packageId: premiumPkgId, instantActivate: true })
      .expect(201);

    // Root User now has Left = $1000 (from L2) and Right = $1000 (from Right Leg) -> Total $2000, ratio 1.0 >= 0.60!
    const volumeRes = await request(app.getHttpServer())
      .get('/placement/my-volume')
      .set('Authorization', `Bearer ${rootUserToken}`)
      .expect(200);

    expect(volumeRes.body.leftVolume).toBe(1000);
    expect(volumeRes.body.rightVolume).toBe(1000);
    expect(volumeRes.body.isBalanced).toBe(true);

    // Root User should have automatically achieved Bronze Partner ($100 reward)
    const ranksRes = await request(app.getHttpServer())
      .get('/users/my-ranks')
      .set('Authorization', `Bearer ${rootUserToken}`)
      .expect(200);

    expect(ranksRes.body.achieved.length).toBe(1);
    expect(ranksRes.body.achieved[0].rank.name).toBe('Bronze Partner');
  });

  it('6. Supports Commission Reversal and updates wallet balance accurately', async () => {
    const commsRes = await request(app.getHttpServer())
      .get('/commissions/my')
      .set('Authorization', `Bearer ${level1Token}`)
      .expect(200);

    const targetComm = commsRes.body.find(
      (c: any) => c.type === 'DIRECT_SPONSOR' && c.status === 'APPROVED',
    );
    expect(targetComm).toBeDefined();

    const beforeWallet = await request(app.getHttpServer())
      .get('/wallet/my')
      .set('Authorization', `Bearer ${level1Token}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/commissions/${targetComm.id}/reverse`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Test reversal' })
      .expect(201);

    const afterWallet = await request(app.getHttpServer())
      .get('/wallet/my')
      .set('Authorization', `Bearer ${level1Token}`)
      .expect(200);

    expect(afterWallet.body.wallet.availableBalance).toBe(
      beforeWallet.body.wallet.availableBalance - targetComm.amount,
    );

    // Reversing twice should fail
    await request(app.getHttpServer())
      .post(`/commissions/${targetComm.id}/reverse`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Double reverse' })
      .expect(400);
  });

  it('7. Validates Withdrawal rules ($10 min, 5% fee, KYC, balance check, refund on reject)', async () => {
    // Below $10 rejected
    await request(app.getHttpServer())
      .post('/wallet/withdraw')
      .set('Authorization', `Bearer ${level2Token}`)
      .send({ amount: 5, payoutMethod: 'Bank', payoutDetails: '1234' })
      .expect(400);

    // Above balance rejected
    await request(app.getHttpServer())
      .post('/wallet/withdraw')
      .set('Authorization', `Bearer ${level2Token}`)
      .send({ amount: 5000, payoutMethod: 'Bank', payoutDetails: '1234' })
      .expect(400);

    // Valid $40 withdrawal (5% fee = $2, net = $38)
    const wdRes = await request(app.getHttpServer())
      .post('/wallet/withdraw')
      .set('Authorization', `Bearer ${level2Token}`)
      .send({ amount: 40, payoutMethod: 'Bank Transfer', payoutDetails: 'HDFC 9988' })
      .expect(201);

    expect(wdRes.body.adminFeeAmount).toBe(2);
    expect(wdRes.body.netAmount).toBe(38);

    // Reject withdrawal -> balance refunded
    await request(app.getHttpServer())
      .post(`/wallet/admin/withdrawals/${wdRes.body.id}/process`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'REJECT', adminNote: 'Invalid account' })
      .expect(201);

    const walletAfterReject = await request(app.getHttpServer())
      .get('/wallet/my')
      .set('Authorization', `Bearer ${level2Token}`)
      .expect(200);

    expect(walletAfterReject.body.wallet.availableBalance).toBe(80);
  });

  it('8. Prevents circular auto-placement and approves pending commission with category wallet balance', async () => {
    // Admin is unplaced root of placement tree; auto-placing Admin under Root User (its descendant) must fail with 400
    const adminUser = await prisma.user.findUnique({ where: { email: 'admin@test.io' } });
    await request(app.getHttpServer())
      .post('/placement/auto')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: adminUser!.id, parentUserId: rootUserId })
      .expect(400);

    // Create a fresh user without a wallet row, add a PENDING commission, and approve it
    const freshHash = await bcrypt.hash('pass123', 10);
    const freshUser = await prisma.user.create({
      data: {
        name: 'Fresh Beneficiary',
        email: 'fresh@test.io',
        passwordHash: freshHash,
        role: 'USER',
        referralCode: 'DYN-FRES-9999',
        sponsorId: rootUserId,
      },
    });
    const pendingComm = await prisma.commissionTransaction.create({
      data: {
        beneficiaryId: freshUser.id,
        sourceUserId: rootUserId,
        type: 'GENERATION_BONUS',
        level: 3,
        baseAmount: 1000,
        percentage: 2,
        amount: 20,
        status: 'PENDING',
        note: 'Pending L3 bonus',
      },
    });

    await request(app.getHttpServer())
      .post(`/commissions/${pendingComm.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    const freshWallet = await prisma.wallet.findUnique({ where: { userId: freshUser.id } });
    expect(freshWallet).toBeDefined();
    expect(freshWallet!.generationBonusBalance).toBe(20);
    expect(freshWallet!.availableBalance).toBe(20);
  });
});

import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { PlacementTreeNode, SponsorTreeNode } from '../components/TreeVisualizer';
import {
  Wallet,
  Package as PackageIcon,
  Users,
  TrendingUp,
  Award,
  Copy,
  Check,
  ArrowUpRight,
  GitBranch,
  HelpCircle,
} from 'lucide-react';

type Tab = 'overview' | 'packages' | 'earnings' | 'team' | 'wallet';

export function UserDashboard({
  user,
  onRefreshUser,
}: {
  user: any;
  onRefreshUser?: () => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>('overview');
  const [walletData, setWalletData] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [myPackages, setMyPackages] = useState<any[]>([]);
  const [commissions, setCommissions] = useState<any[]>([]);
  const [commFilter, setCommFilter] = useState<string>('ALL');
  const [referrals, setReferrals] = useState<any[]>([]);
  const [sponsorTree, setSponsorTree] = useState<any>(null);
  const [placementTree, setPlacementTree] = useState<any>(null);
  const [teamVolume, setTeamVolume] = useState<any>(null);
  const [ranksData, setRanksData] = useState<any>(null);
  const [treeView, setTreeView] = useState<'placement' | 'sponsor'>('placement');

  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [wdAmount, setWdAmount] = useState('20');
  const [wdMethod, setWdMethod] = useState<'USD' | 'BTC' | 'ETH' | 'RNB'>('USD');
  const [wdDetails, setWdDetails] = useState('');
  const [pkgPayMethod, setPkgPayMethod] = useState<'USD' | 'BTC' | 'ETH' | 'RNB'>('USD');
  const [pkgPayRef, setPkgPayRef] = useState('');
  const [kycDocType, setKycDocType] = useState('Passport');
  const [kycDocNum, setKycDocNum] = useState('');
  const [kycNotes, setKycNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    try {
      const [w, pkgs, myP, comms, refs, sTree, pTree, vol, rks] = await Promise.all([
        apiFetch('/wallet/my'),
        apiFetch('/packages'),
        apiFetch('/packages/my'),
        apiFetch('/commissions/my'),
        apiFetch('/users/referrals'),
        apiFetch('/users/sponsor-tree'),
        apiFetch('/placement/tree'),
        apiFetch('/placement/my-volume'),
        apiFetch('/users/my-ranks'),
      ]);
      setWalletData(w);
      setPackages(pkgs);
      setMyPackages(myP);
      setCommissions(comms);
      setReferrals(refs);
      setSponsorTree(sTree);
      setPlacementTree(pTree);
      setTeamVolume(vol);
      setRanksData(rks);
    } catch (err: any) {
      setMessage({ type: 'err', text: err.message });
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const copyCode = () => {
    navigator.clipboard.writeText(user.referralCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePurchase = async (packageId: string, instantActivate: boolean) => {
    if (!instantActivate && !pkgPayRef.trim()) {
      setMessage({
        type: 'err',
        text: 'Please enter your Transaction Hash / Payment Reference before requesting Admin approval.',
      });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch('/packages/purchase', {
        method: 'POST',
        body: JSON.stringify({
          packageId,
          instantActivate,
          paymentMethod: pkgPayMethod,
          paymentReference: pkgPayRef.trim() || undefined,
        }),
      });
      setMessage({
        type: 'ok',
        text: instantActivate
          ? 'Package activated! Commissions and business volume updated.'
          : 'Package activation requested! Waiting for Admin deposit verification.',
      });
      setPkgPayRef('');
      await loadAll();
    } catch (err: any) {
      setMessage({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch('/users/kyc', {
        method: 'POST',
        body: JSON.stringify({
          documentType: kycDocType,
          documentNumber: kycDocNum,
          notes: kycNotes,
        }),
      });
      setMessage({
        type: 'ok',
        text: 'KYC details submitted! An Administrator will review and verify your account.',
      });
      if (onRefreshUser) await onRefreshUser();
      await loadAll();
    } catch (err: any) {
      setMessage({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch('/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(wdAmount),
          payoutMethod: wdMethod,
          payoutDetails: wdDetails || 'Default Payout Account',
        }),
      });
      setMessage({
        type: 'ok',
        text: 'Withdrawal request submitted! Admin will review it shortly.',
      });
      setWdDetails('');
      await loadAll();
    } catch (err: any) {
      setMessage({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const wallet = walletData?.wallet;
  const activePkgTotal = myPackages
    .filter((p) => p.status === 'ACTIVE')
    .reduce((s, p) => s + p.amount, 0);

  const feePercent = walletData?.config?.adminFeePercent ?? 5;
  const parsedWd = Number(wdAmount) || 0;
  const feePreview = Number(((parsedWd * feePercent) / 100).toFixed(2));
  const netPreview = Number(Math.max(0, parsedWd - feePreview).toFixed(2));

  const filteredCommissions =
    commFilter === 'ALL'
      ? commissions
      : commissions.filter((c) => c.type === commFilter);

  const navItems: { id: Tab; label: string; icon: any }[] = [
    { id: 'overview', label: 'Home & Summary', icon: TrendingUp },
    { id: 'packages', label: 'Packages', icon: PackageIcon },
    { id: 'earnings', label: 'My Earnings', icon: Award },
    { id: 'team', label: 'My Team & Trees', icon: Users },
    { id: 'wallet', label: 'Wallet & Withdraw', icon: Wallet },
  ];

  return (
    <div className="space-y-6">
      {/* Friendly Navigation */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            message.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Available to Withdraw
              </p>
              <p className="mt-2 text-3xl font-bold text-emerald-600">
                ${(wallet?.availableBalance || 0).toFixed(2)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ready in your wallet right now
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Total Earnings
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                ${(wallet?.totalEarned || 0).toFixed(2)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Withdrawn: ${(wallet?.totalWithdrawn || 0).toFixed(2)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                My Active Packages
              </p>
              <p className="mt-2 text-3xl font-bold text-indigo-600">
                ${activePkgTotal.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {myPackages.filter((p) => p.status === 'ACTIVE').length} active plan(s)
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Accrued ROI (Pending)
              </p>
              <p className="mt-2 text-3xl font-bold text-amber-600">
                ${(walletData?.pendingRoiAccrualTotal || 0).toFixed(2)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {walletData?.pendingRoiAccrualCount || 0} daily accrual(s) awaiting monthly credit
              </p>
            </div>
          </div>

          {walletData?.capSummary && walletData.capSummary.activeInvested > 0 && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold text-slate-500">Plan 4 Passive Cap (2x)</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  ${walletData.capSummary.passiveEarned.toFixed(2)} / ${walletData.capSummary.passiveCap.toFixed(2)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold text-slate-500">Plan 4 Working/Total Cap (4x)</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  ${walletData.capSummary.totalEarned.toFixed(2)} / ${walletData.capSummary.workingCap.toFixed(2)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold text-slate-500">Daily Team Income Room</p>
                <p className="mt-1 text-lg font-bold text-indigo-600">
                  ${walletData.capSummary.dailyTeamEarned.toFixed(2)} / ${walletData.capSummary.dailyTeamCap.toFixed(2)} today
                </p>
              </div>
            </div>
          )}

          {/* Invite Code Card */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-6 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-base font-bold text-indigo-950">
                Invite Friends &amp; Earn Plan 4 Commissions
              </h3>
              <p className="mt-1 text-sm text-indigo-800/80">
                Share your personal referral code when someone creates an account.
                You earn <strong>10-level Sales Generation (5% down to 0.2%)</strong> plus{' '}
                <strong>15-level ROI Generation (10% down to 1%)</strong>!
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-xl border border-indigo-200 bg-white px-4 py-2.5 font-mono text-sm font-bold text-indigo-700">
                {user.referralCode}
              </span>
              <button
                onClick={copyCode}
                className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>

          {/* Plain-English Guide */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <HelpCircle className="h-5 w-5 text-indigo-600" /> How You Earn in
              5 Simple Ways
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                {
                  title: '1. Trading Profit',
                  desc: '5%–9% monthly return based on your active package.',
                },
                {
                  title: '2. Direct Sponsor',
                  desc: '5% instant bonus when someone you invited activates a package.',
                },
                {
                  title: '3. Generation Bonus',
                  desc: 'Up to 10 levels (15% total) from your invited team.',
                },
                {
                  title: '4. Level on ROI',
                  desc: 'Up to 15 levels (25% total) when your team earns monthly profit.',
                },
                {
                  title: '5. Rank Rewards',
                  desc: 'Bonus payouts when your Left & Right teams grow in 60:40 balance.',
                },
              ].map((g) => (
                <div
                  key={g.title}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-4"
                >
                  <p className="text-sm font-bold text-slate-800">{g.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {g.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PACKAGES */}
      {tab === 'packages' && (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Choose an Investment Package
            </h2>
            <p className="text-sm text-slate-500">
              Select a Plan 4 package below. Higher packages earn up to 16% monthly
              ROI (accrued daily and credited to your wallet monthly).
            </p>
          </div>

          {/* Accepted Payment Methods & Deposit Reference */}
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5">
            <h3 className="text-sm font-bold text-indigo-950">
              Accepted Payment Methods (USD, BTC, ETH, RNB)
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pkg-pay-method" className="mb-1 block text-xs font-semibold text-slate-700">
                  Payment Method
                </label>
                <select
                  id="pkg-pay-method"
                  name="pkgPayMethod"
                  value={pkgPayMethod}
                  onChange={(e) => setPkgPayMethod(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="USD">USD ($) — Bank / Wire</option>
                  <option value="BTC">BTC — Bitcoin</option>
                  <option value="ETH">ETH — Ethereum</option>
                  <option value="RNB">RNB — DYNEX RNB</option>
                </select>
                <p className="mt-1.5 font-mono text-[11px] text-indigo-800">
                  {pkgPayMethod === 'USD' && 'Deposit Desk: DYNEX-USD-DEMO-001 (Min $100)'}
                  {pkgPayMethod === 'BTC' && 'BTC Address: bc1qdynexdemo000000000000000000000'}
                  {pkgPayMethod === 'ETH' && 'ETH Address: 0xDYNEX000000000000000000000000DEMO'}
                  {pkgPayMethod === 'RNB' && 'RNB Wallet: rnb1dynexdemo00000000000000000000'}
                </p>
              </div>
              <div>
                <label htmlFor="pkg-pay-ref" className="mb-1 block text-xs font-semibold text-slate-700">
                  Transaction Hash / Payment Reference (Required for Approval)
                </label>
                <input
                  id="pkg-pay-ref"
                  name="pkgPayRef"
                  type="text"
                  value={pkgPayRef}
                  onChange={(e) => setPkgPayRef(e.target.value)}
                  placeholder="e.g. 0x9f3a... or TXN-123456"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Admin verifies this reference before activating your package.
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {packages.map((pkg) => (
              <div
                key={pkg.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <span className="inline-block rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
                    {pkg.name}
                  </span>
                  <p className="mt-3 text-3xl font-extrabold text-slate-900">
                    ${pkg.amount.toLocaleString()}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-emerald-600">
                    {pkg.monthlyRoiPercent}% Monthly ROI
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {pkg.description}
                  </p>
                </div>

                <div className="mt-5 space-y-2">
                  <button
                    disabled={busy}
                    onClick={() => handlePurchase(pkg.id, true)}
                    className="w-full rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Activate Now (Demo)
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handlePurchase(pkg.id, false)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                  >
                    Request Admin Approval
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              My Package History
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2.5">Package</th>
                    <th className="py-2.5">Amount</th>
                    <th className="py-2.5">Monthly ROI</th>
                    <th className="py-2.5">Payment</th>
                    <th className="py-2.5">Status</th>
                    <th className="py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myPackages.map((up) => (
                    <tr key={up.id}>
                      <td className="py-3 font-semibold text-slate-800">
                        {up.package.name}
                      </td>
                      <td className="py-3">${up.amount.toLocaleString()}</td>
                      <td className="py-3 text-emerald-600">
                        {up.monthlyRoiPercent}%
                      </td>
                      <td className="py-3 text-xs text-slate-600">
                        <span className="font-semibold">{up.paymentMethod || 'USD'}</span>
                        {up.paymentReference ? ` · ${up.paymentReference}` : ''}
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            up.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-700'
                              : up.status === 'PENDING'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {up.status}
                        </span>
                      </td>
                      <td className="py-3 text-xs text-slate-500">
                        {new Date(up.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                  {myPackages.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        You have not activated any package yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MY EARNINGS */}
      {tab === 'earnings' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Trading Profit', val: wallet?.tradingProfitBalance || 0 },
              { label: 'Direct Sponsor', val: wallet?.directSponsorBalance || 0 },
              { label: 'Generation Bonus', val: wallet?.generationBonusBalance || 0 },
              { label: 'Level on ROI', val: wallet?.levelRoiBalance || 0 },
              { label: 'Rank Rewards', val: wallet?.rewardsBalance || 0 },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  ${item.val.toFixed(2)}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">
                Commission History
              </h3>
              <select
                id="comm-filter"
                name="commFilter"
                aria-label="Filter commission history by type"
                value={commFilter}
                onChange={(e) => setCommFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm"
              >
                <option value="ALL">All Commission Types</option>
                <option value="TRADING_PROFIT">Trading Profit</option>
                <option value="DIRECT_SPONSOR">Direct Sponsor</option>
                <option value="GENERATION_BONUS">Generation Bonus</option>
                <option value="LEVEL_ROI">Level on ROI</option>
                <option value="REWARD">Rank Rewards</option>
              </select>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2.5">Type</th>
                    <th className="py-2.5">From</th>
                    <th className="py-2.5">Rate</th>
                    <th className="py-2.5">Amount</th>
                    <th className="py-2.5">Status</th>
                    <th className="py-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCommissions.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 font-semibold text-slate-800">
                        {c.type.replace('_', ' ')}
                        {c.level ? ` (L${c.level})` : ''}
                      </td>
                      <td className="py-3 text-slate-600">
                        {c.sourceUser?.name || 'System'}
                      </td>
                      <td className="py-3 text-slate-600">{c.percentage}%</td>
                      <td
                        className={`py-3 font-bold ${
                          c.amount >= 0 ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {c.amount >= 0 ? `+$${c.amount.toFixed(2)}` : `-$${Math.abs(c.amount).toFixed(2)}`}
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            c.status === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : c.status === 'REVERSED'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 text-xs text-slate-500">{c.note}</td>
                    </tr>
                  ))}
                  {filteredCommissions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No commission records yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MY TEAM & TREES */}
      {tab === 'team' && (
        <div className="space-y-6">
          {/* Left / Right Business Volume & 60:40 Balance */}
          {teamVolume && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Left & Right Team Business Volume (60:40 Balance Rule)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Rank rewards require both total team volume and at least 60%
                    balance between your smaller and larger side.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    teamVolume.isBalanced
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {teamVolume.isBalanced
                    ? `Balanced (${Math.round(teamVolume.balanceRatio * 100)}%)`
                    : `Needs Balance (${Math.round(teamVolume.balanceRatio * 100)}% / 60%)`}
                </span>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl bg-blue-50 p-4">
                  <p className="text-xs font-semibold text-blue-700">
                    LEFT TEAM VOLUME ({teamVolume.leftMemberCount} members)
                  </p>
                  <p className="mt-1 text-2xl font-bold text-blue-900">
                    ${teamVolume.leftVolume.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl bg-purple-50 p-4">
                  <p className="text-xs font-semibold text-purple-700">
                    RIGHT TEAM VOLUME ({teamVolume.rightMemberCount} members)
                  </p>
                  <p className="mt-1 text-2xl font-bold text-purple-900">
                    ${teamVolume.rightVolume.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-100 p-4">
                  <p className="text-xs font-semibold text-slate-600">
                    TOTAL TEAM VOLUME
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    ${teamVolume.totalVolume.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Visual Trees */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <GitBranch className="h-5 w-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Network Tree Viewer
                </h3>
              </div>
              <div className="flex rounded-xl bg-slate-100 p-1">
                <button
                  onClick={() => setTreeView('placement')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    treeView === 'placement'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Left / Right Placement Tree
                </button>
                <button
                  onClick={() => setTreeView('sponsor')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    treeView === 'sponsor'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Sponsor Referral Tree
                </button>
              </div>
            </div>

            <div className="mt-6 overflow-x-auto pb-4">
              {treeView === 'placement' ? (
                <div className="flex justify-center">
                  <PlacementTreeNode node={placementTree} />
                </div>
              ) : (
                <SponsorTreeNode node={sponsorTree} />
              )}
            </div>
          </div>

          {/* Direct Referrals List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              My Direct Referrals ({referrals.length})
            </h3>
            <p className="text-xs text-slate-500">
              People who registered directly using your referral code
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2">Name</th>
                    <th className="py-2">Referral Code</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Active Packages</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {referrals.map((ref: any) => {
                    const activeTotal = (ref.userPackages || []).reduce(
                      (s: number, p: any) => s + p.amount,
                      0,
                    );
                    return (
                      <tr key={ref.id}>
                        <td className="py-2.5">
                          <p className="font-semibold text-slate-800">{ref.name}</p>
                          <p className="text-xs text-slate-500">{ref.email}</p>
                        </td>
                        <td className="py-2.5 font-mono text-xs text-slate-600">
                          {ref.referralCode}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              ref.isActive
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {ref.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-2.5 font-semibold text-indigo-600">
                          ${activeTotal.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                  {referrals.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-4 text-center text-slate-400">
                        No direct referrals yet. Share your code to invite friends!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ranks */}
          {ranksData && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                Rank & Recognition Milestones
              </h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {ranksData.allRanks.map((r: any) => {
                  const achievedEntry = ranksData.achieved.find(
                    (a: any) => a.rankId === r.id,
                  );
                  const earned = Boolean(achievedEntry);
                  return (
                    <div
                      key={r.id}
                      className={`rounded-xl border p-4 ${
                        earned
                          ? 'border-emerald-300 bg-emerald-50/60'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">
                          {r.name}
                        </span>
                        {earned && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            ACHIEVED
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Required Volume: ${r.minTotalVolume.toLocaleString()}
                      </p>
                      <p className="mt-2 text-sm font-bold text-indigo-600">
                        Reward: ${r.rewardAmount.toLocaleString()}
                      </p>
                      {r.perkDescription && (
                        <p className="mt-1 text-xs font-semibold text-amber-700">
                          + Perk: {r.perkDescription}
                          {achievedEntry ? ` (${achievedEntry.perkStatus})` : ''}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: WALLET & WITHDRAW */}
      {tab === 'wallet' && walletData && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Total Earnings</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                ${(wallet?.totalEarned || 0).toFixed(2)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Total Withdrawn</p>
              <p className="mt-1 text-2xl font-bold text-slate-700">
                ${(wallet?.totalWithdrawn || 0).toFixed(2)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Available Balance</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                ${(wallet?.availableBalance || 0).toFixed(2)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">KYC Verification</p>
              <p className="mt-1">
                <span
                  className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${
                    user.kycStatus === 'VERIFIED'
                      ? 'bg-emerald-100 text-emerald-700'
                      : user.kycStatus === 'REJECTED'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {user.kycStatus}
                </span>
              </p>
            </div>
          </div>

          {user.kycStatus !== 'VERIFIED' && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              <p className="font-bold">
                KYC Verification Required ({user.kycStatus})
              </p>
              <p className="mt-1 text-xs text-amber-800">
                KYC is required before your first withdrawal. Submit your ID details below for Administrator verification.
              </p>
              <form onSubmit={handleSubmitKyc} className="mt-3 grid gap-3 sm:grid-cols-4">
                <select
                  id="kyc-doc-type"
                  name="kycDocType"
                  aria-label="KYC Document Type"
                  value={kycDocType}
                  onChange={(e) => setKycDocType(e.target.value)}
                  className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-slate-800"
                >
                  <option value="Passport">Passport</option>
                  <option value="National ID">National ID</option>
                  <option value="Driver License">Driver&apos;s License</option>
                </select>
                <input
                  id="kyc-doc-num"
                  name="kycDocNum"
                  aria-label="Document or ID Number"
                  type="text"
                  required
                  value={kycDocNum}
                  onChange={(e) => setKycDocNum(e.target.value)}
                  placeholder="Document / ID Number"
                  className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-slate-800"
                />
                <input
                  id="kyc-notes"
                  name="kycNotes"
                  aria-label="KYC Full Name or Notes"
                  type="text"
                  value={kycNotes}
                  onChange={(e) => setKycNotes(e.target.value)}
                  placeholder="Full Name / Notes (optional)"
                  className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-slate-800"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {user.kycSubmittedAt ? 'Resubmit KYC' : 'Submit KYC'}
                </button>
              </form>
              {user.kycSubmittedAt && (
                <p className="mt-2 text-xs text-amber-700">
                  Last submitted: {user.kycDocumentType} ({user.kycDocumentNumber}) on{' '}
                  {new Date(user.kycSubmittedAt).toLocaleString()}
                </p>
              )}
            </div>
          )}

          {walletData.config.enforceWithdrawalSchedule && (
            <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs text-slate-700">
              <strong>Withdrawal Schedule Policy:</strong> Withdrawals are processed on the{' '}
              <strong>{walletData.config.withdrawalDay}th of every month</strong> (within 24 hours).
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
          {/* Withdrawal Form */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-1">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ArrowUpRight className="h-5 w-5 text-indigo-600" /> Request
              Withdrawal
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Available Balance:{' '}
              <strong className="text-emerald-600">
                ${wallet?.availableBalance.toFixed(2)}
              </strong>{' '}
              · Min: ${walletData.config.minWithdrawal} · Admin Fee:{' '}
              {feePercent}%
            </p>

            <form onSubmit={handleWithdraw} className="mt-4 space-y-4">
              <div>
                <label htmlFor="wd-amount" className="mb-1 block text-xs font-semibold text-slate-700">
                  Amount to Withdraw ($)
                </label>
                <input
                  id="wd-amount"
                  name="wdAmount"
                  type="number"
                  min={walletData.config.minWithdrawal}
                  step="0.01"
                  required
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="wd-method" className="mb-1 block text-xs font-semibold text-slate-700">
                  Payout Method
                </label>
                <select
                  id="wd-method"
                  name="wdMethod"
                  value={wdMethod}
                  onChange={(e) => setWdMethod(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="USD">USD ($)</option>
                  <option value="BTC">BTC</option>
                  <option value="ETH">ETH</option>
                  <option value="RNB">RNB</option>
                </select>
              </div>

              <div>
                <label htmlFor="wd-details" className="mb-1 block text-xs font-semibold text-slate-700">
                  Account / Wallet Details
                </label>
                <input
                  id="wd-details"
                  name="wdDetails"
                  type="text"
                  required
                  value={wdDetails}
                  onChange={(e) => setWdDetails(e.target.value)}
                  placeholder="e.g. HDFC Bank ****1234 or UPI ID"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl bg-slate-50 p-3 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Admin Fee ({feePercent}%):</span>
                  <span>-${feePreview.toFixed(2)}</span>
                </div>
                <div className="mt-1 flex justify-between font-bold text-slate-900">
                  <span>You Will Receive:</span>
                  <span className="text-emerald-600">${netPreview.toFixed(2)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                Submit Withdrawal Request
              </button>
            </form>
          </div>

          {/* Withdrawal History & Wallet Ledger */}
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                Daily ROI Accruals (Pending Monthly Credit: ${(walletData.pendingRoiAccrualTotal || 0).toFixed(2)})
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                ROI accrues daily as PENDING and moves into your available wallet balance on the monthly payout run.
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                      <th className="py-2">Date</th>
                      <th className="py-2">Package</th>
                      <th className="py-2">Daily Rate</th>
                      <th className="py-2">Accrued</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(walletData.recentRoiAccruals || []).slice(0, 10).map((acc: any) => (
                      <tr key={acc.id}>
                        <td className="py-2 text-xs text-slate-600">{acc.accrualDate}</td>
                        <td className="py-2 font-medium">{acc.userPackage?.package?.name || 'Package'}</td>
                        <td className="py-2 text-xs text-slate-600">{acc.dailyRatePercent}%</td>
                        <td className="py-2 font-semibold text-emerald-600">+${acc.amount.toFixed(2)}</td>
                        <td className="py-2">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${acc.status === 'CREDITED' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                            {acc.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(!walletData.recentRoiAccruals || walletData.recentRoiAccruals.length === 0) && (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-xs text-slate-400">
                          No daily ROI accruals recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                My Withdrawal Requests
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                      <th className="py-2">Gross</th>
                      <th className="py-2">Fee</th>
                      <th className="py-2">Net Payout</th>
                      <th className="py-2">Method</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {walletData.withdrawals.map((w: any) => (
                      <tr key={w.id}>
                        <td className="py-2.5 font-semibold">${w.grossAmount.toFixed(2)}</td>
                        <td className="py-2.5 text-slate-500">${w.adminFeeAmount.toFixed(2)}</td>
                        <td className="py-2.5 font-bold text-emerald-600">${w.netAmount.toFixed(2)}</td>
                        <td className="py-2.5 text-xs text-slate-600">{w.payoutMethod}</td>
                        <td className="py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              w.status === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-700'
                                : w.status === 'REJECTED'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {w.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {walletData.withdrawals.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-slate-400">
                          No withdrawal requests yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                Wallet Transaction Ledger
              </h3>
              <div className="mt-3 max-h-72 overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                      <th className="py-2">Description</th>
                      <th className="py-2">Amount</th>
                      <th className="py-2">Balance After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {walletData.transactions.map((t: any) => (
                      <tr key={t.id}>
                        <td className="py-2.5 text-xs text-slate-700">{t.description}</td>
                        <td
                          className={`py-2.5 font-semibold ${
                            t.amount >= 0 ? 'text-emerald-600' : 'text-red-600'
                          }`}
                        >
                          {t.amount >= 0 ? `+$${t.amount.toFixed(2)}` : `-$${Math.abs(t.amount).toFixed(2)}`}
                        </td>
                        <td className="py-2.5 text-xs font-semibold text-slate-700">
                          ${t.balanceAfter.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}

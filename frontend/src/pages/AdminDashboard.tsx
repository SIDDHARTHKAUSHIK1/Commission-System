import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { PlacementTreeNode, SponsorTreeNode } from '../components/TreeVisualizer';
import {
  BarChart3,
  Users,
  Package as PackageIcon,
  Wallet,
  Sliders,
  FileText,
  Play,
  Award,
  RotateCcw,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

type AdminTab =
  | 'overview'
  | 'users'
  | 'packages'
  | 'withdrawals'
  | 'commissions'
  | 'logs';

export function AdminDashboard() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [report, setReport] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [activations, setActivations] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [commissions, setCommissions] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [ranks, setRanks] = useState<any[]>([]);
  const [rankAchievements, setRankAchievements] = useState<any[]>([]);
  const [unplaced, setUnplaced] = useState<any[]>([]);
  const [walletTxs, setWalletTxs] = useState<any[]>([]);
  const [selectedTreeUser, setSelectedTreeUser] = useState<string>('');
  const [placementTree, setPlacementTree] = useState<any>(null);
  const [sponsorTree, setSponsorTree] = useState<any>(null);

  const [cycleName, setCycleName] = useState('Monthly Trading Cycle');
  const [newPkgName, setNewPkgName] = useState('');
  const [newPkgAmount, setNewPkgAmount] = useState('');
  const [newPkgRoi, setNewPkgRoi] = useState('');
  const [newRankName, setNewRankName] = useState('');
  const [newRankVol, setNewRankVol] = useState('');
  const [newRankReward, setNewRankReward] = useState('');
  const [newRankPerk, setNewRankPerk] = useState('');
  const [placeUserId, setPlaceUserId] = useState('');
  const [placeParentId, setPlaceParentId] = useState('');
  const [placeSide, setPlaceSide] = useState<'LEFT' | 'RIGHT'>('LEFT');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = async () => {
    try {
      const [rep, usr, pkgs, acts, wds, comms, rls, lgs, rks, ach, unp, wtx] = await Promise.all([
        apiFetch('/admin/report'),
        apiFetch('/users/admin/all'),
        apiFetch('/packages/admin/all'),
        apiFetch('/packages/activations'),
        apiFetch('/wallet/admin/withdrawals'),
        apiFetch('/commissions/all'),
        apiFetch('/commissions/rules'),
        apiFetch('/commissions/logs'),
        apiFetch('/admin/ranks'),
        apiFetch('/admin/rank-achievements'),
        apiFetch('/placement/unplaced'),
        apiFetch('/wallet/admin/transactions'),
      ]);
      setReport(rep);
      setUsers(usr);
      setPackages(pkgs);
      setActivations(acts);
      setWithdrawals(wds);
      setCommissions(comms);
      setRules(rls);
      setLogs(lgs);
      setRanks(rks);
      setRankAchievements(ach);
      setUnplaced(unp);
      setWalletTxs(wtx);
      if (!selectedTreeUser && usr.length > 0) {
        const firstMember = usr.find((u: any) => u.role === 'USER') || usr[0];
        setSelectedTreeUser(firstMember.id);
      }
    } catch (err: any) {
      setMessage({ type: 'err', text: err.message });
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!selectedTreeUser) return;
    Promise.all([
      apiFetch(`/placement/tree?userId=${selectedTreeUser}`),
      apiFetch(`/users/sponsor-tree?userId=${selectedTreeUser}`),
    ])
      .then(([p, s]) => {
        setPlacementTree(p);
        setSponsorTree(s);
      })
      .catch(() => {});
  }, [selectedTreeUser]);

  const runAction = async (fn: () => Promise<any>, okText: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fn();
      setMessage({ type: 'ok', text: okText });
      await loadAll();
      return res;
    } catch (err: any) {
      setMessage({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: any }[] = [
    { id: 'overview', label: 'Reports & Actions', icon: BarChart3 },
    { id: 'users', label: 'Users & Trees', icon: Users },
    { id: 'packages', label: 'Packages & Approvals', icon: PackageIcon },
    { id: 'withdrawals', label: 'Withdrawals', icon: Wallet },
    { id: 'commissions', label: 'Rules & Commissions', icon: Sliders },
    { id: 'logs', label: 'Audit Logs', icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                tab === item.id
                  ? 'bg-slate-900 text-white shadow-sm'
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

      {/* TAB 1: OVERVIEW & ACTIONS */}
      {tab === 'overview' && report && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase text-slate-400">
                Total Business Volume
              </p>
              <p className="mt-2 text-3xl font-bold text-indigo-600">
                ${report.totalBusinessVolume.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {report.activePackageCount} active packages ·{' '}
                {report.pendingActivationsCount} pending
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase text-slate-400">
                Total Commissions Paid
              </p>
              <p className="mt-2 text-3xl font-bold text-emerald-600">
                ${report.totalCommissionsPaid.toFixed(2)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Across all 5 commission types
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase text-slate-400">
                Registered Members
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {report.totalUsers}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {report.activeUsers} active accounts
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase text-slate-400">
                Pending Withdrawals
              </p>
              <p className="mt-2 text-3xl font-bold text-amber-600">
                ${report.pendingWithdrawals.amount.toFixed(2)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {report.pendingWithdrawals.count} request(s) waiting
              </p>
            </div>
          </div>

          {/* 1-Click Engine Triggers */}
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Play className="h-5 w-5 text-indigo-600" /> Run Monthly Trading
                Profit Cycle
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Plan 4: Accrue daily ROI (8%–16%/mo ÷ 30) into pending accruals + 15-level ROI Generation, or credit pending accruals to wallets.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <input
                  id="admin-cycle-name"
                  name="cycleName"
                  aria-label="Trading cycle name"
                  type="text"
                  value={cycleName}
                  onChange={(e) => setCycleName(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Cycle name"
                />
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () =>
                        apiFetch('/commissions/daily-roi-accrual', {
                          method: 'POST',
                        }),
                      'Daily ROI accrued (pending monthly credit) & 15-level ROI Generation distributed!',
                    )
                  }
                  className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Run Daily ROI Accrual
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () =>
                        apiFetch('/commissions/monthly-roi-payout', {
                          method: 'POST',
                        }),
                      'Monthly ROI Payout credited pending accruals to member wallets!',
                    )
                  }
                  className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  ROI Monthly Payout
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () =>
                        apiFetch('/commissions/trading-cycle', {
                          method: 'POST',
                          body: JSON.stringify({ cycleName }),
                        }),
                      'Direct Trading Profit cycle distributed successfully!',
                    )
                  }
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  Direct Cycle
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Award className="h-5 w-5 text-emerald-600" /> Evaluate & Award
                Rank Rewards
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Checks every member&apos;s Left/Right Placement Volume against
                the 60:40 balance rule and awards any newly qualified Rank
                bonuses.
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  runAction(
                    () =>
                      apiFetch('/commissions/evaluate-ranks', {
                        method: 'POST',
                      }),
                    'Rank reward evaluation completed!',
                  )
                }
                className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Check & Award Ranks Now
              </button>
            </div>
          </div>

          {/* Financial Report Breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Financial Report Breakdown
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(report.commissionsByType || []).map((c: any) => (
                <div key={c.type} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">
                    {c.type.replace('_', ' ')} ({c.count} payouts)
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    ${c.totalAmount.toFixed(2)}
                  </p>
                </div>
              ))}
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
                <p className="text-xs font-semibold text-emerald-700">
                  Approved Withdrawals ({report.approvedWithdrawals?.count || 0})
                </p>
                <p className="mt-1 text-xl font-bold text-emerald-900">
                  ${(report.approvedWithdrawals?.netPaid || 0).toFixed(2)} net
                </p>
                <p className="text-xs text-emerald-700">
                  Admin Fees Collected: ${(report.approvedWithdrawals?.adminFeesCollected || 0).toFixed(2)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USERS & TREES */}
      {tab === 'users' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              All Registered Users
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2">Name & Email</th>
                    <th className="py-2">Referral Code</th>
                    <th className="py-2">Sponsor</th>
                    <th className="py-2">Wallet Balance</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">KYC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3">
                        <p className="font-semibold text-slate-800">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 font-mono text-xs">{u.referralCode}</td>
                      <td className="py-3 text-xs text-slate-600">
                        {u.sponsor?.name || 'Root'}
                      </td>
                      <td className="py-3 font-semibold text-emerald-600">
                        ${(u.wallet?.availableBalance || 0).toFixed(2)}
                      </td>
                      <td className="py-3">
                        <button
                          onClick={() =>
                            runAction(
                              () =>
                                apiFetch(`/users/admin/${u.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ isActive: !u.isActive }),
                                }),
                              `Updated ${u.name}'s active status.`,
                            )
                          }
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            u.isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="py-3">
                        <select
                          id={`kyc-status-${u.id}`}
                          name={`kycStatus-${u.id}`}
                          aria-label={`KYC status for ${u.name}`}
                          value={u.kycStatus}
                          onChange={(e) =>
                            runAction(
                              () =>
                                apiFetch(`/users/admin/${u.id}/kyc`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    kycStatus: e.target.value,
                                  }),
                                }),
                              `Updated ${u.name}'s KYC status.`,
                            )
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        >
                          <option value="VERIFIED">VERIFIED</option>
                          <option value="PENDING">PENDING</option>
                          <option value="REJECTED">REJECTED</option>
                        </select>
                        {u.kycDocumentNumber && (
                          <p className="mt-1 text-[10px] text-slate-500">
                            {u.kycDocumentType}: {u.kycDocumentNumber}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">
                Inspect Member Trees
              </h3>
              <select
                id="admin-tree-user"
                name="selectedTreeUser"
                aria-label="Select member to inspect trees"
                value={selectedTreeUser}
                onChange={(e) => setSelectedTreeUser(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.referralCode})
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="overflow-x-auto rounded-xl border border-slate-100 bg-slate-50/50 p-4">
                <p className="mb-3 text-xs font-bold uppercase text-slate-500">
                  Left / Right Placement Tree
                </p>
                <PlacementTreeNode node={placementTree} />
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-100 bg-slate-50/50 p-4">
                <p className="mb-3 text-xs font-bold uppercase text-slate-500">
                  Sponsor Referral Tree
                </p>
                <SponsorTreeNode node={sponsorTree} />
              </div>
            </div>
          </div>

          {/* Placement Tree Controls */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Placement Tree Assignment ({unplaced.length} unplaced)
            </h3>
            <p className="text-xs text-slate-500">
              Assign unplaced members into the Left/Right Placement Tree (automatically or to a specific side).
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <select
                id="place-user-id"
                name="placeUserId"
                aria-label="Select member to place"
                value={placeUserId}
                onChange={(e) => setPlaceUserId(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Member to Place</option>
                {(unplaced.length > 0 ? unplaced.map((u: any) => u.user) : users.filter((u) => u.role === 'USER')).map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.referralCode})
                  </option>
                ))}
              </select>
              <select
                id="place-parent-id"
                name="placeParentId"
                aria-label="Select parent node"
                value={placeParentId}
                onChange={(e) => setPlaceParentId(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Parent Node</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.referralCode})
                  </option>
                ))}
              </select>
              <select
                id="place-side"
                name="placeSide"
                aria-label="Select placement side"
                value={placeSide}
                onChange={(e) => setPlaceSide(e.target.value as 'LEFT' | 'RIGHT')}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="LEFT">LEFT Side</option>
                <option value="RIGHT">RIGHT Side</option>
              </select>
              <div className="flex gap-2">
                <button
                  disabled={busy || !placeUserId || !placeParentId}
                  onClick={() =>
                    runAction(
                      () =>
                        apiFetch('/placement/manual', {
                          method: 'POST',
                          body: JSON.stringify({
                            userId: placeUserId,
                            parentUserId: placeParentId,
                            side: placeSide,
                          }),
                        }),
                      'Member placed manually!',
                    )
                  }
                  className="flex-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Manual Place
                </button>
                <button
                  disabled={busy || !placeUserId || !placeParentId}
                  onClick={() =>
                    runAction(
                      () =>
                        apiFetch('/placement/auto', {
                          method: 'POST',
                          body: JSON.stringify({
                            userId: placeUserId,
                            parentUserId: placeParentId,
                          }),
                        }),
                      'Member auto-placed in first open position!',
                    )
                  }
                  className="flex-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  Auto Place
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PACKAGES & APPROVALS */}
      {tab === 'packages' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Package Activation Requests
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2">Member</th>
                    <th className="py-2">Package</th>
                    <th className="py-2">Amount</th>
                    <th className="py-2">Payment & Ref</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activations.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 font-semibold">{a.user.name}</td>
                      <td className="py-3">{a.package.name}</td>
                      <td className="py-3">${a.amount.toLocaleString()}</td>
                      <td className="py-3 text-xs text-slate-600">
                        <span className="font-semibold">{a.paymentMethod || 'USD'}</span>
                        {a.paymentReference ? ` · ${a.paymentReference}` : ''}
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            a.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td className="py-3">
                        {a.status === 'PENDING' && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  apiFetch(
                                    `/packages/activations/${a.id}/approve`,
                                    { method: 'POST' },
                                  ),
                                `Activated ${a.user.name}'s ${a.package.name} package & distributed commissions!`,
                              )
                            }
                            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Approve & Activate
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Configure Investment Packages
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {packages.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <p className="font-bold text-slate-900">{p.name}</p>
                  <p className="text-lg font-extrabold text-indigo-600">
                    ${p.amount}
                  </p>
                  <label htmlFor={`pkg-roi-${p.id}`} className="mt-2 block text-xs text-slate-500">
                    Monthly ROI (%)
                  </label>
                  <input
                    id={`pkg-roi-${p.id}`}
                    name={`pkgRoi-${p.id}`}
                    type="number"
                    step="0.5"
                    defaultValue={p.monthlyRoiPercent}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (val !== p.monthlyRoiPercent && val > 0) {
                        runAction(
                          () =>
                            apiFetch(`/packages/${p.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ monthlyRoiPercent: val }),
                            }),
                          `Updated ${p.name} ROI to ${val}%`,
                        );
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                  />
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  () =>
                    apiFetch('/packages', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: newPkgName,
                        amount: Number(newPkgAmount),
                        monthlyRoiPercent: Number(newPkgRoi),
                      }),
                    }),
                  `Created new package "${newPkgName}"!`,
                ).then(() => {
                  setNewPkgName('');
                  setNewPkgAmount('');
                  setNewPkgRoi('');
                });
              }}
              className="mt-6 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-4"
            >
              <input
                id="new-pkg-name"
                name="newPkgName"
                aria-label="New Package Name"
                type="text"
                required
                placeholder="New Package Name"
                value={newPkgName}
                onChange={(e) => setNewPkgName(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                id="new-pkg-amount"
                name="newPkgAmount"
                aria-label="New Package Amount ($)"
                type="number"
                required
                min="1"
                placeholder="Amount ($)"
                value={newPkgAmount}
                onChange={(e) => setNewPkgAmount(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                id="new-pkg-roi"
                name="newPkgRoi"
                aria-label="New Package Monthly ROI (%)"
                type="number"
                required
                min="0.1"
                step="0.1"
                placeholder="Monthly ROI (%)"
                value={newPkgRoi}
                onChange={(e) => setNewPkgRoi(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                + Add Package
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: WITHDRAWALS */}
      {tab === 'withdrawals' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-900">
            Manage Withdrawal Requests
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                  <th className="py-2">Member</th>
                  <th className="py-2">Gross</th>
                  <th className="py-2">Fee (5%)</th>
                  <th className="py-2">Net Payout</th>
                  <th className="py-2">Details</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td className="py-3 font-semibold">{w.user.name}</td>
                    <td className="py-3">${w.grossAmount.toFixed(2)}</td>
                    <td className="py-3 text-slate-500">${w.adminFeeAmount.toFixed(2)}</td>
                    <td className="py-3 font-bold text-emerald-600">${w.netAmount.toFixed(2)}</td>
                    <td className="py-3 text-xs text-slate-600">
                      {w.payoutMethod}: {w.payoutDetails}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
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
                    <td className="py-3">
                      {w.status === 'PENDING' && (
                        <div className="flex gap-2">
                          <button
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  apiFetch(
                                    `/wallet/admin/withdrawals/${w.id}/process`,
                                    {
                                      method: 'POST',
                                      body: JSON.stringify({ action: 'APPROVE' }),
                                    },
                                  ),
                                'Withdrawal approved!',
                              )
                            }
                            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  apiFetch(
                                    `/wallet/admin/withdrawals/${w.id}/process`,
                                    {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        action: 'REJECT',
                                        adminNote: 'Rejected by Admin',
                                      }),
                                    },
                                  ),
                                'Withdrawal rejected and funds returned to user wallet.',
                              )
                            }
                            className="flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {withdrawals.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">
                      No withdrawal requests yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: COMMISSION RULES & HISTORY */}
      {tab === 'commissions' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">
                Configurable Commission Rules (Edit & Click Outside to Save)
              </h3>
              {(() => {
                const enforceRule = rules.find((r) => r.key === 'ENFORCE_WITHDRAWAL_SCHEDULE');
                const dayRule = rules.find((r) => r.key === 'WITHDRAWAL_DAY');
                if (!enforceRule) return null;
                const isEnforced = enforceRule.percentage >= 1;
                return (
                  <button
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () =>
                          apiFetch(`/commissions/rules/${enforceRule.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ percentage: isEnforced ? 0 : 1 }),
                          }),
                        `Withdrawal day (${dayRule?.percentage ?? 7}th of month) enforcement ${isEnforced ? 'OVERRIDDEN for testing' : 'ENABLED'}.`,
                      )
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      isEnforced
                        ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                        : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                    }`}
                  >
                    {isEnforced
                      ? `Day-${dayRule?.percentage ?? 7} Withdrawal Lock: ON (Click to Override)`
                      : 'Day-7 Withdrawal Lock: OFF (Testing Override Active)'}
                  </button>
                );
              })()}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-200 p-3"
                >
                  <label htmlFor={`rule-${r.id}`} className="block text-xs font-semibold text-slate-700">
                    {r.label}
                  </label>
                  <input
                    id={`rule-${r.id}`}
                    name={`rule-${r.key}`}
                    type="number"
                    step="0.05"
                    defaultValue={r.percentage}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (val !== r.percentage && val >= 0) {
                        runAction(
                          () =>
                            apiFetch(`/commissions/rules/${r.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ percentage: val }),
                            }),
                          `Updated "${r.label}" to ${val}`,
                        );
                      }
                    }}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-semibold"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Generated Commissions (Approve or Reverse)
            </h3>
            <div className="mt-4 max-h-96 overflow-y-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2">Beneficiary</th>
                    <th className="py-2">Type</th>
                    <th className="py-2">Amount</th>
                    <th className="py-2">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commissions.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 font-semibold">
                        {c.beneficiary?.name}
                      </td>
                      <td className="py-2.5 text-xs">
                        {c.type} {c.level ? `(L${c.level})` : ''}
                      </td>
                      <td
                        className={`py-2.5 font-bold ${
                          c.amount >= 0 ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        ${c.amount.toFixed(2)}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            c.status === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-2.5">
                        {c.status === 'PENDING' && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  apiFetch(`/commissions/${c.id}/approve`, {
                                    method: 'POST',
                                  }),
                                'Commission approved and credited to wallet!',
                              )
                            }
                            className="mr-2 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Approve
                          </button>
                        )}
                        {c.status === 'APPROVED' && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  apiFetch(`/commissions/${c.id}/reverse`, {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      reason: 'Admin manual reversal',
                                    }),
                                  }),
                                'Commission reversed and deducted from wallet!',
                              )
                            }
                            className="flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            <RotateCcw className="h-3 w-3" /> Reverse
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Manage Ranks & Recognition Rewards
            </h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ranks.map((rk) => (
                <div key={rk.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{rk.name}</span>
                    <button
                      onClick={() =>
                        runAction(
                          () =>
                            apiFetch(`/admin/ranks/${rk.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ isActive: !rk.isActive }),
                            }),
                          `Updated rank "${rk.name}"`,
                        )
                      }
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        rk.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {rk.isActive ? 'ACTIVE' : 'OFF'}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Min Volume: ${rk.minTotalVolume.toLocaleString()} ({Math.round(rk.minSideRatio * 100)}% ratio)
                  </p>
                  <p className="mt-1 text-sm font-bold text-indigo-600">
                    Reward: ${rk.rewardAmount.toLocaleString()}
                  </p>
                  {rk.perkDescription && (
                    <p className="mt-0.5 text-xs font-semibold text-amber-700">
                      + Perk: {rk.perkDescription}
                    </p>
                  )}
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  () =>
                    apiFetch('/admin/ranks', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: newRankName,
                        minTotalVolume: Number(newRankVol),
                        minSideRatio: 0.6,
                        rewardAmount: Number(newRankReward),
                        perkDescription: newRankPerk.trim() || undefined,
                        sortOrder: ranks.length + 1,
                      }),
                    }),
                  `Created rank "${newRankName}"!`,
                ).then(() => {
                  setNewRankName('');
                  setNewRankVol('');
                  setNewRankReward('');
                  setNewRankPerk('');
                });
              }}
              className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-5"
            >
              <input
                id="new-rank-name"
                name="newRankName"
                aria-label="Rank Name"
                type="text"
                required
                placeholder="Rank Name"
                value={newRankName}
                onChange={(e) => setNewRankName(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                id="new-rank-vol"
                name="newRankVol"
                aria-label="Min Total Volume ($)"
                type="number"
                required
                min="1"
                placeholder="Min Total Volume ($)"
                value={newRankVol}
                onChange={(e) => setNewRankVol(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                id="new-rank-reward"
                name="newRankReward"
                aria-label="Reward Amount ($)"
                type="number"
                required
                min="0"
                placeholder="Reward Amount ($)"
                value={newRankReward}
                onChange={(e) => setNewRankReward(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                id="new-rank-perk"
                name="newRankPerk"
                aria-label="Non-Cash Perk (optional)"
                type="text"
                placeholder="Non-Cash Perk (optional)"
                value={newRankPerk}
                onChange={(e) => setNewRankPerk(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                + Add Rank
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Rank Achievements &amp; Non-Cash Perk Fulfillment
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2">Member</th>
                    <th className="py-2">Rank</th>
                    <th className="py-2">Cash Reward</th>
                    <th className="py-2">Non-Cash Perk</th>
                    <th className="py-2">Perk Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rankAchievements.map((ach) => (
                    <tr key={ach.id}>
                      <td className="py-3 font-semibold">{ach.user.name}</td>
                      <td className="py-3">{ach.rank.name}</td>
                      <td className="py-3 text-emerald-600 font-semibold">
                        ${ach.rewardPaid.toLocaleString()}
                      </td>
                      <td className="py-3 text-xs text-slate-700">
                        {ach.rank.perkDescription || '—'}
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            ach.perkStatus === 'FULFILLED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : ach.perkStatus === 'PENDING'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {ach.perkStatus}
                        </span>
                      </td>
                      <td className="py-3">
                        {ach.perkStatus === 'PENDING' && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  apiFetch(`/admin/user-ranks/${ach.id}/perk`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ perkStatus: 'FULFILLED' }),
                                  }),
                                `Marked ${ach.rank.perkDescription} for ${ach.user.name} as FULFILLED.`,
                              )
                            }
                            className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            Mark Fulfilled
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {rankAchievements.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No rank achievements recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: AUDIT LOGS & WALLET TRANSACTIONS */}
      {tab === 'logs' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              All Wallet Transactions Ledger
            </h3>
            <div className="mt-4 max-h-80 overflow-y-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2">User</th>
                    <th className="py-2">Category</th>
                    <th className="py-2">Amount</th>
                    <th className="py-2">Balance After</th>
                    <th className="py-2">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {walletTxs.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2 font-semibold">{t.user?.name}</td>
                      <td className="py-2 text-xs text-slate-600">{t.category}</td>
                      <td className={`py-2 font-bold ${t.amount >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {t.amount >= 0 ? `+$${t.amount.toFixed(2)}` : `-$${Math.abs(t.amount).toFixed(2)}`}
                      </td>
                      <td className="py-2 text-xs font-semibold">${t.balanceAfter.toFixed(2)}</td>
                      <td className="py-2 text-xs text-slate-500">{t.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Commission Calculation & System Audit Logs
            </h3>
          <div className="mt-4 space-y-2">
            {logs.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs"
              >
                <div>
                  <span className="mr-2 rounded bg-slate-200 px-2 py-0.5 font-mono font-bold text-slate-800">
                    {l.action}
                  </span>
                  <span className="text-slate-700">{l.details}</span>
                </div>
                <span className="text-slate-400">
                  {new Date(l.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
            {logs.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-400">
                No audit logs recorded yet.
              </p>
            )}
          </div>
          </div>
        </div>
      )}
    </div>
  );
}

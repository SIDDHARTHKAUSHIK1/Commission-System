import React from 'react';
import { User, Users } from 'lucide-react';

export function PlacementTreeNode({ node, label }: { node: any; label?: string }) {
  if (!node) {
    return (
      <div className="flex flex-col items-center">
        {label && (
          <span className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {label}
          </span>
        )}
        <div className="w-36 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-3 text-center text-xs text-slate-400">
          Open Position
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      {label && (
        <span
          className={`mb-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
            label === 'LEFT'
              ? 'bg-blue-100 text-blue-700'
              : 'bg-purple-100 text-purple-700'
          }`}
        >
          {label}
        </span>
      )}
      <div
        className={`w-44 rounded-xl border bg-white p-3 shadow-sm transition ${
          node.isActive ? 'border-slate-200' : 'border-red-200 bg-red-50/40'
        }`}
      >
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <User className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-800">
              {node.name}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {node.referralCode}
            </p>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
          <span className="text-slate-500">Own Vol:</span>
          <span className="font-semibold text-emerald-600">
            ${(node.ownVolume || 0).toLocaleString()}
          </span>
        </div>
      </div>

      {(node.left || node.right) && (
        <div className="mt-4 flex gap-6 border-t border-slate-200 pt-4">
          <PlacementTreeNode node={node.left} label="LEFT" />
          <PlacementTreeNode node={node.right} label="RIGHT" />
        </div>
      )}
    </div>
  );
}

export function SponsorTreeNode({ node }: { node: any }) {
  if (!node) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-800">{node.name}</p>
            <p className="text-xs text-slate-500">
              Code: {node.referralCode} · Direct Invites: {node.directCount}
            </p>
          </div>
        </div>
        <div className="text-right">
          <span className="inline-block rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            Active Pkg: ${(node.activePackageTotal || 0).toLocaleString()}
          </span>
        </div>
      </div>

      {node.children && node.children.length > 0 && (
        <div className="mt-3 space-y-2 border-l-2 border-indigo-100 pl-4">
          {node.children.map((child: any) => (
            <SponsorTreeNode key={child.id} node={child} />
          ))}
        </div>
      )}
    </div>
  );
}

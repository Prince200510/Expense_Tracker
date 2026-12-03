import React from 'react';

const BAR_HEIGHTS = [42, 68, 54, 82, 61, 74];

const DashboardSkeleton = () => {
  return (
    <>
      {/* DESKTOP SKELETON */}
      <div className="hidden md:block w-full max-w-[1440px] mx-auto px-8 py-7 space-y-6">
        {/* Header Skeleton */}
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-36 rounded-lg skeleton-shimmer" />
            <div className="h-4 w-72 rounded-md skeleton-shimmer" />
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-40 rounded-xl skeleton-shimmer" />
            <div className="h-10 w-24 rounded-xl skeleton-shimmer" />
          </div>
        </div>

        {/* 4 Equal KPI Card Skeletons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`bg-white dark:bg-[#11151E] rounded-2xl border p-5 min-h-[164px] flex flex-col justify-between shadow-sm dark:shadow-none ${
                idx === 0 ? 'border-amber-400/40 dark:border-amber-400/20' : 'border-slate-200/80 dark:border-white/[0.07]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl skeleton-shimmer" />
                  <div className="h-3.5 w-24 rounded skeleton-shimmer" />
                </div>
                <div className="h-6 w-14 rounded-lg skeleton-shimmer" />
              </div>
              <div className="my-3 space-y-2.5">
                <div className="h-8 w-32 rounded-lg skeleton-shimmer" />
                {idx === 3 && <div className="h-1.5 w-full rounded-full skeleton-shimmer" />}
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/[0.06]">
                <div className="h-3 w-20 rounded skeleton-shimmer" />
                <div className="h-3 w-16 rounded skeleton-shimmer" />
              </div>
            </div>
          ))}
        </div>

        {/* Analytics Bento Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Cash Flow Chart Skeleton */}
          <div className="lg:col-span-8 bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] p-6 shadow-sm dark:shadow-none">
            <div className="flex items-center justify-between mb-6">
              <div className="space-y-2">
                <div className="h-5 w-36 rounded-md skeleton-shimmer" />
                <div className="h-3.5 w-48 rounded skeleton-shimmer" />
              </div>
              <div className="h-9 w-56 rounded-xl skeleton-shimmer" />
            </div>
            <div className="h-56 flex items-end justify-between gap-4 pt-6 pb-3 border-b border-slate-100 dark:border-white/[0.06]">
              {BAR_HEIGHTS.map((h, i) => (
                <div key={i} className="flex-1 flex items-end justify-center gap-2 h-full max-w-[52px]">
                  <div className="flex-1 rounded-t-md skeleton-shimmer" style={{ height: `${h}%` }} />
                  <div className="flex-1 rounded-t-md skeleton-shimmer" style={{ height: `${Math.max(h - 18, 22)}%` }} />
                </div>
              ))}
            </div>
            <div className="flex justify-between pt-3">
              {BAR_HEIGHTS.map((_, i) => (
                <div key={i} className="h-3 w-8 rounded skeleton-shimmer mx-auto" />
              ))}
            </div>
          </div>

          {/* Top Spending Donut Skeleton */}
          <div className="lg:col-span-4 bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] p-6 flex flex-col justify-between shadow-sm dark:shadow-none">
            <div className="flex items-center justify-between">
              <div className="space-y-1.5">
                <div className="h-5 w-28 rounded-md skeleton-shimmer" />
                <div className="h-3 w-24 rounded skeleton-shimmer" />
              </div>
              <div className="h-6 w-16 rounded-lg skeleton-shimmer" />
            </div>
            <div className="flex items-center justify-center my-5">
              <div className="w-36 h-36 rounded-full border-[14px] border-slate-100 dark:border-white/[0.05] flex items-center justify-center">
                <div className="space-y-1.5 flex flex-col items-center">
                  <div className="h-2.5 w-10 rounded skeleton-shimmer" />
                  <div className="h-4 w-16 rounded skeleton-shimmer" />
                </div>
              </div>
            </div>
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full skeleton-shimmer" />
                    <div className="h-3.5 w-24 rounded skeleton-shimmer" />
                  </div>
                  <div className="h-3.5 w-16 rounded skeleton-shimmer" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Transactions Skeleton */}
        <div className="bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] p-6 shadow-sm dark:shadow-none">
          <div className="flex items-center justify-between mb-5">
            <div className="space-y-1.5">
              <div className="h-5 w-40 rounded-md skeleton-shimmer" />
              <div className="h-3 w-48 rounded skeleton-shimmer" />
            </div>
            <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
          </div>
          <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl skeleton-shimmer shrink-0" />
                  <div className="space-y-2">
                    <div className="h-4 w-36 rounded skeleton-shimmer" />
                    <div className="h-3 w-24 rounded skeleton-shimmer" />
                  </div>
                </div>
                <div className="flex items-center gap-5">
                  <div className="hidden sm:block h-6 w-20 rounded-lg skeleton-shimmer" />
                  <div className="h-4 w-20 rounded skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MOBILE SKELETON */}
      <div className="md:hidden flex flex-col w-full min-h-screen bg-[#F4F6FA] dark:bg-[#090B10] px-4 pt-4 pb-28 space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-9 w-36 rounded-xl skeleton-shimmer" />
          <div className="h-9 w-20 rounded-xl skeleton-shimmer" />
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#11151E] border border-amber-400/40 dark:border-amber-400/20 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-8 w-32 rounded-xl skeleton-shimmer" />
            <div className="flex gap-1.5">
              <div className="w-8 h-8 rounded-lg skeleton-shimmer" />
              <div className="w-8 h-8 rounded-lg skeleton-shimmer" />
            </div>
          </div>
          <div className="h-9 w-40 rounded-lg skeleton-shimmer" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 rounded-2xl bg-white dark:bg-[#11151E] border border-slate-200/80 dark:border-white/[0.07] p-4 space-y-3">
            <div className="h-3.5 w-16 rounded skeleton-shimmer" />
            <div className="h-6 w-24 rounded skeleton-shimmer" />
          </div>
          <div className="h-24 rounded-2xl bg-white dark:bg-[#11151E] border border-slate-200/80 dark:border-white/[0.07] p-4 space-y-3">
            <div className="h-3.5 w-16 rounded skeleton-shimmer" />
            <div className="h-6 w-24 rounded skeleton-shimmer" />
          </div>
        </div>

        <div className="h-24 rounded-2xl bg-white dark:bg-[#11151E] border border-slate-200/80 dark:border-white/[0.07] p-4 space-y-3">
          <div className="flex justify-between">
            <div className="h-4 w-28 rounded skeleton-shimmer" />
            <div className="h-7 w-16 rounded-lg skeleton-shimmer" />
          </div>
          <div className="h-1.5 w-full rounded-full skeleton-shimmer" />
        </div>

        <div className="space-y-2.5 pt-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="p-3.5 bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl skeleton-shimmer" />
                <div className="space-y-1.5">
                  <div className="h-4 w-28 rounded skeleton-shimmer" />
                  <div className="h-3 w-20 rounded skeleton-shimmer" />
                </div>
              </div>
              <div className="h-4 w-16 rounded skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

export default DashboardSkeleton;

import React from 'react';

const BAR_HEIGHTS = [38, 62, 48, 76, 55, 68];

const SURFACE =
  'bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm dark:shadow-none';

const DashboardSkeleton = () => {
  return (
    <>
      {/* DESKTOP SKELETON */}
      <div className="hidden md:block w-full max-w-[1360px] mx-auto px-7 py-5 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-7 w-28 rounded-lg skeleton-shimmer" />
            <div className="h-4 w-32 rounded skeleton-shimmer" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-36 rounded-xl skeleton-shimmer" />
            <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
          </div>
        </div>

        {/* Single Compact Financial Summary Skeleton */}
        <div className={`${SURFACE} p-5 space-y-4`}>
          <div className="grid grid-cols-2 gap-6 pb-4 border-b border-slate-100 dark:border-white/[0.07]">
            <div className="space-y-2.5">
              <div className="h-4 w-28 rounded skeleton-shimmer" />
              <div className="h-9 w-44 rounded-lg skeleton-shimmer" />
              <div className="h-3.5 w-56 rounded skeleton-shimmer" />
            </div>
            <div className="space-y-2.5 md:pl-6 md:border-l md:border-slate-100 md:dark:border-white/[0.07]">
              <div className="h-4 w-32 rounded skeleton-shimmer" />
              <div className="h-9 w-44 rounded-lg skeleton-shimmer" />
              <div className="h-2 w-full rounded-full skeleton-shimmer" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-6">
            <div className="h-6 w-48 rounded skeleton-shimmer" />
            <div className="h-6 w-56 rounded skeleton-shimmer" />
          </div>
        </div>

        {/* Two-Column Workspace: 2/3 Recent Activity | 1/3 Budget Pace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className={`lg:col-span-8 ${SURFACE} p-5 space-y-4`}>
            <div className="flex items-center justify-between">
              <div className="h-5 w-32 rounded skeleton-shimmer" />
              <div className="h-4 w-16 rounded skeleton-shimmer" />
            </div>
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full skeleton-shimmer shrink-0" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-40 rounded skeleton-shimmer" />
                    <div className="h-3 w-52 rounded skeleton-shimmer" />
                  </div>
                </div>
                <div className="h-5 w-20 rounded skeleton-shimmer" />
              </div>
            ))}
          </div>

          <div className={`lg:col-span-4 ${SURFACE} p-5 space-y-4`}>
            <div className="flex items-center justify-between">
              <div className="h-5 w-28 rounded skeleton-shimmer" />
              <div className="h-4 w-16 rounded skeleton-shimmer" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="h-20 rounded-xl skeleton-shimmer" />
              <div className="h-20 rounded-xl skeleton-shimmer" />
            </div>
            <div className="space-y-3 pt-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-1.5">
                  <div className="h-3.5 w-full rounded skeleton-shimmer" />
                  <div className="h-1.5 w-full rounded-full skeleton-shimmer" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Compact Trend Chart Skeleton */}
        <div className={`${SURFACE} p-5`}>
          <div className="flex items-center justify-between mb-4">
            <div className="h-5 w-32 rounded skeleton-shimmer" />
            <div className="h-8 w-52 rounded-xl skeleton-shimmer" />
          </div>
          <div className="h-36 flex items-end justify-between gap-4 pt-4">
            {BAR_HEIGHTS.map((h, i) => (
              <div key={i} className="flex-1 flex items-end justify-center gap-1.5 h-full max-w-[44px]">
                <div className="flex-1 rounded-t-md skeleton-shimmer" style={{ height: `${h}%` }} />
                <div className="flex-1 rounded-t-md skeleton-shimmer" style={{ height: `${Math.max(h - 18, 22)}%` }} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MOBILE SKELETON */}
      <div className="md:hidden flex flex-col w-full min-h-screen bg-[#F4F6FA] dark:bg-[#090B10] px-4 pt-4 pb-28 space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-6 w-36 rounded skeleton-shimmer" />
          <div className="h-9 w-28 rounded-xl skeleton-shimmer" />
        </div>
        <div className={`${SURFACE} p-4 space-y-3`}>
          <div className="h-7 w-36 rounded skeleton-shimmer" />
          <div className="h-7 w-36 rounded skeleton-shimmer" />
          <div className="h-2 w-full rounded-full skeleton-shimmer" />
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="h-10 rounded skeleton-shimmer" />
            <div className="h-10 rounded skeleton-shimmer" />
          </div>
        </div>
        <div className={`${SURFACE} p-4 space-y-3`}>
          <div className="h-4 w-28 rounded skeleton-shimmer" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full skeleton-shimmer" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-32 rounded skeleton-shimmer" />
                  <div className="h-3 w-40 rounded skeleton-shimmer" />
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

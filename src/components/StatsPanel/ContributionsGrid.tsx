import { useState, useMemo } from "react";
import { DailyStats } from "../../stores/statsStore";

interface ContributionsGridProps {
  statsHistory: DailyStats[];
  dailyGoal: number;
  gridMode: "january" | "rolling";
}

interface DayCell {
  date: string;
  stats: DailyStats | null;
}

export function ContributionsGrid({
  statsHistory,
  dailyGoal,
  gridMode,
}: ContributionsGridProps) {
  const [tooltip, setTooltip] = useState<{
    date: string;
    words: number;
    goal: number;
    x: number;
    y: number;
  } | null>(null);

  // Build grid based on mode
  const weeks = useMemo(() => {
    const statsMap = new Map(statsHistory.map((s) => [s.date, s]));
    const today = new Date();
    const result: DayCell[][] = [];

    let startDate: Date;

    if (gridMode === "january") {
      // Start from January 1st of current year
      startDate = new Date(today.getFullYear(), 0, 1);
      // Align to Sunday (start of week)
      startDate.setDate(startDate.getDate() - startDate.getDay());
    } else {
      // Rolling year: Go back ~52 weeks
      startDate = new Date(today);
      startDate.setDate(startDate.getDate() - 364);
      // Align to Sunday (start of week)
      startDate.setDate(startDate.getDate() - startDate.getDay());
    }

    let currentWeek: DayCell[] = [];

    for (let d = new Date(startDate); d <= today; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split("T")[0];
      currentWeek.push({
        date: dateStr,
        stats: statsMap.get(dateStr) ?? null,
      });

      if (currentWeek.length === 7) {
        result.push(currentWeek);
        currentWeek = [];
      }
    }

    // Push final partial week
    if (currentWeek.length > 0) {
      result.push(currentWeek);
    }

    return result;
  }, [statsHistory, gridMode]);

  const getCellColor = (stats: DailyStats | null): string => {
    if (!stats || stats.words_written === 0) {
      return "bg-neutral-700/50";
    }

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    const goal = stats.goal ?? dailyGoal;
    const percentage = (stats.words_written / goal) * 100;

    if (percentage < 100) return "bg-green-900/70";
    if (percentage <= 100) return "bg-green-600";
    return "bg-green-400";
  };

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr + "T00:00:00");
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleMouseEnter = (
    e: React.MouseEvent<HTMLDivElement>,
    day: DayCell,
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      date: day.date,
      words: day.stats?.words_written ?? 0,
      goal: day.stats?.goal ?? dailyGoal,
      x: rect.left + rect.width / 2,
      y: rect.top,
    });
  };

  return (
    <div className="relative">
      <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">
        Writing Activity
      </h3>

      <div className="overflow-x-auto scrollbar-thin pb-1">
        <div className="inline-flex gap-[2px]">
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="flex flex-col gap-[2px]">
              {week.map((day) => (
                <div
                  key={day.date}
                  className={`w-[10px] h-[10px] rounded-sm ${getCellColor(day.stats)} cursor-default transition-colors`}
                  onMouseEnter={(e) => {
                    handleMouseEnter(e, day);
                  }}
                  onMouseLeave={() => {
                    setTooltip(null);
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-end gap-1 mt-2 text-[10px] text-neutral-500">
        <span>Less</span>
        <div className="w-[10px] h-[10px] rounded-sm bg-neutral-700/50" />
        <div className="w-[10px] h-[10px] rounded-sm bg-green-900/70" />
        <div className="w-[10px] h-[10px] rounded-sm bg-green-600" />
        <div className="w-[10px] h-[10px] rounded-sm bg-green-400" />
        <span>More</span>
      </div>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 px-2 py-1.5 text-xs bg-neutral-900 border border-neutral-600 rounded shadow-lg pointer-events-none"
          style={{
            left: tooltip.x,
            top: tooltip.y - 8,
            transform: "translate(-50%, -100%)",
          }}
        >
          <div className="font-medium text-neutral-100">
            {tooltip.words.toLocaleString()} words
          </div>
          <div className="text-neutral-400">{formatDate(tooltip.date)}</div>
        </div>
      )}
    </div>
  );
}

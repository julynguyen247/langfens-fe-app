'use client';

interface ActivityCalendarProps {
  /** Array of { date: string (YYYY-MM-DD), count: number } */
  days: { date: string; count: number }[];
  compact?: boolean; // true = 35-day view, false = full history
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

function toLocalDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isoToLocalDateKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  return toLocalDateKey(parsed);
}

function cellFillClass(count: number, maxCount: number): string {
  if (count <= 0) return 'bg-[#E2E8F0]';
  const ratio = count / maxCount;
  if (ratio <= 0.2) return 'bg-[#DCFCE7] border border-[#BBF7D0]';
  if (ratio <= 0.4) return 'bg-[#BBF7D0] border border-[#86EFAC]';
  if (ratio <= 0.6) return 'bg-[#86EFAC] border border-[#4ADE80]';
  if (ratio <= 0.8) return 'bg-[#4ADE80] border border-[#22C55E]';
  return 'bg-[#58CC02] border border-[#46A302]';
}

export function ActivityCalendar({ days, compact = true }: ActivityCalendarProps) {
  const today = new Date();
  const countByDate = new Map<string, number>();
  for (const dd of days) {
    const key = isoToLocalDateKey(dd.date);
    if (!key) continue;
    countByDate.set(key, (countByDate.get(key) ?? 0) + dd.count);
  }
  const maxCount = Math.max(...countByDate.values(), 1);

  if (compact) {
    // 5 full Mon–Sun weeks ending on the current week so every column aligns with M T W T F S S
    const todayDow = (today.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const startOffset = 28 + todayDow;
    const compactCells: { date: string; count: number; isToday: boolean; isFuture: boolean }[] = [];

    for (let i = startOffset; i >= -(6 - todayDow); i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const dateStr = toLocalDateKey(d);
      compactCells.push({
        date: dateStr,
        count: i >= 0 ? (countByDate.get(dateStr) ?? 0) : 0,
        isToday: i === 0,
        isFuture: i < 0,
      });
    }

    return (
      <div className="w-full px-0.5 py-0.5">
        <div className="mb-1.5 grid grid-cols-7 gap-2 text-center">
          {WEEKDAYS.map((label, idx) => (
            <span
              key={`${label}-${idx}`}
              className="text-[11px] font-semibold text-[#64748B]"
            >
              {label}
            </span>
          ))}
        </div>
        <div className="grid w-full grid-cols-7 gap-2">
          {compactCells.map((cell) =>
            cell.isFuture ? (
              <div
                key={cell.date}
                aria-hidden="true"
                className="aspect-square max-h-8 w-full rounded-[6px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC]"
              />
            ) : (
              <div
                key={cell.date}
                title={`${cell.date}: ${cell.count} activities`}
                className={`aspect-square max-h-8 w-full rounded-[8px] transition-colors ${cellFillClass(
                  cell.count,
                  maxCount
                )} ${cell.isToday ? 'ring-2 ring-[#FF9600] ring-offset-1' : ''}`}
              />
            )
          )}
        </div>
      </div>
    );
  }

  // Generate grid of dates going back from today (full history / 90-day view)
  const totalDays = days.length;
  const cells: { date: string; count: number; isToday: boolean }[] = [];
  for (let i = totalDays - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const dateStr = toLocalDateKey(d);
    cells.push({
      date: dateStr,
      count: countByDate.get(dateStr) ?? 0,
      isToday: i === 0,
    });
  }

  return (
    <div className="overflow-x-auto px-1 py-1">
      <div className="inline-grid grid-flow-col grid-rows-7 gap-1.5">
        {cells.map((cell) => (
          <div
            key={cell.date}
            title={`${cell.date}: ${cell.count} activities`}
            className={`w-3.5 h-3.5 rounded-[5px] transition-colors ${cellFillClass(
              cell.count,
              maxCount
            )} ${cell.isToday ? 'ring-2 ring-[#FF9600] ring-offset-1' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}

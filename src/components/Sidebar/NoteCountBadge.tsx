interface NoteCountBadgeProps {
  /** Unresolved margin notes at this location; nothing renders when zero */
  count: number;
  /** Chapters show the total across their scenes, which reads differently */
  isAggregate?: boolean;
}

/** Small amber pill showing how many open margin notes a chapter or scene has */
export function NoteCountBadge({ count, isAggregate }: NoteCountBadgeProps) {
  if (count <= 0) return null;

  const noun = count === 1 ? "note" : "notes";
  return (
    <span
      className="flex items-center gap-0.5 px-1 rounded text-[10px] leading-4 bg-amber-500/20 text-amber-300/90 flex-shrink-0"
      title={
        isAggregate
          ? `${String(count)} unresolved ${noun} across this chapter's scenes`
          : `${String(count)} unresolved ${noun}`
      }
    >
      <span aria-hidden="true">✎</span>
      {count}
    </span>
  );
}

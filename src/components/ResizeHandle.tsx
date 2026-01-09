import { useCallback, useEffect, useState } from "react";

interface ResizeHandleProps {
  side: "left" | "right";
  currentWidth: number;
  onResize: (width: number) => void;
  minWidth?: number;
  maxWidth?: number;
}

export function ResizeHandle({
  side,
  currentWidth,
  onResize,
  minWidth = 180,
  maxWidth = 400,
}: ResizeHandleProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startWidth, setStartWidth] = useState(currentWidth);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      setStartX(e.clientX);
      setStartWidth(currentWidth);
    },
    [currentWidth],
  );

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const delta = e.clientX - startX;
      // For right-side handle (sidebar), dragging right increases width
      // For left-side handle (stats panel), dragging left increases width
      const newWidth =
        side === "right" ? startWidth + delta : startWidth - delta;
      const clampedWidth = Math.max(minWidth, Math.min(maxWidth, newWidth));
      onResize(clampedWidth);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, startX, startWidth, side, minWidth, maxWidth, onResize]);

  // Add cursor style to body while dragging
  useEffect(() => {
    if (isDragging) {
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    } else {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isDragging]);

  return (
    <div
      onMouseDown={handleMouseDown}
      className={`
        absolute top-0 bottom-0 w-1 z-10
        cursor-col-resize
        hover:bg-neutral-500/50
        ${isDragging ? "bg-neutral-500/50" : ""}
        ${side === "right" ? "right-0" : "left-0"}
      `}
    />
  );
}

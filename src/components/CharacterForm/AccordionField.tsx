import { useState, useEffect, useRef } from "react";

interface AccordionFieldProps {
  id: string;
  label: string;
  subtitle?: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  isOpen: boolean;
  onToggle: (id: string) => void;
  icon?: React.ReactNode;
}

export function AccordionField({
  id,
  label,
  subtitle,
  placeholder,
  value,
  onChange,
  onBlur,
  isOpen,
  onToggle,
  icon,
}: AccordionFieldProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [localValue, setLocalValue] = useState(value);

  // Sync with props
  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  // Focus and resize textarea when opened
  useEffect(() => {
    if (isOpen && textareaRef.current) {
      textareaRef.current.focus();
      // Auto-resize
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${String(Math.max(200, textareaRef.current.scrollHeight))}px`;
    }
  }, [isOpen]);

  // Auto-resize on content change
  useEffect(() => {
    if (isOpen && textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${String(Math.max(200, textareaRef.current.scrollHeight))}px`;
    }
  }, [localValue, isOpen]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setLocalValue(e.target.value);
    onChange(e.target.value);
  };

  const handleBlur = () => {
    if (localValue !== value) {
      onBlur();
    }
  };

  const hasContent = value.trim().length > 0;

  return (
    <div className="border-b border-neutral-800 last:border-b-0">
      {/* Header - clickable to toggle */}
      <button
        type="button"
        onClick={() => {
          onToggle(id);
        }}
        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
          isOpen ? "bg-neutral-800/50" : "hover:bg-neutral-800/30"
        }`}
      >
        {/* Icon */}
        {icon && <span className="text-lg flex-shrink-0">{icon}</span>}

        {/* Label and subtitle */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`text-sm font-medium ${isOpen ? "text-neutral-100" : "text-neutral-300"}`}
            >
              {label}
            </span>
            {hasContent && !isOpen && (
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0" />
            )}
          </div>
          {subtitle && !isOpen && (
            <p className="text-xs text-neutral-500 truncate mt-0.5">
              {subtitle}
            </p>
          )}
          {/* Preview of content when collapsed */}
          {!isOpen && hasContent && (
            <p className="text-xs text-neutral-400 truncate mt-0.5 italic">
              {value}
            </p>
          )}
        </div>

        {/* Chevron */}
        <svg
          className={`w-4 h-4 text-neutral-500 transition-transform flex-shrink-0 ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {/* Expanded content */}
      {isOpen && (
        <div className="px-4 pb-4">
          {subtitle && (
            <p className="text-xs text-neutral-500 mb-2">{subtitle}</p>
          )}
          <textarea
            ref={textareaRef}
            value={localValue}
            onChange={handleChange}
            onBlur={handleBlur}
            placeholder={placeholder}
            className="w-full min-h-[200px] px-4 py-3 bg-neutral-900 border border-neutral-700 rounded-lg text-sm text-neutral-100 placeholder-neutral-600 focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
          />
        </div>
      )}
    </div>
  );
}

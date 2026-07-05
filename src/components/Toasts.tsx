import { useToastStore, type ToastType } from "../stores/toastStore";

const TYPE_STYLES: Record<ToastType, string> = {
  error: "border-red-500/60",
  success: "border-green-500/60",
  info: "border-blue-500/60",
};

const TYPE_ICON_COLOR: Record<ToastType, string> = {
  error: "text-red-400",
  success: "text-green-400",
  info: "text-blue-400",
};

function ToastIcon({ type }: { type: ToastType }) {
  if (type === "error") {
    return (
      <svg
        className={`w-4 h-4 flex-shrink-0 ${TYPE_ICON_COLOR[type]}`}
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    );
  }
  if (type === "success") {
    return (
      <svg
        className={`w-4 h-4 flex-shrink-0 ${TYPE_ICON_COLOR[type]}`}
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    );
  }
  return (
    <svg
      className={`w-4 h-4 flex-shrink-0 ${TYPE_ICON_COLOR[type]}`}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
      />
    </svg>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 max-w-md"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 bg-neutral-800 border ${TYPE_STYLES[toast.type]} rounded-lg shadow-lg px-3 py-2 text-sm text-neutral-200 animate-fade-in`}
        >
          <ToastIcon type={toast.type} />
          <span className="flex-1 break-words">{toast.message}</span>
          <button
            onClick={() => {
              dismissToast(toast.id);
            }}
            className="p-0.5 text-neutral-500 hover:text-neutral-200 transition-colors"
            aria-label="Dismiss notification"
          >
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}

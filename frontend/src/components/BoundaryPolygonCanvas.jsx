const MAX_POINTS = 20;

export default function BoundaryPolygonCanvas({
  points = [],
  editable = false,
  onAddPoint,
  onUndo,
  onClear,
  disabled = false,
}) {
  function handleSvgClick(event) {
    if (!editable || disabled || points.length >= MAX_POINTS) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }

    const rawX = ((event.clientX - rect.left) / rect.width) * 100;
    const rawY = ((event.clientY - rect.top) / rect.height) * 100;
    const x = Math.min(100, Math.max(0, Number(rawX.toFixed(1))));
    const y = Math.min(100, Math.max(0, Number(rawY.toFixed(1))));

    onAddPoint?.({ x, y });
  }

  const pointString = points.map((pt) => `${pt.x},${pt.y}`).join(' ');
  const isClosed = points.length >= 3;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-700">
          {editable
            ? 'Tap to trace boundary shape (not to scale)'
            : 'Traced boundary shape (not to scale)'}
        </span>
        {editable && (
          <span className="text-slate-500">
            {points.length} / {MAX_POINTS} points
          </span>
        )}
      </div>

      <div
        className={`relative overflow-hidden rounded-xl border border-emerald-200 bg-emerald-950/90 ${
          editable ? 'mx-auto max-w-xs sm:max-w-sm' : 'max-w-[220px]'
        }`}
      >
        <svg
          viewBox="0 0 100 100"
          role={editable ? 'img' : 'img'}
          aria-label={
            editable
              ? 'Manual ground boundary tracing canvas (not to scale)'
              : 'Boundary shape preview (not to scale)'
          }
          onClick={handleSvgClick}
          className={`block aspect-square w-full select-none ${
            editable && !disabled && points.length < MAX_POINTS
              ? 'cursor-crosshair'
              : 'cursor-default'
          }`}
        >
          {/* Subtle turf background rings */}
          <rect x="0" y="0" width="100" height="100" fill="#064e3b" />
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="#34d399"
            strokeOpacity="0.18"
            strokeWidth="0.6"
          />
          <ellipse
            cx="50"
            cy="50"
            rx="16"
            ry="22"
            fill="none"
            stroke="#a7f3d0"
            strokeOpacity="0.28"
            strokeDasharray="2 2"
            strokeWidth="0.6"
          />

          {/* Pitch marker in center */}
          <rect
            x="47.5"
            y="40"
            width="5"
            height="20"
            rx="0.8"
            fill="#fef3c7"
            fillOpacity="0.9"
          />
          <line
            x1="46.5"
            y1="42"
            x2="53.5"
            y2="42"
            stroke="#f59e0b"
            strokeWidth="0.5"
          />
          <line
            x1="46.5"
            y1="58"
            x2="53.5"
            y2="58"
            stroke="#f59e0b"
            strokeWidth="0.5"
          />

          {/* Traced shape */}
          {isClosed ? (
            <polygon
              points={pointString}
              fill="#34d399"
              fillOpacity="0.24"
              stroke="#6ee7b7"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          ) : (
            points.length >= 2 && (
              <polyline
                points={pointString}
                fill="none"
                stroke="#6ee7b7"
                strokeWidth="1.2"
                strokeDasharray="2.5 1.5"
              />
            )
          )}

          {/* Vertex markers */}
          {points.map((pt, index) => (
            <g key={`${pt.x}-${pt.y}-${index}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={editable ? '2.4' : '1.7'}
                fill="#ffffff"
                stroke="#047857"
                strokeWidth="0.8"
              />
              {editable && (
                <text
                  x={pt.x}
                  y={pt.y < 10 ? pt.y + 5.5 : pt.y - 3.6}
                  textAnchor="middle"
                  fill="#ecfdf5"
                  fontSize="3.4"
                  fontWeight="600"
                >
                  {index + 1}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>

      {editable && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabled || points.length === 0}
              onClick={onUndo}
              className="cursor-pointer rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Undo point
            </button>
            <button
              type="button"
              disabled={disabled || points.length === 0}
              onClick={onClear}
              className="cursor-pointer rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear
            </button>
          </div>
          <span className="text-[11px] text-slate-500">
            Leave empty (0 points) or trace 3–20 points.
          </span>
        </div>
      )}
    </div>
  );
}

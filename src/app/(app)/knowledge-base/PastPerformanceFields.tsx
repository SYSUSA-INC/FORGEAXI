"use client";

import {
  PAST_PERFORMANCE_FIELD_LABELS,
  PAST_PERFORMANCE_FIELDS,
  type PastPerformanceDetails,
} from "@/lib/past-performance-fields";

/**
 * BL-STAB-14b item 9b — customer, contract, value and the period of
 * performance on a past-performance entry, the fields Settings' list had.
 */
export function PastPerformanceFields({
  value,
  onChange,
}: {
  value: PastPerformanceDetails;
  onChange: (next: PastPerformanceDetails) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {PAST_PERFORMANCE_FIELDS.map((k) => (
        <div key={k}>
          <label className="aur-label" htmlFor={`kb-pp-${k}`}>
            {PAST_PERFORMANCE_FIELD_LABELS[k]}
          </label>
          <input
            id={`kb-pp-${k}`}
            type={k === "periodStart" || k === "periodEnd" ? "date" : "text"}
            value={value[k]}
            onChange={(e) => onChange({ ...value, [k]: e.target.value })}
            placeholder={k === "value" ? "$" : undefined}
            className="aur-input"
          />
        </div>
      ))}
    </div>
  );
}

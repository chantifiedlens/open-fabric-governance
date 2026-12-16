import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * A table of records. On a narrow screen the table keeps its columns and its
 * container scrolls sideways; the container is focusable so that it can also
 * be scrolled with the keyboard. It is a group, not a region: the section
 * around a table is already a landmark with the same name.
 */
export function DataTable({
  caption,
  columns,
  children,
}: {
  /** Names the table for assistive technology. */
  caption: string;
  columns: readonly { label: string; numeric?: boolean }[];
  /** The `<tr>` rows. */
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={caption}
      tabIndex={0}
      className="overflow-x-auto rounded-xl border border-border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <table className="w-full min-w-3xl border-collapse text-left text-300 leading-300">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border">
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className={cn(
                  'px-400 py-300 text-[length:var(--text-200)] leading-200 font-semibold text-muted-foreground',
                  column.numeric && 'text-right'
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function DataRow({ children }: { children: ReactNode }) {
  return (
    <tr className="border-b border-border align-top last:border-b-0 hover:bg-hover">
      {children}
    </tr>
  );
}

export function DataCell({
  children,
  numeric,
  header,
}: {
  children: ReactNode;
  numeric?: boolean;
  /** Renders the cell as the header of its row. */
  header?: boolean;
}) {
  const className = cn(
    'px-400 py-300 font-regular',
    numeric && 'text-right font-numeric tabular-nums'
  );
  return header ? (
    <th scope="row" className={className}>
      {children}
    </th>
  ) : (
    <td className={className}>{children}</td>
  );
}

/** A date and time, or a readable placeholder when there is none. */
export function DateTimeCell({
  value,
  text,
  fallback,
}: {
  value: Date | null;
  /** The formatted value. See `formatDateTime`. */
  text: string | null;
  fallback: string;
}) {
  return value && text ? (
    <time dateTime={value.toISOString()} className="whitespace-nowrap">
      {text}
    </time>
  ) : (
    <span className="text-muted-foreground">{fallback}</span>
  );
}
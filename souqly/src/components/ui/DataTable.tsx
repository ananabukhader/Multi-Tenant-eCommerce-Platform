import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { tx } from '@/i18n'

export interface Column<T> {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  className?: string
  headerClassName?: string
}

interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  /** Rendered instead of a table row below the md breakpoint. */
  mobileCard: (row: T) => ReactNode
  loading?: boolean
}

export function DataTable<T>({ columns, rows, rowKey, onRowClick, mobileCard, loading }: DataTableProps<T>) {
  return (
    <div className={cn('transition-opacity', loading && 'pointer-events-none opacity-60')}>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b border-line">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('px-5 py-3 text-xs font-medium text-muted whitespace-nowrap', c.headerClassName)}>
                  {tx(c.header)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn('group transition-colors', onRowClick && 'cursor-pointer hover:bg-stone-50/80')}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-5 py-3.5 align-middle', c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)}>{mobileCard(row)}</li>
        ))}
      </ul>
    </div>
  )
}

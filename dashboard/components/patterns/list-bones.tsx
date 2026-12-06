import { Skeleton } from "@/components/ui/skeleton";

/*
 * Row bones shared by the list route skeleton (`route-loading.tsx`) and a streaming
 * `DataTable`, so a list's rows have one loading shape. Kept apart from route-loading so
 * the client table does not pull in every archetype's skeleton.
 */

/**
 * One body cell of a streaming list (`DataTable` with `pending`): the title column gets the
 * two-line identity shape, the rest one bar. Fixed widths: the table pins most columns to
 * their content, so a fluid bone would measure zero.
 */
export function CellBones({ lead = false }: { lead?: boolean }) {
  return lead ? (
    <div className="w-40 space-y-1.5 py-1">
      <Skeleton className="h-3.5 w-full" />
      <Skeleton className="h-2.5 w-2/3" />
    </div>
  ) : (
    <div className="py-1">
      <Skeleton className="h-3.5 w-20" />
    </div>
  );
}

/** One stacked row: title and figure, a second line, two label/value lines. */
export function PhoneRowBones() {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-3.5 w-2/5" />
        <Skeleton className="h-3.5 w-16" />
      </div>
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-2.5 w-1/3" />
        <Skeleton className="h-4 w-14 rounded-full" />
      </div>
      <div className="flex items-center gap-3 pt-1">
        <Skeleton className="h-2.5 w-14" />
        <Skeleton className="h-3 w-1/3" />
      </div>
      <div className="flex items-center gap-3">
        <Skeleton className="h-2.5 w-14" />
        <Skeleton className="h-3 w-2/5" />
      </div>
    </>
  );
}

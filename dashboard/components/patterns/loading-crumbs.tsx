"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { useBusinessName } from "@/components/business-name";

/**
 * Crumbs a route skeleton can draw for real: the business (from the `[biz]` layout) and the
 * fixed section links. Only the record's own name stays a bone. Each matches the markup of
 * the crumb it stands in for, so nothing moves when the page arrives.
 */

/** The business crumb of a `PageHeader` trail (12px), or a bone outside a business scope. */
export function LoadingBizCrumb() {
  const name = useBusinessName();
  const { biz } = useParams<{ biz?: string }>();
  if (!name || !biz) return <Skeleton className="h-3 w-24" />;
  return (
    <Link href={`/businesses/${biz}`} className="transition-colors hover:text-foreground">
      {name}
    </Link>
  );
}

/**
 * A record page's trail (`RecordCrumbs`): business / section / the record, a bone.
 * `fromCustomer`: the subscription page's trail when opened from a customer
 * (`?from=customer`) is business / Customers / the customer / the subscription.
 */
export function LoadingRecordCrumbs({
  section,
  path,
  fromCustomer = false,
}: {
  section: string;
  /** The section's path under the business, e.g. `customers`. */
  path: string;
  fromCustomer?: boolean;
}) {
  const name = useBusinessName();
  const { biz } = useParams<{ biz?: string }>();
  const viaCustomer = useSearchParams().get("from") === "customer" && fromCustomer;
  const base = `/businesses/${biz ?? ""}`;
  const link = "text-muted-foreground hover:text-foreground";
  const sep = (
    <span aria-hidden className="text-muted-foreground/80">
      /
    </span>
  );
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
      {name && biz ? (
        <Link href={base} className={link}>
          {name}
        </Link>
      ) : (
        <Skeleton className="h-3.5 w-24" />
      )}
      {sep}
      {viaCustomer ? (
        <>
          <Link href={`${base}/customers`} className={link}>
            Customers
          </Link>
          {sep}
          <Skeleton className="h-3.5 w-28" />
        </>
      ) : (
        <Link href={`${base}/${path}`} className={link}>
          {section}
        </Link>
      )}
      {sep}
      <Skeleton className="h-3.5 w-28" />
    </nav>
  );
}

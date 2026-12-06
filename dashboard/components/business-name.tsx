"use client";

import * as React from "react";

/**
 * The current business's name, published by the `[biz]` layout. A route's `loading.tsx`
 * renders before its page has fetched anything; with this it draws the real business crumb
 * instead of a bone. `null` outside a business scope.
 */
const BusinessNameContext = React.createContext<string | null>(null);

export function BusinessNameProvider({
  name,
  children,
}: {
  name: string | null;
  children: React.ReactNode;
}) {
  return <BusinessNameContext value={name}>{children}</BusinessNameContext>;
}

export function useBusinessName(): string | null {
  return React.useContext(BusinessNameContext);
}

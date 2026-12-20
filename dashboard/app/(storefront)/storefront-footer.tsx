"use client";

import * as React from "react";
import { LockKeyhole, Mail } from "lucide-react";
import { privacyText, supportEmail, websiteLink, type Instrument } from "./storefront-text";

const BANK_ACCOUNT_TYPES = new Set([
  "bank_transfer",
  "us_bank_account",
  "sepa_debit",
  "bacs_debit",
  "au_becs_debit",
  "nz_becs_debit",
  "acss_debit",
  "autogiro",
  "betalingsservice",
  "payto",
]);

const InstrumentContext = React.createContext<React.Dispatch<
  React.SetStateAction<Instrument>
> | null>(null);
const InstrumentValue = React.createContext<Instrument>("card");
const ProviderContext = React.createContext<React.Dispatch<
  React.SetStateAction<string | null>
> | null>(null);
const ProviderValue = React.createContext<string | null>(null);

export function StorefrontInstrumentProvider({ children }: { children: React.ReactNode }) {
  const [instrument, setInstrument] = React.useState<Instrument>("card");
  const [provider, setProvider] = React.useState<string | null>(null);
  return (
    <InstrumentContext.Provider value={setInstrument}>
      <InstrumentValue.Provider value={instrument}>
        <ProviderContext.Provider value={setProvider}>
          <ProviderValue.Provider value={provider}>{children}</ProviderValue.Provider>
        </ProviderContext.Provider>
      </InstrumentValue.Provider>
    </InstrumentContext.Provider>
  );
}

/** Names a buyer recognises. A gateway not listed here (the test gateway) is not named. */
const PROVIDER_NAMES: Record<string, string> = {
  stripe: "Stripe",
  razorpay: "Razorpay",
  paypal: "PayPal",
  payu: "PayU",
  gocardless: "GoCardless",
  mollie: "Mollie",
  adyen: "Adyen",
  braintree: "Braintree",
  cashfree: "Cashfree",
};

/** The payment step reports the gateway that takes the payment, so the footer can name it. */
export function useReportProvider(gatewayKey: string | null | undefined) {
  const set = React.useContext(ProviderContext);
  const name = gatewayKey ? (PROVIDER_NAMES[gatewayKey] ?? null) : null;
  React.useEffect(() => {
    if (!set) return;
    set(name);
    return () => set(null);
  }, [set, name]);
}

/** A method chooser reports the selected method type; it resets to card when it unmounts. */
export function useReportInstrument(methodType: string) {
  const set = React.useContext(InstrumentContext);
  const instrument: Instrument =
    methodType === "card" ? "card" : BANK_ACCOUNT_TYPES.has(methodType) ? "bank" : "other";
  React.useEffect(() => {
    if (!set) return;
    set(instrument);
    return () => set("card");
  }, [set, instrument]);
}

/**
 * Official "powered by" badges, as each gateway publishes them (unaltered; see
 * `public/brands/README.md`). Keyed by the provider name the payment step reports. A gateway
 * without a published badge shows nothing: its name is already in `SecurePaymentNote`.
 */
const PROVIDER_BADGES: Record<string, { src: string; alt: string; width: number; height: number }> =
  {
    Stripe: {
      src: "/brands/powered-by-stripe.svg",
      alt: "Powered by Stripe",
      width: 106,
      height: 24,
    },
  };

/** Under the Pay button: the badge of the gateway that takes this payment, when it has one. */
export function ProviderBadge() {
  const provider = React.useContext(ProviderValue);
  const badge = provider ? PROVIDER_BADGES[provider] : undefined;
  if (!badge) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a static local SVG, shown as published.
    <img
      src={badge.src}
      alt={badge.alt}
      width={badge.width}
      height={badge.height}
      className="mx-auto block"
    />
  );
}

/**
 * The secure-payment line under a Payment heading, where the buyer types the card. Names the
 * provider once the payment step reports it.
 */
export function SecurePaymentNote({ business }: { business: string }) {
  const instrument = React.useContext(InstrumentValue);
  const provider = React.useContext(ProviderValue);
  return (
    <span className="flex items-start gap-1.5 text-xs">
      <LockKeyhole className="mt-px size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0">
        Secure and encrypted. {privacyText(business, instrument, provider)}
      </span>
    </span>
  );
}

/** The page footer: one quiet line on how to reach the business, when it has set one. */
export function StorefrontFooter({
  business,
  supportEmail: email,
  website,
}: {
  business: string;
  supportEmail?: string | null;
  website?: string | null;
}) {
  const mail = supportEmail(email);
  const site = websiteLink(website);
  if (!mail && !site) return null;
  return (
    <footer className="text-left text-xs text-muted-foreground">
      <p className="flex items-start gap-2 px-3">
        <Mail className="mt-px size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 wrap-anywhere">
          Questions? Contact {business}
          {mail ? (
            <>
              {" at "}
              <a
                href={`mailto:${mail}`}
                className="text-foreground underline-offset-2 hover:underline"
              >
                {mail}
              </a>
            </>
          ) : null}
          {site ? (
            <>
              {mail ? " · " : " at "}
              <a
                href={site.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground underline-offset-2 hover:underline"
              >
                {site.label}
              </a>
            </>
          ) : null}
        </span>
      </p>
    </footer>
  );
}

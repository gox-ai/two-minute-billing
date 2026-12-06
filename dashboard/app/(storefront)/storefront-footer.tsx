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

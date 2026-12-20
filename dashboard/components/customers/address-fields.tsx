"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Field, FieldLayout } from "@/components/form/field";
import { Combobox } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { PhoneField } from "@/components/ui/phone-field";
import { useSubdivisions } from "@/lib/use-subdivisions";
import { usePostalLookupResult } from "@/lib/use-postal-lookup";
import { useDefaultState } from "@/lib/use-default-state";
import { cn } from "@/lib/utils";
import {
  isValidPostal,
  normalizeStateCode,
  postalHint,
  postalLabel,
  regionLabel,
  usesPostalCode,
  type Country,
} from "@/lib/countries";
import { postalExample, postalNoun } from "./postal-example";

/**
 * Loose billing-address shape shared by every surface (operator customer page +
 * buyer portal). Kept in snake_case to match both the operator `address` body
 * (addressBody in src/api/customer-routes.ts) and the portal `address` body
 * (portalMeBody in src/api/customer-portal-routes.ts).
 */
/** Per-field state from a business's checkout or portal matrix. */
export type AddressFieldState = "show" | "hide" | "mandatory" | "read_only";
export type AddressFieldKey =
  | "first_name"
  | "last_name"
  | "company"
  | "phone"
  | "line1"
  | "line2"
  | "line3"
  | "city"
  | "state"
  | "state_code"
  | "postal_code"
  | "country";

/** `postal_filled_fields` from the engine (`billing.city`) → this component's keys (`city`). */
export function postalFilledAddressKeys(keys: readonly string[] | null | undefined) {
  return (keys ?? []).flatMap((k): AddressFieldKey[] =>
    k === "billing.city" ? ["city"] : k === "billing.state_code" ? ["state_code"] : [],
  );
}

/** The region is one control that writes both columns, so it takes the stronger state. */
function regionStateOf(
  code: AddressFieldState | undefined,
  name: AddressFieldState | undefined,
): AddressFieldState | undefined {
  if (code === undefined && name === undefined) return undefined;
  if (code === "mandatory" || name === "mandatory") return "mandatory";
  if (code === "read_only" || name === "read_only") return "read_only";
  if ((code ?? "hide") === "hide" && (name ?? "hide") === "hide") return "hide";
  return "show";
}

export interface AddressValue {
  first_name?: string | null;
  last_name?: string | null;
  company?: string | null;
  phone?: string | null;
  line1?: string | null;
  line2?: string | null;
  line3?: string | null;
  city?: string | null;
  state?: string | null;
  state_code?: string | null;
  postal_code?: string | null;
  country?: string | null;
}

/**
 * The one address input block, reused by the portal add-card gate, the operator
 * "edit billing address" drawer, the full edit-customer drawer, the shipping section
 * and the business-profile settings page, so they stay identical in fields, labels
 * and validation.
 *
 * `prefix` namespaces the field `name`s: operator forms post `addr_*` / `ship_*`,
 * the portal posts bare names. `requireCore` marks country and line1 required; `requireRest`
 * (defaults to `requireCore`) marks city, state, postal code and phone required. Both are
 * defaults only: a field with an entry in `fieldStates` follows that entry instead.
 *
 * State and postal are required only WHERE THEY EXIST: the region control is chosen by the
 * country's `has_subdivisions`, postal by `showPostal`, both from the engine's own country
 * reference — so a country with no subdivisions or no postal system never gets an
 * unsatisfiable required field.
 * City is shown for every country, so `requireRest` (or its state) alone gates it.
 * NB the update REPLACES the whole address, so every field renders always — an
 * omitted field clears its column.
 *
 * ── THE CONTACT BLOCK IS THE INVOICE IDENTITY ───────────────────────────────────
 * `first_name`/`last_name`/`company` here are the BILLING CONTACT — the name we print
 * on the document (`src/modules/customers/names.ts`). On the buyer surfaces it is
 * therefore the only name asked for at all, so those callers pass `requireContactName`
 * and their own
 * `contactHeading`. Both default to today's behaviour: the operator forms keep an
 * OPTIONAL contact, because an operator creating a customer from a spreadsheet has
 * the account-holder columns to fall back on and must not be blocked here.
 *
 * ── WHERE THE DATA COMES FROM ───────────────────────────────────────────────────
 * `countries` is fetched server-side from `GET /v1/countries` and passed in, so the
 * picker is correct on first paint. Subdivisions are fetched in the browser when the
 * country changes: they depend on a choice only the browser knows, and shipping all
 * 5042 of them up front to avoid the round trip would cost ~500KB for one dropdown.
 *
 * This used to be hardcoded here — four subdivision lists, fifteen postal regexes and
 * a hand-maintained set of countries with no postal code — while the engine held its
 * own differently-scoped copy. The picker could offer what the API rejected, and did.
 *
 * ── VALIDATION ──────────────────────────────────────────────────────────────────
 * Inline, immediate, and BLOCKING: a bad postal code sets a custom validity message,
 * so the form will not submit. It used to render an error and submit anyway, which
 * made the check decorative. The server re-validates regardless — the same rules run
 * there against the same rows, so this is a faster message, not the boundary.
 */
export function AddressFields({
  countries,
  value,
  prefix = "",
  includeContact = true,
  requireCore = true,
  requireRest = requireCore,
  requireContactName = false,
  contactHeading = "Contact (shown on invoices)",
  headings = true,
  collapseLine2 = false,
  fieldStates,
  layout = "stack",
  autoCompleteSection = "billing",
  postalAutofill = true,
  postalFilled,
}: {
  /**
   * Required fields the business fills from the postal code (`postal_filled_fields`, as
   * `city` / `state_code`). Hidden while the postal code answers them; shown when the lookup
   * has no answer for the code, or the country has no postal codes.
   */
  postalFilled?: readonly AddressFieldKey[];
  /** Fill the state, and the city when one place matches, from the postal code. */
  postalAutofill?: boolean;
  /** The browser-autofill section: a ship-to block fills from the shipping address. */
  autoCompleteSection?: "billing" | "shipping";
  /**
   * "rows": each field is a settings row (label left, control on the right edge), for a
   * card of rows. The card supplies the title, so the "Address" heading is left out.
   */
  layout?: "stack" | "rows";
  countries: Country[];
  value?: AddressValue | null;
  prefix?: string;
  includeContact?: boolean;
  requireCore?: boolean;
  /**
   * City, state, postal code and phone. Split from `requireCore` so an operator can edit a
   * customer whose stored address lacks them without being forced to invent values.
   */
  requireRest?: boolean;
  /**
   * Make `first_name` mandatory. Opt-in, and it must stay opt-in: the operator forms
   * share this component and gained no new required field.
   */
  requireContactName?: boolean;
  /** Heading over the contact block. Buyer surfaces retitle it — see above. */
  contactHeading?: string;
  /**
   * The contact and "Address" headings. Checkout turns them off: its field labels say the
   * same, and every line saved there keeps its Pay button nearer the first screen.
   */
  headings?: boolean;
  /**
   * An empty, optional line 2 starts as a "+ Add apartment, suite or unit" link (checkout:
   * most buyers have none, and the field pushed Pay below a pop-over's edge).
   */
  collapseLine2?: boolean;
  /**
   * Per-field state from the business's matrix; a field with no entry keeps the defaults
   * above. The save replaces the whole address, so `hide` and `read_only` both post the
   * stored value in a hidden input; `read_only` also shows it, disabled. Country ignores
   * `hide`. Region and postal code are required only where the country uses them.
   */
  fieldStates?: Partial<Record<AddressFieldKey, AddressFieldState>>;
}) {
  const a = value ?? {};
  const rows = layout === "rows";
  // Stacked: two equal columns once the block is 32rem wide (two short fields fit; a pop-over checkout is ~34rem), so they end on the same
  // right edge as the full-width lines.
  const GRID = rows ? "divide-y divide-border" : "grid gap-4 @lg:grid-cols-2";
  // The address is ONE grid: a line spans both columns; Country and postal code keep their
  // short widths inside a left cell. Row layout has no grid, so these are stack-only.
  const SPAN = rows ? undefined : "@lg:col-span-2";
  const n = (k: string) => `${prefix}${k}`;
  const ac = autoCompleteSection;
  const given = (k: AddressFieldKey) => fieldStates?.[k];
  /** The field's own state decides; with none, the caller's default does. */
  const req = (k: AddressFieldKey, fallback: boolean) => {
    const s = st(k);
    return s === undefined || s === "hide" ? fallback : s === "mandatory";
  };
  const keep = (k: AddressFieldKey) => <input type="hidden" name={n(k)} value={a[k] ?? ""} />;
  /** A disabled copy for the eye, and hidden inputs that post the stored values. */
  const readOnly = (
    k: AddressFieldKey,
    label: string,
    shown: string,
    posts: AddressFieldKey[],
    className?: string,
  ) => (
    <>
      <Field name={n(k)} label={label} className={className}>
        <Input value={shown} placeholder="Not set" readOnly disabled />
      </Field>
      {posts.map((p) => (
        <input key={p} type="hidden" name={n(p)} value={a[p] ?? ""} />
      ))}
    </>
  );
  /** A plain text field under its state. */
  const text = (
    k: "first_name" | "last_name" | "company" | "line1" | "line2" | "city",
    label: string,
    fallback: boolean,
    input: React.ComponentProps<typeof Input>,
    className?: string,
  ) => {
    if (st(k) === "hide") return keep(k);
    if (st(k) === "read_only") return readOnly(k, label, a[k] ?? "", [k], className);
    const required = req(k, fallback);
    return (
      <Field name={n(k)} label={label} required={required} className={className}>
        <Input
          name={n(k)}
          defaultValue={input.value === undefined ? (a[k] ?? "") : undefined}
          required={required}
          {...input}
        />
      </Field>
    );
  };

  // Re-seeded from the saved address after an in-place save (see use-default-state).
  const [countryCode, setCountryCode] = useDefaultState((a.country ?? "").toUpperCase());
  const [postal, setPostal] = useDefaultState(a.postal_code ?? "");
  const [city, setCity] = useDefaultState(a.city ?? "");
  const [showLine3, setShowLine3] = React.useState(
    Boolean(a.line3) || given("line3") === "mandatory",
  );
  const [showLine2, setShowLine2] = React.useState(
    !collapseLine2 || Boolean(a.line2) || given("line2") === "mandatory",
  );
  // A hidden region or postal code is kept only for the stored country; it is wrong for another.
  const countryKept = countryCode === (a.country ?? "").toUpperCase();

  const country = React.useMemo(
    () => countries.find((c) => c.code === countryCode) ?? null,
    [countries, countryCode],
  );

  // ── Region (state / province) ──────────────────────────────────────────────
  //
  // WHICH CONTROL RENDERS IS DECIDED BY THE COUNTRY, NOT BY THE FETCH. `has_subdivisions`
  // ships on the country record from `GET /v1/countries` (`serializeCountry`,
  // src/api/geo-routes.ts), so it is known on first paint, before any request. The
  // subdivision list only fills the options in.
  //
  // This is the fix for the `state_code` wipe (docs/PROGRESS.md § Open bugs, 2026-08-22).
  // The old rule was `subs.length > 0`, which made three different situations look
  // identical — "this country has no subdivisions", "the list has not arrived yet" and
  // "the request failed" — and in the last two it rendered a free-text `state` box and NO
  // `state_code` field at all. Since a save REPLACES the whole address, every save in that
  // window nulled the column, permanently so after a failed fetch. `state_code` is what
  // picks CGST+SGST over IGST, so an Indian customer's tax changed with no visible cause.
  const {
    subs,
    aliases,
    loading: loadingSubs,
    failed: subsFailed,
    reload: reloadSubs,
  } = useSubdivisions(countryCode);
  const hasSubdivisions = Boolean(country?.has_subdivisions);

  // The stored code, folded through the aliases the API sent — an imported customer
  // may hold `OD` where our canonical code is `OR`, and without the fold the picker
  // would render blank for a value that is correct.
  const [regionCode, setRegionCode] = useDefaultState((a.state_code ?? "").toUpperCase());
  React.useEffect(() => {
    setRegionCode((prev) => normalizeStateCode(prev, aliases));
  }, [aliases, setRegionCode]);

  /**
   * The PRINTED region name, and it must not be blanked while the list is still loading.
   * `subs` is empty until the fetch lands, so deriving the name from it alone would post
   * `state: ''` alongside a perfectly good `state_code` — clearing the stored name on any
   * save made during that window. Same family of silent clear as the bug above, one column
   * over. So: derive from the list when it is there, otherwise keep the stored name — but
   * only while the held code is still the stored one.
   */
  const storedCode = normalizeStateCode((a.state_code ?? "").toUpperCase(), aliases);
  const regionName =
    subs.find((s) => s.code === regionCode)?.name ??
    (regionCode && regionCode === storedCode ? (a.state ?? "") : "");

  /**
   * The free-text region, for countries with no subdivisions. Controlled rather than
   * uncontrolled because it has to CLEAR on a country change: switching India → Gibraltar
   * remounts this input with `defaultValue={a.state}`, which left "Tamil Nadu" sitting in
   * Gibraltar's region box ready to be saved. Measured over CDP, not reasoned about.
   */
  const [stateText, setStateText] = useDefaultState(a.state ?? "");

  /**
   * Options for the picker, with the held code guaranteed to be among them.
   *
   * While the list is in flight — and forever, if it failed — `subs` is empty, and a
   * Combobox with no matching option would show its placeholder over a value that IS
   * still set and IS still going to be posted. A trigger reading "Select a state…" above
   * a hidden input holding `KA` is precisely the lie that made the old bug invisible, so
   * the held code is synthesized as its own option until the real row arrives.
   */
  const regionOptions = React.useMemo(() => {
    const opts = subs.map((s) => ({ value: s.code, label: s.name, keywords: s.code }));
    if (regionCode && !opts.some((o) => o.value === regionCode))
      opts.unshift({ value: regionCode, label: regionCode, keywords: regionCode });
    return opts;
  }, [subs, regionCode]);

  /** A region an autofill pass gave before the country's list loaded; applied once it does. */
  const [pendingRegion, setPendingRegion] = React.useState("");
  React.useEffect(() => {
    const q = pendingRegion.trim().toUpperCase();
    if (!q || subs.length === 0) return;
    const hit = subs.find((s) => s.code === q || s.name.toUpperCase() === q);
    const code = hit?.code ?? normalizeStateCode(q, aliases);
    if (hit || subs.some((s) => s.code === code)) setRegionCode(code);
    setPendingRegion("");
  }, [pendingRegion, subs, aliases, setRegionCode]);

  // ── Postal ─────────────────────────────────────────────────────────────────
  // An example, never the raw mask: "NNNNN-NNNN" means nothing to a buyer.
  const example = postalExample(country?.code, postalHint(country));
  const showPostal = usesPostalCode(country);
  const postalError =
    postal.trim() && !isValidPostal(country, postal)
      ? `We could not accept this ${postalNoun(postalLabel(country))}. The format is not correct.${example ? ` Use this format: ${example}.` : ""}`
      : undefined;
  /**
   * Blocking, not advisory. Without `setCustomValidity` the browser happily submits a
   * value we have already told the user is wrong, and the only thing stopping it
   * reaching the database is the server check — so the inline error was theatre.
   */
  const postalRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    postalRef.current?.setCustomValidity(postalError ?? "");
  }, [postalError]);
  /**
   * Shown once the buyer leaves the field or submits, never while they type: every code is
   * wrong until it is complete. A shown error clears the moment the code is correct. A
   * stored code that is wrong shows at once.
   */
  const [postalChecked, setPostalChecked] = useDefaultState(Boolean(a.postal_code));
  React.useEffect(() => {
    const form = postalRef.current?.form;
    if (!form) return;
    const onSubmit = () => setPostalChecked(true);
    form.addEventListener("submit", onSubmit, true);
    return () => form.removeEventListener("submit", onSubmit, true);
  }, [showPostal, setPostalChecked]);
  const postalShown = postalChecked ? postalError : undefined;

  // ── Autofill from the postal code ─────────────────────────────────────────
  // Fills the state, and the city when ONE place matches. On load a stored value stays; a field
  // is filled while it is empty or still holds the last autofill. Once the buyer edits the postal
  // code, the code wins until they edit that field again: a code belongs to one state.
  // Several places: the buyer picks one from the list under City.
  const { value: lookup, settled: lookupSettled } = usePostalLookupResult(
    countryCode,
    postal,
    (postalAutofill || Boolean(postalFilled?.length)) &&
      showPostal &&
      Boolean(country) &&
      postal.trim().length >= 3 &&
      !postalError,
  );
  /** A field the postal code fills stays hidden until the lookup misses (see `postalFilled`). */
  const filledByPostal = (k: AddressFieldKey) => {
    const listed = postalFilled?.includes(k === "state" ? "state_code" : k) ?? false;
    if (!listed) return false;
    // No country yet: the postal code that fills it is not asked yet either.
    if (!country) return true;
    if (!showPostal) return false;
    if (!postal.trim() || postalError || !lookupSettled) return true;
    if (!lookup) return false;
    return k === "city"
      ? lookup.cities.length === 1
      : !hasSubdivisions || Boolean(lookup.state_code);
  };
  const st = (k: AddressFieldKey): AddressFieldState | undefined =>
    filledByPostal(k) ? "hide" : given(k);
  const regionState = regionStateOf(st("state_code"), st("state"));
  const regionRequired =
    regionState === undefined || regionState === "hide" ? requireRest : regionState === "mandatory";
  const autoFilled = React.useRef({ region: "", city: "" });
  const followPostal = React.useRef({ region: false, city: false });
  // A hidden City or State cannot be edited, so after a postal edit it posts what the new code
  // gives, or nothing (the save then fills it from the code), never the stored value.
  const [postalEdited, setPostalEdited] = React.useState(false);
  const hiddenCity = postalEdited
    ? lookup?.cities.length === 1
      ? lookup.cities[0]
      : ""
    : (a.city ?? "");
  const latest = React.useRef({ regionCode, stateText, city, hasSubdivisions });
  React.useLayoutEffect(() => {
    latest.current = { regionCode, stateText, city, hasSubdivisions };
  });
  const regionFillable = regionState !== "hide" && regionState !== "read_only";
  const cityFillable = st("city") !== "hide" && st("city") !== "read_only";
  React.useEffect(() => {
    if (!lookup) return;
    const cur = latest.current;
    if (regionFillable) {
      if (cur.hasSubdivisions && lookup.state_code) {
        if (
          !cur.regionCode ||
          cur.regionCode === autoFilled.current.region ||
          followPostal.current.region
        ) {
          setRegionCode(lookup.state_code);
          autoFilled.current.region = lookup.state_code;
        }
      } else if (!cur.hasSubdivisions && lookup.state_name) {
        if (
          !cur.stateText ||
          cur.stateText === autoFilled.current.region ||
          followPostal.current.region
        ) {
          setStateText(lookup.state_name);
          autoFilled.current.region = lookup.state_name;
        }
      }
    }
    const only = lookup.cities.length === 1 ? lookup.cities[0] : undefined;
    const cityFollows =
      !cur.city || cur.city === autoFilled.current.city || followPostal.current.city;
    if (cityFillable && cityFollows) {
      if (only) {
        setCity(only);
        autoFilled.current.city = only;
      } else if (followPostal.current.city && !lookup.cities.includes(cur.city)) {
        // A new code with several places: clear the old city so the buyer picks one.
        setCity("");
        autoFilled.current.city = "";
      }
    }
  }, [lookup, regionFillable, cityFillable, setRegionCode, setStateText, setCity]);
  const places = lookup && lookup.cities.length > 1 && cityFillable ? lookup.cities : [];

  const cityField =
    st("city") === "hide" ? (
      <input type="hidden" name={n("city")} value={hiddenCity} />
    ) : st("city") === "read_only" ? (
      readOnly("city", "City", a.city ?? "", ["city"])
    ) : (
      <div className={rows ? undefined : "space-y-1.5"}>
        <Field name={n("city")} label="City" required={req("city", requireRest)}>
          <Input
            name={n("city")}
            value={city}
            onChange={(e) => {
              followPostal.current.city = false;
              setCity(e.target.value);
            }}
            required={req("city", requireRest)}
            maxLength={100}
            autoComplete={`${ac} address-level2`}
          />
        </Field>
        {places.length > 0 ? (
          <Combobox
            value={places.includes(city) ? city : ""}
            onValueChange={(v: string) => {
              followPostal.current.city = false;
              setCity(v);
            }}
            ariaLabel="Place for this postal code"
            placeholder="Select a place…"
            searchPlaceholder="Search places…"
            emptyMessage="No matching place."
            size="sm"
            options={places.map((p) => ({ value: p, label: p }))}
          />
        ) : null}
      </div>
    );

  const postalField =
    showPostal && st("postal_code") === "hide" ? (
      <input
        type="hidden"
        name={n("postal_code")}
        value={countryKept ? (a.postal_code ?? "") : ""}
      />
    ) : showPostal && st("postal_code") === "read_only" ? (
      readOnly("postal_code", postalLabel(country), a.postal_code ?? "", ["postal_code"])
    ) : showPostal ? (
      <Field
        name={n("postal_code")}
        label={postalLabel(country)}
        required={req("postal_code", requireRest)}
        error={postalShown}
        help={example ? `For example, ${example}.` : undefined}
        className={rows ? "sm:ms-auto sm:w-40" : undefined}
      >
        <Input
          ref={postalRef}
          name={n("postal_code")}
          value={postal}
          onChange={(e) => {
            followPostal.current = { region: true, city: true };
            setPostalEdited(true);
            setPostal(e.target.value);
            // Editing a code that shows no error starts a new one: wait until the buyer leaves.
            if (!postalShown) setPostalChecked(false);
          }}
          onBlur={() => setPostalChecked(true)}
          maxLength={20}
          required={req("postal_code", requireRest)}
          autoComplete={`${ac} postal-code`}
        />
      </Field>
    ) : (
      // Hidden, not omitted: saving replaces the address, so leaving the field
      // out entirely would silently clear a stored value. This country has no
      // postal system, so the stored value must go — post empty deliberately.
      <input type="hidden" name={n("postal_code")} value="" />
    );

  // A hidden country hides what depends on it: without one, the postal code, city and region
  // cannot be labelled or checked. Their stored values still post (a save replaces the address).
  const countryHidden = st("country") === "hide";
  const addressAllHidden =
    countryHidden && (["line1", "line2", "line3"] as const).every((k) => st(k) === "hide");

  return (
    <FieldLayout value={rows ? "row" : "stack"}>
      <div
        className={
          rows
            ? "divide-y divide-border"
            : cn("@container flex flex-col", headings ? "gap-6" : "gap-4")
        }
      >
        {includeContact ? (
          // All four hidden (the buyer's inline form): only the stored values post.
          <section
            className={cn(
              "flex flex-col gap-4",
              (["first_name", "last_name", "company", "phone"] as const).every(
                (k) => st(k) === "hide",
              ) && "hidden",
            )}
          >
            {headings ? <h3 className="text-sm font-semibold">{contactHeading}</h3> : null}
            <div className={GRID}>
              {/* Only FIRST name is ever required. Last name stays optional even under
                `requireContactName`: mononyms are common in India, our largest launch
                market, and a form that refuses one is a form that loses the sale. */}
              {text("first_name", "First name", requireContactName, {
                maxLength: 100,
                autoComplete: `${ac} given-name`,
              })}
              {text("last_name", "Last name", false, {
                maxLength: 100,
                autoComplete: `${ac} family-name`,
              })}
              {text("company", "Company", false, {
                maxLength: 200,
                autoComplete: `${ac} organization`,
              })}
              {st("phone") === "hide" ? (
                keep("phone")
              ) : st("phone") === "read_only" ? (
                readOnly("phone", "Phone", a.phone ?? "", ["phone"])
              ) : (
                <PhoneField
                  name={n("phone")}
                  countries={countries}
                  defaultValue={a.phone}
                  countryCode={countryCode}
                  required={req("phone", requireRest)}
                  help="We store it as an international number."
                  autoComplete={`${ac} tel`}
                />
              )}
            </div>
          </section>
        ) : null}

        <section
          className={cn(rows ? "divide-y divide-border" : GRID, addressAllHidden && "hidden")}
        >
          {rows || !headings ? null : (
            <h3 className={cn("text-sm font-semibold", SPAN)}>Address</h3>
          )}

          {/* Country leads: it decides the region control, the postal label and its
            format, so asking for it first means the rest of the form is already
            correct by the time it is filled in. */}
          {countryHidden ? (
            <>
              {(["country", "postal_code", "city", "state_code", "state"] as const).map((k) => (
                <React.Fragment key={k}>{keep(k)}</React.Fragment>
              ))}
            </>
          ) : st("country") === "read_only" ? (
            readOnly("country", "Country", country?.name ?? a.country ?? "", ["country"])
          ) : (
            <Field
              name={n("country")}
              label="Country"
              required={req("country", requireCore)}
              className={rows ? undefined : undefined}
            >
              <Combobox
                name={n("country")}
                value={countryCode}
                onValueChange={(v: string) => {
                  // Clear the held subdivision HERE, not once the new country's list arrives.
                  // Deferring it leaves a window in which the form would post the PREVIOUS
                  // country's code against the new country — which the API rejects for a
                  // strict country and, worse, silently accepts for a lax one.
                  setCountryCode(v.toUpperCase());
                  setRegionCode("");
                  setStateText("");
                }}
                required={req("country", requireCore)}
                ariaLabel="Country"
                autoComplete={`${ac} country`}
                placeholder="Select a country…"
                searchPlaceholder="Search country or code…"
                emptyMessage="No matching country."
                // The ISO code is a search term, not a label: an operator who knows `SG`
                // should not have to remember whether we print "Singapore" or "Singapore,
                // Republic of". It stays out of the trigger text, which is the country name.
                options={countries.map((c) => ({ value: c.code, label: c.name, keywords: c.code }))}
              />
            </Field>
          )}

          {/* Country, postal code, then city and state (which the postal code fills), then
            the street lines: the order a buyer can answer without thinking. */}
          {countryHidden ? null : postalField}

          {countryHidden ? null : cityField}

          {countryHidden ? null : !countryCode ? (
            /* No country chosen: no region control — a "State" box above an unknown
               country cannot be validated or labelled correctly. The
               stored values still ride along, because a save REPLACES the address and the
               `requireCore={false}` surfaces (shipping, business profile) can submit
               without a country. */
            <>
              <input type="hidden" name={n("state_code")} value={regionCode} />
              <input type="hidden" name={n("state")} value={stateText} />
              {/* Autofill fills the region in the same pass as the country, before this
                  country's list exists: hold it until the list arrives. Unnamed, so it
                  never posts. */}
              <input
                autoComplete={`${ac} address-level1`}
                tabIndex={-1}
                aria-hidden="true"
                defaultValue=""
                onChange={(e) => setPendingRegion(e.target.value)}
                className="pointer-events-none absolute size-px opacity-0"
              />
            </>
          ) : regionState === "hide" ? (
            <>
              <input
                type="hidden"
                name={n("state_code")}
                value={
                  !hasSubdivisions
                    ? ""
                    : postalEdited
                      ? (lookup?.state_code ?? "")
                      : countryKept
                        ? (a.state_code ?? "")
                        : ""
                }
              />
              <input
                type="hidden"
                name={n("state")}
                value={
                  postalEdited ? (lookup?.state_name ?? "") : countryKept ? (a.state ?? "") : ""
                }
              />
            </>
          ) : regionState === "read_only" ? (
            readOnly("state_code", regionLabel(country), regionName || a.state || "", [
              "state_code",
              "state",
            ])
          ) : hasSubdivisions ? (
            /* The hidden input is a SIBLING of <Field>, not a second child of it.
               Field clones its child to inject `id` / `aria-invalid`, and a Fragment
               swallows both — the label's htmlFor then points at nothing and React
               warns about an `id` prop on React.Fragment. */
            <div className={rows ? undefined : "space-y-1.5"}>
              <Field
                name={n("state_code")}
                label={regionLabel(country)}
                required={regionRequired}
                error={
                  subsFailed
                    ? `We could not load the ${regionLabel(country).toLowerCase()} list.${regionCode ? " We keep the saved value." : ""}`
                    : undefined
                }
                help={
                  loadingSubs
                    ? "Loading…"
                    : country?.subdivision_strict
                      ? "We use it to calculate tax."
                      : "We use it to calculate tax. Select the closest match."
                }
              >
                <Combobox
                  name={n("state_code")}
                  value={regionCode}
                  onValueChange={(v: string) => {
                    followPostal.current.region = false;
                    setRegionCode(v);
                  }}
                  // Passed to the CONTROL, not just to <Field>. The label drew a required
                  // asterisk while the posted input was a plain hidden one, which the HTML
                  // spec bars from constraint validation — so "State *" was submittable
                  // empty on the very form whose value decides GST. Pre-existing; the old
                  // SelectField was not given `required` here either.
                  required={regionRequired}
                  ariaLabel={regionLabel(country)}
                  autoComplete={`${ac} address-level1`}
                  placeholder={`Select a ${regionLabel(country).toLowerCase()}…`}
                  searchPlaceholder={`Search ${regionLabel(country).toLowerCase()} or code…`}
                  emptyMessage={
                    loadingSubs ? "Loading…" : `No matching ${regionLabel(country).toLowerCase()}.`
                  }
                  options={regionOptions}
                />
              </Field>
              {/* The picker sets both columns, so the two can no longer disagree. */}
              <input type="hidden" name={n("state")} value={regionName} />
              {subsFailed ? (
                /* The only way forward when the list never arrived and nothing is stored.
                   Falling back to free text here is what nulled `state_code`; letting the
                   operator type a code by hand is worse, because a wrong one resolves no
                   place of supply and taxes the line at zero without erroring. */
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={reloadSubs}
                >
                  Retry
                </Button>
              ) : null}
            </div>
          ) : (
            /* This country genuinely has no subdivisions — the ONLY case that gets free
               text. `state_code` is cleared deliberately rather than omitted: the save
               replaces the address, so an absent field and an empty one mean the same
               thing to the API, and being explicit is what makes that reviewable. */
            <div className={rows ? undefined : "space-y-1.5"}>
              <Field name={n("state")} label={regionLabel(country)}>
                <Input
                  name={n("state")}
                  value={stateText}
                  onChange={(e) => {
                    followPostal.current.region = false;
                    setStateText(e.target.value);
                  }}
                  maxLength={100}
                  autoComplete={`${ac} address-level1`}
                />
              </Field>
              <input type="hidden" name={n("state_code")} value="" />
            </div>
          )}

          {text(
            "line1",
            "Address line 1",
            requireCore,
            {
              maxLength: 200,
              autoComplete: `${ac} address-line1`,
              placeholder: "Street address",
            },
            SPAN,
          )}

          {/* Collapsed, it still posts the stored (empty) value: saving REPLACES the address. */}
          {showLine2 || st("line2") === "hide" || st("line2") === "read_only" ? (
            text(
              "line2",
              "Address line 2",
              false,
              {
                maxLength: 200,
                autoComplete: `${ac} address-line2`,
                placeholder: "Apartment, suite, unit",
              },
              SPAN,
            )
          ) : (
            <div className={rows ? "px-5 py-3" : SPAN}>
              {keep("line2")}
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => setShowLine2(true)}
              >
                + Add apartment, suite or unit
              </Button>
            </div>
          )}

          {/* Line 3 is real (the engine stores it) but rarely used, so it starts
            collapsed rather than sitting empty on every form. It always renders
            once it has a value, because saving REPLACES the address. */}
          {st("line3") === "hide" || (st("line3") === "read_only" && !a.line3) ? (
            keep("line3")
          ) : st("line3") === "read_only" ? (
            readOnly("line3", "Address line 3", a.line3 ?? "", ["line3"], SPAN)
          ) : showLine3 ? (
            <Field
              name={n("line3")}
              label="Address line 3"
              required={req("line3", false)}
              className={SPAN}
            >
              <Input
                name={n("line3")}
                defaultValue={a.line3 ?? ""}
                required={req("line3", false)}
                maxLength={200}
                autoComplete={`${ac} address-line3`}
              />
            </Field>
          ) : (
            <div className={rows ? "px-5 py-3" : SPAN}>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => setShowLine3(true)}
              >
                + Add address line 3
              </Button>
            </div>
          )}
        </section>
      </div>
    </FieldLayout>
  );
}

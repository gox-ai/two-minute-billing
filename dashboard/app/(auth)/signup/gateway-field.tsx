"use client";

import { Field } from "@/components/form/field";
import { Input } from "@/components/ui/input";
import { SelectField, type SelectOption } from "@/components/ui/select-field";
import { useDefaultState } from "@/lib/use-default-state";

/** The gateway question. "Another gateway" asks for its name, so we learn which ones to add. */
export function GatewayField({
  options,
  defaultValue,
}: {
  options: SelectOption[];
  defaultValue?: string;
}) {
  const [gateway, setGateway] = useDefaultState(defaultValue ?? "");
  return (
    <>
      <Field name="gateway" label="Which payment gateway do you use?">
        <SelectField
          name="gateway"
          options={options}
          value={gateway}
          onValueChange={setGateway}
          placeholder="Select a gateway"
        />
      </Field>
      {gateway === "other" ? (
        <Field name="gateway_name" label="Name of your gateway">
          <Input name="gateway_name" required maxLength={100} placeholder="Cashfree" />
        </Field>
      ) : null}
    </>
  );
}

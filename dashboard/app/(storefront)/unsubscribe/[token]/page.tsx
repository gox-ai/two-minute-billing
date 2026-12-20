import { Check, MailX } from "lucide-react";
import { getUnsubscribeInfo } from "@/lib/unsubscribe-api";
import { BrandTheme, NoticeCard, StorefrontHeader } from "../../chrome";
import { unsubscribeAction } from "./actions";
import { UnsubscribeButton } from "./unsubscribe-button";

export const metadata = { title: "Unsubscribe from offers", robots: { index: false } };

/** The footer link of an offer email. Opening it changes nothing; the button does. */
export default async function UnsubscribePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const info = await getUnsubscribeInfo(token);
  if (!info)
    return (
      <NoticeCard icon={<MailX />} title="This link is not valid">
        Open the unsubscribe link in the email again. If it still does not work, contact the
        business that sent the email.
      </NoticeCard>
    );
  const brand = {
    name: info.business_name,
    logo_url: info.logo_url,
    icon_url: info.icon_url,
    brand_color: info.brand_color,
  };
  return (
    <BrandTheme brand={brand}>
      <div className="flex flex-col gap-4 sm:gap-5">
        <StorefrontHeader brand={brand} />
        {info.unsubscribed ? (
          <NoticeCard icon={<Check />} tone="success" title="You are unsubscribed">
            {info.business_name} sends {info.address} no more offers. You still get your invoices
            and receipts.
          </NoticeCard>
        ) : (
          <NoticeCard icon={<MailX />} title="Unsubscribe from offers">
            {info.business_name} will send {info.address} no more offers, such as a discount to come
            back. You still get your invoices and receipts.
            <UnsubscribeButton
              business={info.business_name}
              unsubscribe={unsubscribeAction.bind(null, token)}
            />
          </NoticeCard>
        )}
      </div>
    </BrandTheme>
  );
}

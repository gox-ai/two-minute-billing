-- Issued in India or not, for a gateway that knows that but not the country.
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS issued_in_india boolean;
-- RazorPay sets card.issuer only for an Indian bank. A card saved with its details read
-- (supports_international set) and no issuer is foreign; older rows stay unknown.
UPDATE payment_methods
   SET issued_in_india = (issuer_name IS NOT NULL)
 WHERE provider_key = 'razorpay'
   AND type = 'card'
   AND supports_international IS NOT NULL
   AND issued_in_india IS NULL;

<script setup lang="ts">
/** Footer for the marketing pages, from the same site map as the header, plus the comparisons. */
import MkLogo from "~/components/marketing/MkLogo.vue";
import MkCopy from "~/components/marketing/MkCopy.vue";
import MkCtaButton from "~/components/marketing/MkCtaButton.vue";
import { freeBandOf, type FreeBandSource } from "~/composables/useFreeBand";

interface FooterLink {
  label: string;
  to: string;
  target?: string;
  /** Not a page: the router must not take it (the RSS feed). */
  external?: boolean;
}

const repo = useRepoUrl();
const cookies = useCookieConsent();
// The call row's reason line. Pricing and Contact read the visitor's currency; follow it there.
const band = await useFreeBand();
const visitor = useNuxtData<FreeBandSource>("plans-visitor").data;
// A page priced in one currency (the India page: INR) names it in its page meta, so the call
// row agrees with the page. Same grouping as the page: ₹1,00,000 for INR (moneyLocale).
const route = useRoute();
const catalogue = useNuxtData<FreeBandSource>("plans").data;
const pageBand = computed(() => {
  const cur = route.meta.bandCurrency as string | undefined;
  const f = cur ? catalogue.value?.free.find((p) => p.currency === cur) : undefined;
  if (f?.bandMinor == null) return undefined;
  return new Intl.NumberFormat(moneyLocale(f.currency), {
    style: "currency",
    currency: f.currency,
    maximumFractionDigits: 0,
  }).format(f.bandMinor / 100);
});
const reason = computed(
  () =>
    `Free while you bill less than ${pageBand.value ?? freeBandOf(visitor.value) ?? band.value} a month. No credit card.`,
);

function toTop() {
  const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
  document.querySelector<HTMLElement>(".mk-site-header a")?.focus({ preventScroll: true });
}
// The footer lists the product in the order billing runs, not the header's menu groups.
const PRODUCT_ORDER = [
  "/product/subscriptions",
  "/product/checkout-portal",
  "/product/invoicing",
  "/product/payments",
  "/product/recovery",
  "/product/tax",
  "/product/reporting",
  "/product/ai-assistant",
];
const byOrder = (a: FooterLink, b: FooterLink) =>
  PRODUCT_ORDER.indexOf(a.to) - PRODUCT_ORDER.indexOf(b.to);
const columns: { label: string; to?: string; children: FooterLink[] }[] = [
  {
    // The heading links the overview; Integrations sits with Developers, Pricing with Company.
    label: "Product",
    to: "/product",
    children: PRODUCT.filter((l) => PRODUCT_ORDER.includes(l.to))
      .map(({ label, to }) => ({ label, to }))
      .sort(byOrder),
  },
  {
    // Business models first, then regions. "Developers" is its own column.
    label: "Solutions",
    children: ["By business model", "By region"].flatMap((g) =>
      SOLUTIONS.filter((l) => l.group === g).map(({ label, to }) => ({ label, to })),
    ),
  },
  {
    label: "Developers",
    children: [
      ...DEVELOPERS.map(({ label, to }) => ({ label, to })),
      { label: "Integrations", to: "/integrations" },
      ...(repo ? [{ label: "GitHub", to: repo, target: "_blank" }] : []),
    ],
  },
  {
    label: "Company",
    children: [...COMPANY.map(({ label, to }) => ({ label, to }))],
  },
];
const legal: FooterLink[] = [
  { label: "Privacy", to: "/privacy" },
  { label: "Terms", to: "/terms" },
  { label: "Sub-processors", to: "/sub-processors" },
  { label: "RSS feed", to: "/blog/rss.xml", external: true },
];
</script>

<template>
  <footer class="relative overflow-hidden border-t border-muted bg-default">
    <UContainer data-cta-location="footer">
      <div class="mk-foot-call">
        <p class="mk-foot-reason">{{ reason }}</p>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
          <MkCtaButton place="footer" />
          <UButton :to="DEMO_CTA.to" size="xl" color="neutral" variant="ghost">{{
            DEMO_CTA.label
          }}</UButton>
          <a href="#top" class="mk-foot-link ml-2" @click.prevent="toTop">Back to top</a>
        </div>
      </div>
    </UContainer>
    <UContainer class="flex flex-wrap justify-between gap-12 pt-16 pb-10">
      <div class="min-w-0 flex-[1_1_300px]">
        <NuxtLink to="/" class="inline-flex">
          <MkLogo class="h-14" />
        </NuxtLink>
        <p class="mt-4 max-w-sm text-lg leading-normal text-muted">
          Subscription billing on the gateway you already use. Run it on our Cloud, or self-host it.
        </p>
        <p class="mt-3 text-[0.9375rem] text-muted">
          <MkCopy kind="email" :value="SUPPORT_EMAIL" />
        </p>
        <UButton
          v-if="repo"
          :to="repo"
          target="_blank"
          icon="i-simple-icons-github"
          color="neutral"
          variant="outline"
          size="lg"
          aria-label="Two Minute Billing on GitHub"
          class="mt-5 max-sm:size-11 max-sm:justify-center"
        />
      </div>
      <nav
        aria-label="Footer"
        class="grid flex-[2_1_560px] grid-cols-2 gap-8 text-[0.9375rem] sm:grid-cols-4"
      >
        <div v-for="col in columns" :key="col.label">
          <ULink
            v-if="col.to"
            :to="col.to"
            class="flex min-h-6 w-fit items-center text-sm font-medium text-highlighted"
            >{{ col.label }}</ULink
          >
          <div v-else class="text-sm font-medium text-highlighted">{{ col.label }}</div>
          <ul class="mt-3.5 flex flex-col gap-0.5">
            <li v-for="l in col.children" :key="l.label">
              <ULink :to="l.to" :target="l.target" :external="l.external" class="mk-foot-link">{{
                l.label
              }}</ULink>
            </li>
          </ul>
        </div>
      </nav>
    </UContainer>
    <UContainer class="pb-10">
      <nav aria-label="Comparisons" class="border-t border-muted pt-6 text-[0.9375rem]">
        <ULink
          to="/compare"
          class="inline-flex min-h-6 items-center text-sm font-medium text-highlighted"
        >
          Compare
        </ULink>
        <ul class="mt-3.5 flex flex-wrap gap-x-6 gap-y-0.5">
          <li v-for="l in COMPARE" :key="l.to">
            <ULink :to="l.to" class="mk-foot-link">{{ l.label }}</ULink>
          </li>
        </ul>
      </nav>
    </UContainer>
    <UContainer class="flex flex-wrap items-center justify-between gap-4 pb-6 text-sm text-muted">
      <p>© {{ new Date().getFullYear() }} Two Minute Billing</p>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
        <ULink
          v-for="l in legal"
          :key="l.to"
          :to="l.to"
          :external="l.external"
          class="mk-foot-link"
          >{{ l.label }}</ULink
        >
        <button v-if="cookies.enabled" type="button" class="mk-foot-link" @click="cookies.show()">
          Cookie settings
        </button>
        <UColorModeButton class="max-sm:size-11 max-sm:justify-center" />
      </div>
    </UContainer>
  </footer>
</template>

<style scoped>
/* 4px above and below make each link a 27px target; the list gap shrank by the same 8px. */
.mk-foot-link {
  display: inline-block;
  padding-block: 0.25rem;
  color: var(--ui-text-toned);
  transition: color 0.15s ease;
}
.mk-foot-link:hover {
  color: var(--ui-primary);
}
.mk-foot-call {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1.25rem 2rem;
  padding-block: 2.5rem;
  border-bottom: 1px solid var(--ui-border-muted);
}
.mk-foot-reason {
  max-width: 36rem;
  font-size: 1.125rem;
  font-weight: 500;
  line-height: 1.4;
  color: var(--ui-text-highlighted);
}
</style>

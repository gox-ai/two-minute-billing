<script setup lang="ts">
/**
 * Open source: the license, self-hosting or Cloud, the install, upgrades and moving in.
 * Facts: README.md (Cloud or self-hosted, Quick start, Images, Upgrades), help guide
 * "Self-host with Docker", src/modules/migration/README.md. No version number is typed here.
 */
import MkBreadcrumbs from "~/components/marketing/MkBreadcrumbs.vue";
import MkByline from "~/components/marketing/MkByline.vue";
import MkCompanyRun from "~/components/marketing/MkCompanyRun.vue";
import MkCompanyTable from "~/components/marketing/MkCompanyTable.vue";
import MkCta from "~/components/marketing/MkCta.vue";
import MkCtaButton from "~/components/marketing/MkCtaButton.vue";
import MkFaq from "~/components/marketing/MkFaq.vue";
import MkFold from "~/components/marketing/MkFold.vue";
import MkIllustration from "~/components/marketing/MkIllustration.vue";
import MkKit from "~/components/marketing/MkKit.vue";
import MkLink from "~/components/marketing/MkLink.vue";
import MkReveal from "~/components/marketing/MkReveal.vue";

definePageMeta({ layout: "marketing", header: false, footer: false });

const freeBand = await useFreeBand();
const offers = await useCatalogOffers();
const repo = useRepoUrl();

const pageDates = useState<{ path: string; m?: string } | null>("tm-page-seo");
const checked = computed(() => pageDates.value?.m?.slice(0, 10));

const ways = computed(() => [
  ["Features", "Every feature, no limits on customers or volume", "Every feature, the same engine"],
  [
    "Price",
    "Free under the AGPL-3.0. No fee to us",
    `Free while you bill less than ${freeBand.value} a month, then a fixed monthly fee. Never a share of revenue`,
  ],
  [
    "Who runs it",
    "You: your servers, database and network",
    "We run the hosting, upgrades and monitoring",
  ],
  ["Sign-up", "By invitation to your organization", "Public sign-up"],
  [
    "Support",
    "Contact us about support for your install",
    "Email support, and in-app chat with Billy that hands off to a person",
  ],
]);

const services = [
  ["postgres", "Postgres 17", "Your data. Never published on a port."],
  ["init", "Engine image", "Runs once: database roles, the schema and your first admin."],
  ["api", "Engine image", "The API, behind the proxy."],
  ["worker", "Engine image", "The billing clock. Keep one."],
  [
    "dashboard",
    "Dashboard image",
    "Dashboard, hosted checkout and customer portal. It never connects to the database.",
  ],
  ["proxy", "Caddy 2", "HTTPS for both host names. The only service with published ports."],
];

const licenses = [
  ["Billing engine", "AGPL-3.0"],
  ["Dashboard, checkout and portal", "AGPL-3.0"],
  ["Documentation", "AGPL-3.0"],
  ["TypeScript API client", "MIT"],
  ["Command line", "MIT"],
];

const reasons = [
  {
    icon: "i-lucide-scan-search",
    title: "Read the rules",
    body: "The code that decides what your customers are charged is code you can read and test.",
  },
  {
    icon: "i-lucide-door-open",
    title: "No lock-in",
    body: "Your billing does not depend on us. The code that runs it is yours to run.",
  },
  {
    icon: "i-lucide-server",
    title: "Your data stays put",
    body: "Self-hosted, your billing data stays on your own infrastructure.",
  },
];

const notFor = [
  "A one-person freelancer who sends a few invoices a month: an invoice app is simpler.",
  "A hosting company that bills for servers and domains: we bill subscriptions, not hosting accounts.",
  "A team that needs a published support SLA for self-hosting: there is none today. Contact us to talk about support.",
];

const faq = [
  {
    label: "Is Two Minute Billing open-source billing software?",
    content:
      "Yes. The billing engine, the dashboard and the docs are licensed under the AGPL-3.0, and the TypeScript API client and the command line under MIT.",
  },
  {
    label: "Where is the code?",
    content:
      "In the public repository on GitHub. Each release lists its changes and publishes signed container images.",
  },
  {
    label: "Is the self-hosted version limited?",
    content: "No. It has every feature, with no limits on customers, businesses or billing volume.",
  },
  {
    label: "What does the AGPL-3.0 ask of me?",
    content:
      "If you run a modified version as a network service, you must offer its source to that service's users. The API client and the command line are MIT licensed, so you can embed them in any application.",
  },
  {
    label: "What does it need to run?",
    content:
      "A server with Docker and Compose v2. The stack runs Postgres, the API, the billing worker, the dashboard and Caddy for HTTPS. The billing clock is a job queue inside Postgres, so there is no separate queue service.",
  },
  {
    label: "How do I upgrade?",
    content:
      "Run the upgrade script. It backs up first, checks out the newest release, pulls it and starts it. There is no downgrade, so keep the backup.",
  },
  {
    label: "Can I move from another billing tool?",
    content:
      "Yes. Use the open-source command-line importer or CSV import in the dashboard. On Cloud, we move you, free.",
    link: { text: "CSV import", to: "/help/guides/import-your-data" },
  },
  {
    label: "Does self-hosted send my data anywhere?",
    content:
      "Your billing data stays on your servers. The services you connect, such as your payment gateway, your mail server or an AI model provider you select, get what you send them.",
  },
  {
    label: "Can I get help running it?",
    content: "Yes. Contact us about support for self-hosted installs.",
  },
];

useMarketingSeo({
  title: "Open source billing software",
  crumb: "Open source",
  description:
    "Open source billing software under the AGPL-3.0. Self-host with Docker, with every feature and no limits, or run the same engine on our Cloud.",
  og: {
    headline: "Open source billing",
    title: "Open source billing software you can run yourself",
    description: "AGPL-3.0. Every feature. No limits.",
  },
  faq,
  offers,
});

const reason = computed(
  () => `Free while you bill less than ${freeBand.value} a month. No credit card.`,
);
const points = [
  "Every feature is available in live mode, even when you pay nothing.",
  "The same open-source engine you can self-host",
  "Your monthly price varies by billing range. We never take a share of revenue.",
];
const topics = {
  ways: "self-hosted or Cloud",
  install: "the install",
  upgrades: "upgrades and signed images",
  license: "the licenses",
  moving: "moving in",
  fit: "who it is not for",
  faq: "the open-source questions",
};
</script>

<template>
  <div class="os">
    <!-- 1. Hero -->
    <MkFold name="hero" surface="plain" job="hook" still class="mk-hero cmp-hero">
      <UContainer class="cmp-hero-grid">
        <div>
          <MkBreadcrumbs />
          <MkByline class="mt-3" />
          <h1 class="mk-h1 mt-4 text-highlighted">
            Open source billing software you can run yourself, or on our Cloud
          </h1>
          <p class="cmp-lede">
            Two Minute Billing is open source billing software for subscriptions: the billing
            engine, the dashboard and the docs are under the AGPL-3.0. Self-host it with Docker and
            Postgres, with every feature, no limit on customers or volume and no fee to us. Or run
            the same engine on <MkLink to="/pricing">our Cloud</MkLink>.
          </p>
          <div class="mt-7 flex flex-wrap items-start gap-x-3 gap-y-3">
            <MkCtaButton place="hero" :reason="reason" class="items-start" />
            <UButton
              v-if="repo"
              :to="repo"
              target="_blank"
              size="xl"
              color="neutral"
              variant="ghost"
              icon="i-simple-icons-github"
              >View on GitHub</UButton
            >
          </div>
        </div>
        <div class="cmp-in-assemble">
          <MkIllustration
            name="IllPageHubOpenSource"
            :width="600"
            :height="460"
            alt="The open-source billing engine runs with Postgres, which also holds its job queue. It serves the dashboard, the hosted checkout and portal, and the documentation under the AGPL-3.0, and the TypeScript API client under MIT."
            eager
          />
        </div>
      </UContainer>
    </MkFold>

    <!-- 2. Self-hosted or Cloud -->
    <MkFold id="ways" name="ways" surface="tint" job="compare" :data-checked="checked">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Self-hosted or Cloud</p>
          <h2 class="mk-h2 text-highlighted">The same engine, and you choose who runs it</h2>
          <p>
            The features are the same either way. The difference is who keeps it running, how people
            join and what you pay. Cloud prices are on the
            <MkLink to="/pricing">pricing page</MkLink>.
          </p>
        </div>
        <MkCompanyTable
          caption="Self-hosted and Cloud compared"
          :head="['', 'Self-hosted', 'Cloud']"
          :rows="ways"
          source="the repository README"
          :source-to="repo"
          :checked="checked"
        />
      </UContainer>
    </MkFold>

    <!-- 3. Install, and what runs -->
    <MkFold id="install" name="install" surface="plain" job="show">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Install</p>
          <h2 class="mk-h2 text-highlighted">Install with Docker Compose in three steps</h2>
          <p>
            One settings script and one command give you Postgres, the schema, the API, the billing
            worker, the dashboard, HTTPS through Caddy and your first admin login. For a try-out,
            load the demo data: three businesses with over a year of billing history. Every detail
            is in the
            <MkLink to="/help/developers/getting-started/self-host-docker">self-host guide</MkLink>.
          </p>
        </div>
        <div class="os-install">
          <MkCompanyRun />
          <MkCompanyTable
            caption="The services a Docker install runs"
            :head="['Service', 'Image', 'What it does']"
            :rows="services"
            source="the self-host guide"
            source-to="/help/developers/getting-started/self-host-docker"
            :checked="checked"
          />
        </div>
      </UContainer>
    </MkFold>

    <!-- 4. Upgrades, backups and signed images -->
    <MkFold id="upgrades" name="upgrades" surface="dark" job="reassure" class="mk-band cmp-band">
      <UContainer class="os-two">
        <div>
          <h2 class="mk-h2">Signed images for every release</h2>
          <p class="cmp-band-p">
            Each release publishes two images, one for the engine and one for the dashboard, built
            from the release tag for linux/amd64 and linux/arm64. Each has an SBOM and build
            provenance, and is signed with cosign, so you can check that it came from the
            repository's release workflow.
          </p>
          <ul>
            <li>
              <UIcon name="i-lucide-file-check" class="mt-1 size-4 shrink-0" />
              <span>An SBOM lists what is inside each image.</span>
            </li>
            <li>
              <UIcon name="i-lucide-badge-check" class="mt-1 size-4 shrink-0" />
              <span>A cosign signature ties the image to the release workflow.</span>
            </li>
          </ul>
        </div>
        <div>
          <h2 class="mk-h2">Upgrades that back up first</h2>
          <p class="cmp-band-p">
            Any release upgrades straight to any later one. The upgrade script backs up, checks out
            the newest release, pulls it and starts it, and the database changes apply before the
            API restarts. A dry run shows the plan first. The
            <MkLink to="/help/developers/getting-started/self-host-docker">upgrade steps</MkLink>
            list every flag.
          </p>
          <ul>
            <li>
              <UIcon name="i-lucide-minus" class="mt-1 size-4 shrink-0" />
              <span>There is no downgrade, so keep the backup.</span>
            </li>
            <li>
              <UIcon name="i-lucide-minus" class="mt-1 size-4 shrink-0" />
              <span
                >Back up your two settings files with the database: without them, stored gateway
                credentials and API keys stop working.</span
              >
            </li>
            <li>
              <UIcon name="i-lucide-minus" class="mt-1 size-4 shrink-0" />
              <span>You run the monitoring. Logs are JSON on standard output.</span>
            </li>
          </ul>
        </div>
      </UContainer>
    </MkFold>

    <!-- 5. Why open source, and the licenses -->
    <MkFold id="license" name="license" surface="tint" job="prove">
      <UContainer class="os-lic">
        <div>
          <p class="mk-kicker">Why open source</p>
          <h2 class="mk-h2 text-highlighted">Billing code you can read, run and keep</h2>
          <p class="os-p">
            A billing system holds your customers, your prices and your revenue history. The
            <a
              href="https://www.gnu.org/licenses/agpl-3.0.html"
              target="_blank"
              rel="noopener"
              class="os-a"
              >AGPL-3.0</a
            >
            asks one thing: if you run a modified version as a network service, offer its source to
            that service's users. The
            <MkLink to="/help/developers/getting-started/sdks">API client</MkLink> is MIT, so you
            can embed it. If you would rather not run it,
            <MkLink to="/security">see how Cloud protects your billing data</MkLink>.
          </p>
          <ul class="os-reasons">
            <li v-for="r in reasons" :key="r.title">
              <span class="mk-tile size-10!" aria-hidden="true"
                ><UIcon :name="r.icon" class="size-5"
              /></span>
              <span>
                <b>{{ r.title }}.</b> {{ r.body }}
              </span>
            </li>
          </ul>
        </div>
        <MkCompanyTable
          caption="The license of each part"
          :head="['Part', 'License']"
          :rows="licenses"
          source="the LICENSE and package files in the repository"
          :source-to="repo"
          :checked="checked"
        />
      </UContainer>
    </MkFold>

    <!-- 6. Moving in -->
    <MkFold id="moving" name="moving" surface="plain" job="relief">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Moving in</p>
          <h2 class="mk-h2 text-highlighted">Bring your customers and subscriptions with you</h2>
          <p>
            Switching is the most common reason to look at a new billing system, so the importer is
            open source too. See how we
            <MkLink to="/compare">compare with other billing software</MkLink> before you move.
          </p>
        </div>
        <ul class="os-move">
          <li>
            <UIcon name="i-lucide-terminal" class="os-move-ico" />
            <h3>The command-line importer</h3>
            <p>
              Reads an export file and takes over renewals from the current term end, so nobody is
              charged twice. It ships with the open-source engine.
            </p>
          </li>
          <li>
            <UIcon name="i-lucide-file-spreadsheet" class="os-move-ico" />
            <h3>CSV import in the dashboard</h3>
            <p>
              Plans, customers with their saved cards, subscriptions and invoices. Check every row
              first, and <MkLink to="/help/guides/import-your-data">undo an import</MkLink> if you
              need to.
            </p>
          </li>
          <li>
            <UIcon name="i-lucide-truck" class="os-move-ico" />
            <h3>On Cloud, we move you</h3>
            <p>
              Tell us what you bill on today, and we move your data for you, free.
              <ULink to="/contact" class="os-a">Contact us</ULink> to start.
            </p>
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 7. Not for you if -->
    <MkFold id="fit" name="fit" surface="tint" job="reassure">
      <UContainer>
        <div class="cmp-head">
          <p class="mk-kicker">Fit</p>
          <h2 class="mk-h2 text-highlighted">When it is not for you</h2>
          <p>
            Two Minute Billing is built for subscription businesses that bill through their own
            <MkLink to="/integrations">payment gateway</MkLink>. Three cases where it is the wrong
            tool:
          </p>
        </div>
        <ul class="os-not">
          <li v-for="n in notFor" :key="n">
            <UIcon name="i-lucide-arrow-right" class="mt-1 size-4 shrink-0" />
            <span>{{ n }}</span>
          </li>
        </ul>
      </UContainer>
    </MkFold>

    <!-- 8. FAQ -->
    <MkFaq
      id="faq"
      box
      :items="faq"
      title="Open-source billing questions"
      data-fold="faq"
      data-surface="plain"
      data-job="answer"
    />

    <!-- 9. Close -->
    <MkCta
      place="close"
      title="Start free on Cloud, and self-host when you want to"
      accent="self-host"
      description="Try every feature free on Cloud. Self-host it whenever it suits you."
      shot="/product/home-dashboard-2026-11-11"
      data-fold="close"
      data-surface="tint"
      data-job="act"
    />

    <!-- Data sources: attributions for the reference data the engine ships with -->
    <section id="data-sources" class="os-src">
      <MkReveal
        ><UContainer class="mk-r">
          <h2 class="mk-h3 text-highlighted">Data sources</h2>
          <ul>
            <li>
              Countries, states and address formats:
              <ULink
                to="https://github.com/dr5hn/countries-states-cities-database"
                target="_blank"
                class="os-a"
                >countries-states-cities-database</ULink
              >,
              <ULink
                to="https://opendatacommons.org/licenses/odbl/1-0/"
                target="_blank"
                class="os-a"
                >ODbL-1.0</ULink
              >
            </li>
            <li>
              Postal codes, cities and states:
              <ULink to="https://www.geonames.org/" target="_blank" class="os-a">GeoNames</ULink>,
              <ULink to="https://creativecommons.org/licenses/by/4.0/" target="_blank" class="os-a"
                >CC BY 4.0</ULink
              >
            </li>
          </ul>
        </UContainer></MkReveal
      >
    </section>

    <MkKit title="Start free on Cloud" :reason="reason" :points="points" :topics="topics" />
  </div>
</template>

<style scoped>
.os :deep(.cmp-head > p),
.os-two p,
.os-two li,
.os-p {
  max-width: 65ch;
}
.os-two {
  display: grid;
  gap: 3rem;
}
@media (min-width: 1024px) {
  .os-two {
    grid-template-columns: 1fr 1fr;
    gap: 4rem;
  }
}
.os-two ul {
  display: grid;
  gap: 0.75rem;
  margin-top: 1.25rem;
}
.os-two li {
  display: flex;
  gap: 0.5rem;
  line-height: 1.55;
  color: var(--mk-night-body);
}
.os-two li :deep(svg) {
  color: var(--mk-night-label);
}
.os-install {
  display: grid;
  gap: 1.5rem;
}
@media (min-width: 1024px) {
  .os-install {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    align-items: start;
    gap: 2.5rem;
  }
}
.os-lic {
  display: grid;
  gap: 2.5rem;
}
@media (min-width: 1024px) {
  .os-lic {
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
    align-items: center;
    gap: 4rem;
  }
}
.os-p {
  margin-top: 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.os-reasons {
  display: grid;
  gap: 1rem;
  margin-top: 1.5rem;
}
.os-reasons li {
  display: flex;
  align-items: flex-start;
  gap: 0.875rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-toned);
}
.os-reasons b {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.os-move {
  display: grid;
  gap: 1.5rem;
}
@media (min-width: 768px) {
  .os-move {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 2rem;
  }
}
.os-move li {
  padding-top: 1.25rem;
  border-top: 1px solid var(--ui-border);
}
.os-move-ico {
  width: 1.5rem;
  height: 1.5rem;
  color: var(--ui-primary);
}
.os-move h3 {
  margin-top: 0.75rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.os-move p {
  margin-top: 0.375rem;
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--ui-text-muted);
}
.os-a {
  color: var(--ui-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.os-not {
  display: grid;
  gap: 0.875rem;
  max-width: 48rem;
}
.os-not li {
  display: flex;
  gap: 0.625rem;
  font-size: 1rem;
  line-height: 1.6;
  color: var(--ui-text-toned);
}
.os-not :deep(svg) {
  color: var(--ui-text-dimmed);
}
.os-src {
  padding-block: 2.5rem 3.5rem;
  border-top: 1px solid var(--ui-border);
}
.os-src ul {
  display: grid;
  gap: 0.5rem;
  margin-top: 1rem;
  font-size: 0.875rem;
  color: var(--ui-text-muted);
}
</style>

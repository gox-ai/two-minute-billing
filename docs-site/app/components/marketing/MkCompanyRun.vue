<script setup lang="ts">
/**
 * /open-source's own tool: the first three steps on your own server or on Cloud, side by side
 * in one card. The choice is in the address (?run=self|cloud), so a shared link opens on it.
 * Self-hosted steps: help guide "Self-host with Docker".
 */
import MkHint from "./MkHint.vue";

type Run = "self" | "cloud";
const route = useRoute();
const kit = useGrowthKit();
const isRun = (q: unknown): q is Run => q === "self" || q === "cloud";
const run = ref<Run>(isRun(route.query.run) ? route.query.run : "self");

const STEPS: Record<Run, { title: string; body: string; code?: string }[]> = {
  self: [
    {
      title: "Write the settings",
      body: "The script writes the settings and shows your first admin's password once.",
      code: "./init-env.sh",
    },
    {
      title: "Point DNS at the server",
      body: "Two host names, one for the dashboard and one for the API. Caddy gets the certificates.",
    },
    {
      title: "Start it",
      body: "Postgres, the schema, the API, the billing worker and the dashboard start in order.",
      code: "docker compose up -d",
    },
  ],
  cloud: [
    {
      title: "Sign up",
      body: "No credit card. The Free plan has every feature.",
    },
    {
      title: "Connect a gateway",
      body: "Start with the test gateway, then connect your own gateway account.",
    },
    {
      title: "Bill a test customer",
      body: "Watch the invoice, the payment and the webhooks, then go live.",
    },
  ],
};

function pick(r: Run) {
  run.value = r;
  kit.state.value.picked = r === "self" ? "self-hosting" : "Cloud";
  const u = new URL(location.href);
  u.searchParams.set("run", r);
  // Not router.replace: a query change must not scroll or re-run the page.
  window.history.replaceState(window.history.state, "", u);
  kit.event("run_pick", "install", { run: r });
}
watch(
  () => route.query.run,
  (q) => {
    if (isRun(q)) run.value = q;
  },
);
</script>

<template>
  <div class="mk-crun">
    <div class="mk-crun-head">
      <MkHint
        id="run"
        text="Select where it runs"
        controls=".mk-crun-seg button"
        class="mk-crun-hint"
      />
      <div class="mk-crun-seg" role="group" aria-label="Where it runs">
        <button type="button" :aria-pressed="run === 'self'" @click="pick('self')">
          <UIcon name="i-lucide-server" class="size-4" /> On your server
        </button>
        <button type="button" :aria-pressed="run === 'cloud'" @click="pick('cloud')">
          <UIcon name="i-lucide-cloud" class="size-4" /> On Cloud
        </button>
      </div>
      <p class="mk-crun-need">
        {{
          run === "self"
            ? "You need Docker with Compose v2 and openssl. No Node.js on the host."
            : "You need an email address. We run the hosting, upgrades and monitoring."
        }}
      </p>
    </div>
    <ol class="mk-crun-steps" aria-live="polite">
      <li v-for="(s, i) in STEPS[run]" :key="s.title">
        <span class="mk-crun-n" aria-hidden="true">{{ i + 1 }}</span>
        <div class="min-w-0">
          <p class="mk-crun-t">{{ s.title }}</p>
          <p class="mk-crun-b">{{ s.body }}</p>
          <code v-if="s.code" class="mk-crun-code">{{ s.code }}</code>
        </div>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.mk-crun {
  padding: 1.5rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.875rem;
  background: var(--mk-card);
}
.mk-crun-head {
  position: relative;
}
.mk-crun-hint {
  position: absolute;
  bottom: calc(100% + 0.25rem);
  left: 0;
}
.mk-crun-seg {
  display: inline-flex;
  gap: 0.25rem;
  padding: 0.25rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-bg-elevated);
}
.mk-crun-seg button {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-height: 2.5rem;
  padding: 0 1rem;
  border-radius: 999px;
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--ui-text-muted);
}
.mk-crun-seg button[aria-pressed="true"] {
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
  box-shadow: 0 1px 3px color-mix(in oklab, var(--ui-text) 18%, transparent);
}
.mk-crun-seg button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.mk-crun-need {
  margin-top: 0.75rem;
  font-size: 0.875rem;
  color: var(--ui-text-muted);
}
.mk-crun-steps {
  display: grid;
  gap: 1rem;
  margin-top: 1.25rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--ui-border);
}
.mk-crun-steps li {
  display: flex;
  gap: 0.875rem;
}
.mk-crun-n {
  display: grid;
  flex: none;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 999px;
  background: color-mix(in oklab, var(--ui-primary) 12%, transparent);
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--ui-primary);
}
.mk-crun-t {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}
.mk-crun-b {
  margin-top: 0.125rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--ui-text-muted);
}
.mk-crun-code {
  display: inline-block;
  margin-top: 0.5rem;
  padding: 0.25rem 0.625rem;
  border-radius: 0.375rem;
  background: var(--ui-bg-elevated);
  font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8125rem;
  color: var(--ui-text-highlighted);
}
</style>

<script setup lang="ts">
/**
 * A short FAQ block: the heading on the left, the questions on the right. Answers are plain
 * sentences; anything longer belongs in the docs. Closed answers stay in the HTML, so the page's
 * FAQ schema describes text that is on it.
 *
 * `box` draws the numbered FAQ box: "N questions", Expand all and Collapse all, each question an
 * <h3>, then the ask card ("Ask your question" opens MkCallDialog on a kit page). An item's
 * `link` turns those words of its answer into a link; the answer text stays the same.
 */
import MkLink from "./MkLink.vue";
import MkReveal from "./MkReveal.vue";

interface FaqEntry {
  label: string;
  content: string;
  link?: { text: string; to: string };
}

const props = defineProps<{
  items: FaqEntry[];
  title?: string;
  box?: boolean;
  /** Box mode: the box spans the full content width. */
  wide?: boolean;
  /** Box mode: the ask card's button target. */
  askTo?: string;
}>();

const list = ref<HTMLElement>();
function all(open: boolean) {
  list.value?.querySelectorAll("details").forEach((d) => (d.open = open));
}
/** The answer split around its link: [before, link, after]. */
function parts(it: FaqEntry): [string, FaqEntry["link"], string] {
  const i = it.link ? it.content.indexOf(it.link.text) : -1;
  if (!it.link || i < 0) return [it.content, undefined, ""];
  return [it.content.slice(0, i), it.link, it.content.slice(i + it.link.text.length)];
}
const pad = (n: number) => String(n).padStart(2, "0");
</script>

<template>
  <section v-if="!props.box" class="py-16 lg:py-24">
    <div
      class="mx-auto grid max-w-(--ui-container) gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16 lg:px-8"
    >
      <h2 class="mk-h2 text-highlighted">{{ title ?? "Frequently asked questions" }}</h2>
      <UAccordion
        :items="items"
        :unmount-on-hide="false"
        default-value="0"
        class="mk-faq w-full"
        :ui="{
          root: 'flex flex-col',
          trigger: 'min-h-14 py-4 text-base font-medium text-highlighted',
          body: 'pb-5 text-[0.9375rem] leading-relaxed text-muted',
        }"
      >
        <template #trailing="{ open }">
          <UIcon
            :name="open ? 'i-lucide-minus' : 'i-lucide-plus'"
            class="ms-auto size-5 shrink-0"
            :class="open ? 'text-highlighted' : 'text-muted'"
          />
        </template>
      </UAccordion>
    </div>
  </section>

  <section v-else class="mk-faqbox-fold">
    <MkReveal>
      <div class="mk-r mx-auto max-w-(--ui-container) px-4 sm:px-6 lg:px-8">
        <h2 class="mk-h2 max-w-[44rem] text-highlighted">
          {{ title ?? "Frequently asked questions" }}
        </h2>
        <div class="mt-10" :class="props.wide ? '' : 'max-w-[52rem]'">
          <div class="mk-faqbox">
            <div class="mk-faqbox-head" data-md="skip">
              <span class="mk-label">{{ items.length }} questions</span>
              <span class="flex">
                <button type="button" class="mk-faqbox-all" @click="all(true)">Expand all</button>
                <button type="button" class="mk-faqbox-all" @click="all(false)">
                  Collapse all
                </button>
              </span>
            </div>
            <ol ref="list" class="mk-faqbox-list">
              <li v-for="(it, i) in items" :key="it.label">
                <details :open="i === 0">
                  <summary>
                    <span class="mk-faqbox-n" data-md="skip">{{ pad(i + 1) }}</span>
                    <h3>{{ it.label }}</h3>
                    <span class="mk-faqbox-pm" aria-hidden="true" />
                  </summary>
                  <p>
                    {{ parts(it)[0]
                    }}<MkLink v-if="parts(it)[1]" :to="parts(it)[1]!.to" :preview="false">{{
                      parts(it)[1]!.text
                    }}</MkLink
                    >{{ parts(it)[2] }}
                  </p>
                </details>
              </li>
            </ol>
          </div>
          <div class="mk-faqbox-ask">
            <p>Still have a question? Send it to our team.</p>
            <UButton
              :to="askTo ?? '/contact'"
              color="neutral"
              variant="outline"
              size="lg"
              class="bg-default"
              data-cta="faq-ask"
              data-cta-kind="ask"
              >Ask your question</UButton
            >
          </div>
        </div>
      </div>
    </MkReveal>
  </section>
</template>

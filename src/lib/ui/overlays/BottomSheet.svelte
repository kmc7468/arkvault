<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";
  import { fade, fly } from "svelte/transition";
  import { DragToClose } from "../gestures/drag-to-close.svelte.ts";
  import AdaptiveDiv from "../layout/AdaptiveDiv.svelte";

  interface Props {
    children: Snippet;
    class?: ClassValue;
    isOpen: boolean;
    isTall?: boolean; // Keeps the height regardless of the content
    onclose?: () => void;
    title?: string;
    titleSuffix?: string; // Never truncated
  }

  let {
    children,
    class: className,
    isOpen = $bindable(),
    isTall = false,
    onclose,
    title,
    titleSuffix,
  }: Props = $props();

  const close = () => {
    if (onclose) {
      onclose();
    } else {
      isOpen = false;
    }
  };

  const drag = new DragToClose(close);
</script>

{#if isOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div onclick={close} class="fixed inset-0 z-20 flex items-end justify-center">
    <div class="absolute inset-0 bg-scrim" transition:fade|global={{ duration: 100 }}></div>
    <AdaptiveDiv class="z-10 w-full p-2">
      <div
        onclick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        transition:fly|global={{ y: 100, duration: 200 }}
        onintrostart={() => drag.reset()}
      >
        <div
          {@attach drag.attach}
          class={[
            "flex max-h-[80dvh] flex-col overflow-hidden rounded-4xl bg-raised pt-3 pb-4 [--backdrop:var(--color-raised)]",
            isTall && "h-165",
          ]}
          style:transition={drag.transition}
          style:transform="translateY({drag.offset}px)"
        >
          <div class="mx-auto mb-2 h-1 w-9 shrink-0 rounded-full bg-outline"></div>
          {#if title}
            <div class="flex h-12 shrink-0 items-center px-4">
              <h2 class="flex min-w-0 text-lg font-semibold">
                <span class="truncate">{title}</span>
                {#if titleSuffix}
                  <span class="shrink-0">{titleSuffix}</span>
                {/if}
              </h2>
            </div>
          {/if}
          <div class={["grow overflow-y-auto overscroll-contain", className]}>
            {@render children()}
          </div>
        </div>
      </div>
    </AdaptiveDiv>
  </div>
{/if}

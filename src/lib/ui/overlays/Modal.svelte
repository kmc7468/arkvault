<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";
  import { fade } from "svelte/transition";
  import AdaptiveDiv from "../layout/AdaptiveDiv.svelte";

  interface Props {
    children: Snippet;
    class?: ClassValue;
    isOpen: boolean;
    onclose?: () => void;
  }

  let { children, class: className, isOpen = $bindable(), onclose }: Props = $props();
</script>

{#if isOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div onclick={onclose || (() => (isOpen = false))} class="fixed inset-0 z-20">
    <!-- Faded separately, as the blur doesn't work inside a translucent element -->
    <div class="absolute inset-0 bg-scrim" transition:fade|global={{ duration: 100 }}></div>
    <AdaptiveDiv class="relative flex h-full items-center justify-center px-6">
      <div
        onclick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        class={["w-full max-w-md rounded-4xl px-5 pt-6 pb-5 glass glass-strong", className]}
        transition:fade|global={{ duration: 100 }}
      >
        {@render children()}
      </div>
    </AdaptiveDiv>
  </div>
{/if}

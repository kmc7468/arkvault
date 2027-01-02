<script lang="ts">
  import { fly } from "svelte/transition";
  import AdaptiveDiv from "../layout/AdaptiveDiv.svelte";
  import { closeToast, getToasts } from "./toast.svelte.ts";
</script>

<!-- Above the bottom bar, or in its place if there is none -->
<div
  class="pointer-events-none fixed inset-x-0 bottom-4 z-50 transition-[bottom] [:root:has([data-bottom=bar]):not(:has([data-bottom=empty]))_&]:bottom-23.5"
>
  <AdaptiveDiv class="flex flex-col gap-y-2 px-3">
    {#each getToasts() as toast (toast.id)}
      <div
        role="alert"
        transition:fly={{ y: 8, duration: 200 }}
        class="flex min-h-13 items-center gap-x-2 rounded-[1.625rem] bg-inverse pr-1.5 pl-5 text-sm font-medium break-keep text-on-inverse shadow-[0_8px_24px_rgb(8_30_28/0.24)]"
      >
        <p class="grow py-3 pr-3.5">{toast.message}</p>
        {#if toast.action}
          {@const { label, onclick } = toast.action}
          <button
            onclick={() => {
              closeToast(toast.id);
              onclick();
            }}
            class="pointer-events-auto h-11 shrink-0 rounded-full px-3.5 font-semibold text-inverse-accent"
          >
            {label}
          </button>
        {/if}
      </div>
    {/each}
  </AdaptiveDiv>
</div>

<script lang="ts">
  import AdaptiveDiv from "../layout/AdaptiveDiv.svelte";
  import Toast from "./Toast.svelte";
  import { getToasts } from "./toast.svelte.ts";
</script>

<!-- Above the bottom bar, or in its place if there is none -->
<div
  class="pointer-events-none fixed inset-x-0 bottom-4 z-50 transition-[bottom] [:root:has([data-bottom=bar]):not(:has([data-bottom=empty]))_&]:bottom-23.5"
>
  <AdaptiveDiv class="flex flex-col gap-y-2 px-3">
    {#each getToasts() as toast (toast.id)}
      <Toast {toast} />
    {/each}
  </AdaptiveDiv>
</div>

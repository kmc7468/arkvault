<script lang="ts">
  import { getFileViewMode, setFileViewMode } from "#lib/features/filesystem/index.ts";

  import IconGridView from "~icons/material-symbols/grid-view-rounded";
  import IconViewList from "~icons/material-symbols/view-list-rounded";

  let isGrid = $derived(getFileViewMode() === "grid");
</script>

<button
  onclick={() => setFileViewMode(isGrid ? "list" : "grid")}
  aria-label={isGrid ? "목록으로 보기" : "썸네일로 보기"}
  class="flex size-11 shrink-0 items-center justify-center rounded-full text-2xl text-muted active:bg-fill"
>
  {#if isGrid}
    <IconViewList />
  {:else}
    <IconGridView />
  {/if}
</button>

<script lang="ts">
  import { getFileViewMode, setFileViewMode } from "#lib/features/filesystem/index.ts";

  import IconGridView from "~icons/material-symbols/grid-view-outline";
  import IconViewList from "~icons/material-symbols/view-list-outline";

  let isGrid = $derived(getFileViewMode() === "grid");
</script>

<button
  onclick={() => setFileViewMode(isGrid ? "list" : "grid")}
  aria-label={isGrid ? "목록으로 보기" : "썸네일로 보기"}
  class="shrink-0 rounded-full p-1 text-xl text-gray-700 active:bg-gray-100"
>
  {#if isGrid}
    <IconViewList />
  {:else}
    <IconGridView />
  {/if}
</button>

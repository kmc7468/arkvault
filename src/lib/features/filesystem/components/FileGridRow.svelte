<script module lang="ts">
  const COLUMNS = 3;
  const GAP = 8;
  const HORIZONTAL_PADDING = 32;
  const MAX_WIDTH = 768; // `AdaptiveDiv`
  const LABEL_HEIGHT = 48;

  export const splitIntoGridRows = <T,>(files: T[]) => {
    return Array.from({ length: Math.ceil(files.length / COLUMNS) }, (_, i) =>
      files.slice(i * COLUMNS, (i + 1) * COLUMNS),
    );
  };

  export const estimateGridRowHeight = () => {
    const width = Math.min(window.innerWidth, MAX_WIDTH) - HORIZONTAL_PADDING;
    return (width - GAP * (COLUMNS - 1)) / COLUMNS + LABEL_HEIGHT;
  };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    children: Snippet;
  }

  let { children }: Props = $props();
</script>

<div
  class="grid px-4 pb-2"
  style:grid-template-columns="repeat({COLUMNS}, minmax(0, 1fr))"
  style:column-gap="{GAP}px"
>
  {@render children()}
</div>

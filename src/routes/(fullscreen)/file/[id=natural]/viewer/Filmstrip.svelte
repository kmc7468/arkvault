<script lang="ts">
  import FilmstripItem from "./FilmstripItem.svelte";

  interface Props {
    fileIds: number[];
    index: number;
    onSelect: (index: number) => void;
  }

  let { fileIds, index, onSelect }: Props = $props();

  const ITEM_WIDTH = 40;

  let element: HTMLElement | undefined = $state();
  let width = $state(0);
  let scrollLeft = $state(0);
  let isInitialized = false;

  let items = $derived.by(() => {
    const center = Math.round(scrollLeft / ITEM_WIDTH);
    const count = Math.ceil(width / ITEM_WIDTH / 2) + 2;
    const start = Math.max(0, center - count);
    return fileIds.slice(start, center + count + 1).map((id, i) => ({ id, index: start + i }));
  });

  $effect(() => {
    if (!element || width === 0) return;

    element.scrollTo({
      left: index * ITEM_WIDTH,
      behavior: isInitialized ? "smooth" : "instant",
    });
    isInitialized = true;
  });
</script>

<div
  bind:this={element}
  bind:clientWidth={width}
  onscroll={() => (scrollLeft = element!.scrollLeft)}
  class="relative h-12 scrollbar-none overflow-x-auto overflow-y-hidden overscroll-none"
>
  <!-- `width` is still outdated when the initial position is set -->
  <div class="h-full" style:width="calc(100% + {(fileIds.length - 1) * ITEM_WIDTH}px)"></div>
  {#each items as item (item.id)}
    <div
      class="absolute inset-y-0"
      style:left="calc(50% + {(item.index - 0.5) * ITEM_WIDTH}px)"
      style:width="{ITEM_WIDTH}px"
    >
      <FilmstripItem
        id={item.id}
        isSelected={item.index === index}
        onclick={() => onSelect(item.index)}
      />
    </div>
  {/each}
</div>

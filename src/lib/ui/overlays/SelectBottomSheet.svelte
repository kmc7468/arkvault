<script lang="ts" generics="T">
  import { afterPress } from "../press.ts";
  import CheckCircle from "../labels/CheckCircle.svelte";
  import BottomSheet from "./BottomSheet.svelte";

  interface Props {
    isOpen: boolean;
    onSelect: (value: T) => void;
    options: { label: string; value: T }[];
    title: string;
    value: T;
  }

  let { isOpen = $bindable(), onSelect, options, title, value }: Props = $props();
</script>

<BottomSheet bind:isOpen {title}>
  <div role="radiogroup" aria-label={title}>
    {#each options as option (option.label)}
      <button
        onclick={afterPress(() => {
          isOpen = false;
          onSelect(option.value);
        })}
        role="radio"
        aria-checked={option.value === value}
        class="flex h-13 w-full items-center gap-x-6 pr-4 pl-6.5 text-left font-medium active:bg-fill"
      >
        <CheckCircle checked={option.value === value} />
        {option.label}
      </button>
    {/each}
  </div>
</BottomSheet>

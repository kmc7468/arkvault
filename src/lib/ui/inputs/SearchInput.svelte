<script lang="ts">
  import type { ClassValue } from "svelte/elements";

  import IconClose from "~icons/material-symbols/close-rounded";
  import IconSearch from "~icons/material-symbols/search-rounded";

  interface Props {
    class?: ClassValue;
    label: string;
    placeholder: string;
    value: string;
  }

  let { class: className, label, placeholder, value = $bindable() }: Props = $props();

  let input: HTMLInputElement | undefined = $state();
</script>

<div class={["flex h-13 shrink-0 items-center gap-x-3 rounded-full bg-fill pl-4", className]}>
  <IconSearch class="shrink-0 text-2xl text-muted" />
  <input
    bind:this={input}
    bind:value
    type="text"
    {placeholder}
    aria-label={label}
    class="h-full min-w-0 grow placeholder:text-muted focus:outline-hidden"
  />
  {#if value}
    <button
      onclick={() => {
        value = "";
        input?.focus();
      }}
      aria-label="지우기"
      class="mr-1 -ml-3 flex size-11 shrink-0 items-center justify-center rounded-full text-2xl text-muted transition active:scale-95 active:bg-content/8"
    >
      <IconClose />
    </button>
  {:else}
    <div class="w-2 shrink-0"></div>
  {/if}
</div>

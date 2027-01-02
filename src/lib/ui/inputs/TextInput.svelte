<script lang="ts">
  import type { ClassValue } from "svelte/elements";

  interface Props {
    class?: ClassValue;
    description?: string;
    label: string;
    type?: "text" | "password";
    value?: string;
  }

  let {
    class: className,
    description,
    label,
    type = "text",
    value = $bindable(""),
  }: Props = $props();
</script>

<!-- The texts are aligned with the value, which is inset by the round ends of the input -->
<div class={["space-y-1.5 text-sm text-muted", className]}>
  <label class="block space-y-1.5 leading-4 font-medium">
    <span class="block px-5.25">{label}</span>
    <input
      bind:value
      {type}
      class="h-13 w-full rounded-full border border-outline bg-card px-5 text-base text-content outline-hidden transition focus:border-accent"
    />
  </label>
  {#if description}
    <p class="px-5.25">{description}</p>
  {/if}
</div>

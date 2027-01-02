<script lang="ts">
  import type { ClassValue } from "svelte/elements";

  interface Props {
    checked?: boolean;
    class?: ClassValue;
    label: string;
  }

  let { checked = $bindable(false), class: className, label }: Props = $props();
</script>

<label class={["flex min-h-13 items-center justify-between gap-x-4 font-medium", className]}>
  {label}
  <input bind:checked type="checkbox" role="switch" class="sr-only" />
  <span
    class={[
      "flex h-7 w-12 shrink-0 items-center rounded-full border-2 px-1 transition",
      checked ? "border-accent bg-accent" : "border-muted",
    ]}
  >
    <span
      class={[
        "rounded-full transition-all",
        checked ? "size-5 translate-x-4.5 bg-on-accent" : "size-4 bg-muted",
      ]}
    ></span>
  </span>
</label>

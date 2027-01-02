<script lang="ts">
  import type { Snippet } from "svelte";
  import CheckCircle from "../labels/CheckCircle.svelte";

  interface Props {
    checked?: boolean;
    children: Snippet;
  }

  let { checked = $bindable(false), children }: Props = $props();
</script>

<label class="flex min-h-11 items-center gap-x-2">
  <input bind:checked type="checkbox" class="hidden" />
  <CheckCircle {checked} />
  {@render children()}
</label>

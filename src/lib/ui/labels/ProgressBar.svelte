<script lang="ts">
  interface Props {
    progress: number; // 0 to 1
    size?: "sm" | "md";
  }

  let { progress, size = "sm" }: Props = $props();
</script>

<div
  role="progressbar"
  aria-valuenow={Math.floor(progress * 100)}
  class={["overflow-hidden rounded-full bg-outline", size === "sm" ? "h-1" : "h-2"]}
>
  <div class="h-full rounded-full bg-accent" style:width="{Math.min(progress, 1) * 100}%"></div>
</div>

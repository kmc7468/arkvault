<script lang="ts">
  import { ViewerOverlay } from "#lib/features/viewer/components/index.ts";
  import { AdaptiveDiv } from "#lib/ui/index.ts";
  import BottomBar from "./BottomBar.svelte";

  let { children } = $props();
</script>

<AdaptiveDiv class="flex min-h-svh flex-col pb-24.5">
  {@render children()}
</AdaptiveDiv>
<BottomBar />

<ViewerOverlay />

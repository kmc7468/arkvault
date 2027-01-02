<script lang="ts">
  import { ViewerOverlay } from "#lib/features/viewer/components/index.ts";
  import { AdaptiveDiv } from "#lib/ui/index.ts";
  import BottomBar from "./BottomBar.svelte";

  let { children } = $props();
</script>

<!-- Not `svh`, as browsers hide their toolbars only if the page can be scrolled -->
<AdaptiveDiv class="flex min-h-screen flex-col pb-24.5">
  {@render children()}
</AdaptiveDiv>
<BottomBar />

<ViewerOverlay />

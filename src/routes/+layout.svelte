<script lang="ts">
  import { isRenditionInProgress } from "#lib/features/filesystem/index.ts";
  import { getActiveTransferCount } from "#lib/features/transfer/index.ts";
  import { Toasts } from "#lib/ui/index.ts";
  import "../app.css";

  let { children } = $props();

  const protectFileUploadAndDownload = (e: BeforeUnloadEvent) => {
    if (getActiveTransferCount() > 0 || isRenditionInProgress()) {
      e.preventDefault();
    }
  };
</script>

<svelte:window onbeforeunload={protectFileUploadAndDownload} />

{@render children()}

<Toasts />

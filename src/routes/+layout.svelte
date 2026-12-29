<script lang="ts">
  import { getDownloadingFiles, getUploadingFiles } from "#lib/client/transfer/index.ts";
  import { isRenditionInProgress, useViewerTransition } from "#lib/features/filesystem/index.ts";
  import { Toasts } from "#lib/ui/index.ts";
  import "../app.css";

  let { children } = $props();

  useViewerTransition();

  const protectFileUploadAndDownload = (e: BeforeUnloadEvent) => {
    if (
      getDownloadingFiles().length > 0 ||
      getUploadingFiles().length > 0 ||
      isRenditionInProgress()
    ) {
      e.preventDefault();
    }
  };
</script>

<svelte:window onbeforeunload={protectFileUploadAndDownload} />

{@render children()}

<Toasts />

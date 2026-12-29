<script lang="ts">
  import { getViewerFileIds, isMediaFile, useFile } from "#lib/features/filesystem/index.ts";
  import FileDetails from "./FileDetails.svelte";
  import { getDirectoryId } from "./directory-id.ts";
  import { MediaViewer } from "./viewer/index.ts";

  let { data } = $props();

  const file = useFile(() => data.id);
  let info = $derived(file.current?.id === data.id ? file.current : undefined); // May be stale
  let viewerFileIds = $derived(getViewerFileIds(data.id));
  let isViewer = $derived(!!viewerFileIds || (!!info?.exists && isMediaFile(info)));
</script>

<svelte:head>
  <title>파일</title>
  {#if isViewer}
    <meta name="theme-color" content="#000000" />
  {/if}
</svelte:head>

{#if isViewer}
  <MediaViewer id={data.id} fileIds={viewerFileIds ?? [data.id]} />
{:else if info}
  {#key info.id}
    <FileDetails {info} directoryId={getDirectoryId(info.parentId)} />
  {/key}
{/if}

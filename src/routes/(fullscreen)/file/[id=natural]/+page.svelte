<script lang="ts">
  import { page } from "$app/state";
  import { getViewerFileIds, isMediaFile, useFile } from "#lib/features/filesystem/index.ts";
  import FileDetails from "./FileDetails.svelte";
  import { MediaViewer } from "./viewer/index.ts";

  let { data } = $props();

  const file = useFile(() => data.id);
  let info = $derived(file.current?.id === data.id ? file.current : undefined); // May be stale
  let viewerFileIds = $derived(getViewerFileIds(data.id));

  const getDirectoryId = (parentId: DirectoryId | undefined) => {
    return ["category", "gallery", "search", "favorite"].includes(
      page.url.searchParams.get("from") ?? "",
    )
      ? parentId
      : undefined;
  };
</script>

<svelte:head>
  <title>파일</title>
</svelte:head>

{#if viewerFileIds || (info?.exists && isMediaFile(info))}
  <MediaViewer id={data.id} fileIds={viewerFileIds ?? [data.id]} {getDirectoryId} />
{:else if info}
  {#key info.id}
    <FileDetails {info} directoryId={getDirectoryId(info.parentId)} />
  {/key}
{/if}

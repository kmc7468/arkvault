<script lang="ts">
  import { onMount } from "svelte";
  import {
    getDownloadingFiles,
    clearDownloadedFiles,
    type FileDownloadState,
  } from "#lib/client/transfer/index.ts";
  import {
    bulkGetFileInfo,
    clearFailedFileCachings,
    getFileCachingStates,
    type MaybeFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { FullscreenDiv, RowVirtualizer, TopBar } from "#lib/ui/index.ts";
  import File from "./File.svelte";

  let downloadingFiles: { info: MaybeFileInfo; state: FileDownloadState }[] = $state([]);
  let rows = $derived([
    ...downloadingFiles.flatMap(({ info, state }) =>
      info.exists ? [{ type: "download" as const, id: info.id, name: info.name, state }] : [],
    ),
    ...getFileCachingStates().map((state) => ({
      type: "cache" as const,
      id: state.id,
      name: state.name,
      state,
    })),
  ]);

  onMount(async () => {
    const states = getDownloadingFiles();
    const infos = await bulkGetFileInfo(states.map(({ id }) => id));
    downloadingFiles = states.map((state) => ({
      info: infos.get(state.id)!,
      state,
    }));
  });

  $effect(() => () => {
    clearDownloadedFiles();
    clearFailedFileCachings();
  });
</script>

<svelte:head>
  <title>진행 중인 다운로드</title>
</svelte:head>

<TopBar />
<FullscreenDiv>
  <RowVirtualizer
    count={rows.length}
    getItemKey={(index) => `${rows[index]!.type}-${rows[index]!.id}`}
    estimateItemHeight={() => 56}
    itemGap={8}
    class="pb-4"
  >
    {#snippet item(index)}
      {@const { type, name, state } = rows[index]!}
      <File {type} {name} {state} />
    {/snippet}
  </RowVirtualizer>
</FullscreenDiv>

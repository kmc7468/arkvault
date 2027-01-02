<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { getUploadingFiles } from "#lib/client/transfer/index.ts";
  import { tryAction } from "#lib/features/errors.ts";
  import { EntryList, SelectionTopBar } from "#lib/features/filesystem/components/index.ts";
  import {
    EntrySelection,
    createDirectory,
    uploadFile,
    useDirectory,
    type Entry,
    type LocalDirectoryInfo,
  } from "#lib/features/filesystem/index.ts";
  import { EmptyState, FloatingButton, IconButton, OverlayGroup, TopBar } from "#lib/ui/index.ts";
  import TabTopBar from "../../TabTopBar.svelte";
  import DirectoryCreateModal from "./DirectoryCreateModal.svelte";
  import DuplicateFileModal from "./DuplicateFileModal.svelte";
  import EntryCreateBottomSheet from "./EntryCreateBottomSheet.svelte";

  import IconAdd from "~icons/material-symbols/add-rounded";
  import IconFolderOpen from "~icons/material-symbols/folder-open-outline-rounded";
  import IconMoreVert from "~icons/material-symbols/more-vert";

  let { data } = $props();

  const directory = useDirectory(() => data.id);
  let info = $derived(directory.current);
  let entries: Entry[] = $derived([
    ...(info?.subDirectories ?? []).map((directory) => ({
      type: "directory" as const,
      ...directory,
    })),
    ...(info?.files ?? []).map((file) => ({ type: "file" as const, ...file })),
  ]);
  const selection = new EntrySelection(() => entries);
  let fileInput: HTMLInputElement | undefined = $state();
  let duplicatedFile: File | undefined = $state();
  let resolveForDuplicateFileModal: ((res: boolean) => void) | undefined = $state();

  let entryList: EntryList | undefined = $state();

  const overlays = new OverlayGroup<"entryCreate" | "directoryCreate">();
  // May be requested in the background while uploading
  let isDuplicateFileModalOpen = $state(false);

  let showParentEntry = $derived(
    ["file", "search", "favorite"].includes(page.url.searchParams.get("from") ?? ""),
  );
  let showBackButton = $derived(data.id !== "root" || showParentEntry);

  const openParent = () => {
    const from = page.url.searchParams.get("from");
    return goto(
      info!.parentId === "root"
        ? `/directory?from=${from}`
        : `/directory/${info!.parentId}?from=${from}`,
    );
  };

  const leaveDirectory = () => {
    if (navigation.canGoBack) {
      history.back();
    } else {
      const { parentId } = info!;
      void goto(parentId === "root" ? "/directory" : `/directory/${parentId}`, { replace: true });
    }
  };

  const uploadFiles = () => {
    const files = fileInput?.files;
    if (!files || files.length === 0) return;

    for (const file of files) {
      void tryAction(
        () =>
          uploadFile(file, data.id, () => {
            return new Promise((resolve) => {
              duplicatedFile = file;
              resolveForDuplicateFileModal = resolve;
              isDuplicateFileModalOpen = true;
            });
          }),
        `'${file.name}' 파일을 업로드하지 못했어요.`,
      );
    }

    fileInput!.value = "";
  };
</script>

<svelte:head>
  <title>파일</title>
</svelte:head>

<input bind:this={fileInput} onchange={uploadFiles} type="file" multiple class="hidden" />

<div class="flex grow flex-col">
  {#if selection.isActive}
    <SelectionTopBar {selection} />
  {:else if showBackButton}
    <TopBar title={info ? (info.name ?? "파일") : undefined}>
      {#if info?.exists && info.id !== "root"}
        <IconButton
          icon={IconMoreVert}
          label="더보기"
          onclick={() =>
            entryList?.openMenu({ type: "directory", ...(info as LocalDirectoryInfo) })}
        />
      {/if}
    </TopBar>
  {:else}
    <TabTopBar title="파일" />
  {/if}
  {#if info?.exists}
    {#key info.id}
      <EntryList
        bind:this={entryList}
        {entries}
        {selection}
        uploadingFiles={getUploadingFiles(info.id)}
        onDelete={(entries) => {
          if (entries.some(({ id }) => id === data.id)) {
            leaveDirectory();
          }
        }}
        onParentClick={showParentEntry && data.id !== "root" ? openParent : undefined}
        class="pb-16"
      >
        {#snippet placeholder()}
          <EmptyState
            icon={IconFolderOpen}
            title="폴더가 비어 있어요"
            description="추가 버튼으로 파일을 올려 보세요."
          />
        {/snippet}
      </EntryList>
    {/key}
  {/if}
</div>

{#if !selection.isActive}
  <FloatingButton
    icon={IconAdd}
    label="추가"
    onclick={() => {
      overlays.open("entryCreate");
    }}
    class="right-3 bottom-23.5"
  />
{/if}
<EntryCreateBottomSheet
  bind:isOpen={overlays.getter("entryCreate"), overlays.setter("entryCreate")}
  name={info?.name ?? "파일"}
  onDirectoryCreateClick={() => overlays.open("directoryCreate")}
  onFileUploadClick={() => {
    overlays.close();
    fileInput?.click();
  }}
/>
<DirectoryCreateModal
  bind:isOpen={overlays.getter("directoryCreate"), overlays.setter("directoryCreate")}
  onCreateClick={(name) =>
    tryAction(() => createDirectory(data.id, name), "폴더를 만들지 못했어요.")}
/>
<DuplicateFileModal
  bind:isOpen={isDuplicateFileModalOpen}
  file={duplicatedFile}
  onbeforeclose={() => {
    resolveForDuplicateFileModal?.(false);
    isDuplicateFileModalOpen = false;
  }}
  onUploadClick={() => {
    resolveForDuplicateFileModal?.(true);
    isDuplicateFileModalOpen = false;
  }}
/>

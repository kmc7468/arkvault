<script lang="ts">
  import { tryAction } from "#lib/features/errors.ts";
  import {
    cacheEntries,
    deleteEntries,
    downloadFiles,
    renameEntry,
    setFavorite,
    type Entry,
    type EntrySelection,
  } from "#lib/features/filesystem/index.ts";
  import { OverlayGroup, RenameModal, showToast } from "#lib/ui/index.ts";
  import CategoryAssignBottomSheet from "./CategoryAssignBottomSheet.svelte";
  import EntryDeleteModal from "./EntryDeleteModal.svelte";
  import EntryMenuBottomSheet from "./EntryMenuBottomSheet.svelte";
  import SelectionBar from "./SelectionBar.svelte";

  interface Props {
    onChange?: () => void; // For lists which aren't updated automatically
    onDelete?: (entries: Entry[]) => void;
    onUncacheClick?: (entry: Entry) => void; // Only if the files are known to be cached
    selection?: EntrySelection;
  }

  let { onChange, onDelete, onUncacheClick, selection }: Props = $props();

  const overlays = new OverlayGroup<"menu" | "category" | "rename" | "delete">();
  let targets: Entry[] = $state.raw([]); // Of the action being performed
  let fileIds: Uuid[] = $state.raw([]);

  export const openMenu = (entry: Entry) => {
    targets = [entry];
    overlays.open("menu");
  };

  const handleChange = () => {
    selection?.clear();
    onChange?.();
  };

  const change = async (action: () => Promise<unknown>, errorMessage: string) => {
    const isChanged = await tryAction(action, errorMessage);
    if (isChanged) {
      handleChange();
    }
    return isChanged;
  };

  // Added unless all of them are favorites
  const toggleFavorite = async (entries: Entry[]) => {
    const errorMessage = "즐겨찾기를 변경하지 못했어요.";
    const isFavorite = entries.every(({ isFavorite }) => isFavorite);
    if (!(await change(() => setFavorite(entries, !isFavorite), errorMessage))) return;

    overlays.close();
    if (isFavorite) {
      showToast("즐겨찾기에서 뺐어요.", {
        label: "되돌리기",
        onclick: () => void change(() => setFavorite(entries, true), errorMessage),
      });
    }
  };

  const openCategory = (entries: Entry[]) => {
    fileIds = entries.map(({ id }) => id);
    overlays.open("category");
  };

  const download = (entries: Entry[]) => {
    overlays.close();
    selection?.clear();
    void tryAction(
      () => downloadFiles(entries.filter((entry) => entry.type === "file")),
      "파일을 다운로드하지 못했어요.",
    );
  };

  const cache = (entries: Entry[]) => {
    overlays.close();
    selection?.clear();
    void tryAction(() => cacheEntries(entries), "앱에 보관하지 못했어요.");
  };

  const openDelete = (entries: Entry[]) => {
    targets = entries;
    overlays.open("delete");
  };
</script>

{#if selection?.isActive}
  <SelectionBar
    entries={selection.entries}
    onCacheClick={() => cache(selection.entries)}
    onCategoryClick={() => openCategory(selection.entries)}
    onDeleteClick={() => openDelete(selection.entries)}
    onDownloadClick={() => download(selection.entries)}
    onFavoriteClick={() => toggleFavorite(selection.entries)}
  />
{/if}

<EntryMenuBottomSheet
  bind:isOpen={overlays.getter("menu"), overlays.setter("menu")}
  entry={targets[0]}
  onCacheClick={() => cache(targets)}
  onCategoryClick={() => openCategory(targets)}
  onDeleteClick={() => openDelete(targets)}
  onDownloadClick={() => download(targets)}
  onFavoriteClick={() => toggleFavorite(targets)}
  onRenameClick={() => overlays.open("rename")}
  onUncacheClick={onUncacheClick &&
    (() => {
      overlays.close();
      onUncacheClick(targets[0]!);
    })}
/>
<CategoryAssignBottomSheet
  bind:isOpen={overlays.getter("category"), overlays.setter("category")}
  {fileIds}
  onAssign={handleChange}
/>
<RenameModal
  bind:isOpen={overlays.getter("rename"), overlays.setter("rename")}
  originalName={targets[0]?.name}
  onRenameClick={(newName) =>
    change(() => renameEntry(targets[0]!, newName), "이름을 바꾸지 못했어요.")}
/>
<EntryDeleteModal
  bind:isOpen={overlays.getter("delete"), overlays.setter("delete")}
  entries={targets}
  onDeleteClick={async () => {
    const entries = targets;
    const isDeleted = await change(() => deleteEntries(entries), "삭제하지 못했어요.");
    if (isDeleted) {
      onDelete?.(entries);
    }
    return isDeleted;
  }}
/>

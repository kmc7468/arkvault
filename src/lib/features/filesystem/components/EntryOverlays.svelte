<script lang="ts">
  import { tryAction } from "#lib/features/errors.ts";
  import {
    cacheEntry,
    deleteEntry,
    downloadFile,
    renameEntry,
    setEntryFavorite,
    type Entry,
    type SummarizedFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { OverlayGroup, RenameModal, showToast } from "#lib/ui/index.ts";
  import CategoryAssignBottomSheet from "./CategoryAssignBottomSheet.svelte";
  import EntryDeleteModal from "./EntryDeleteModal.svelte";
  import EntryMenuBottomSheet from "./EntryMenuBottomSheet.svelte";

  interface Props {
    onChange?: () => void; // For lists which aren't updated automatically
    onDelete?: (entry: Entry) => void;
    onUncacheClick?: (entry: Entry) => void; // Only if the files are known to be cached
  }

  let { onChange, onDelete, onUncacheClick }: Props = $props();

  const overlays = new OverlayGroup<"menu" | "category" | "rename" | "delete">();
  let selectedEntry: Entry | undefined = $state.raw();

  let fileIds: Uuid[] = $state.raw([]);

  export const openMenu = (entry: Entry) => {
    selectedEntry = entry;
    overlays.open("menu");
  };

  const changeFavorite = async (entry: Entry, isFavorite: boolean) => {
    const isChanged = await tryAction(
      () => setEntryFavorite(entry, isFavorite),
      "즐겨찾기를 변경하지 못했어요.",
    );
    if (isChanged) {
      onChange?.();
    }
    return isChanged;
  };

  const toggleFavorite = async (entry: Entry) => {
    if (!(await changeFavorite(entry, !entry.isFavorite))) return;

    overlays.close();
    if (entry.isFavorite) {
      showToast("즐겨찾기에서 뺐어요", {
        label: "되돌리기",
        onclick: () => void changeFavorite(entry, true),
      });
    }
  };
</script>

<EntryMenuBottomSheet
  bind:isOpen={overlays.getter("menu"), overlays.setter("menu")}
  entry={selectedEntry}
  onCacheClick={() => {
    overlays.close();
    void tryAction(() => cacheEntry(selectedEntry!), "앱에 보관하지 못했어요.");
  }}
  onCategoryClick={() => {
    fileIds = [selectedEntry!.id];
    overlays.open("category");
  }}
  onDeleteClick={() => overlays.open("delete")}
  onDownloadClick={() => {
    overlays.close();
    void tryAction(
      () => downloadFile(selectedEntry as SummarizedFileInfo),
      "파일을 다운로드하지 못했어요.",
    );
  }}
  onFavoriteClick={() => toggleFavorite(selectedEntry!)}
  onRenameClick={() => overlays.open("rename")}
  onUncacheClick={onUncacheClick &&
    (() => {
      overlays.close();
      onUncacheClick(selectedEntry!);
    })}
/>
<CategoryAssignBottomSheet
  bind:isOpen={overlays.getter("category"), overlays.setter("category")}
  {fileIds}
  onAssign={onChange}
/>
<RenameModal
  bind:isOpen={overlays.getter("rename"), overlays.setter("rename")}
  originalName={selectedEntry?.name}
  onRenameClick={async (newName) => {
    const isRenamed = await tryAction(
      () => renameEntry(selectedEntry!, newName),
      "이름을 바꾸지 못했어요.",
    );
    if (isRenamed) {
      onChange?.();
    }
    return isRenamed;
  }}
/>
<EntryDeleteModal
  bind:isOpen={overlays.getter("delete"), overlays.setter("delete")}
  entry={selectedEntry}
  onDeleteClick={async () => {
    const isDeleted = await tryAction(() => deleteEntry(selectedEntry!), "삭제하지 못했어요.");
    if (isDeleted) {
      onChange?.();
      onDelete?.(selectedEntry!);
    }
    return isDeleted;
  }}
/>

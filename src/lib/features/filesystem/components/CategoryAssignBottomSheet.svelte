<script lang="ts">
  import { untrack } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import { showErrorToast, tryAction } from "#lib/features/errors.ts";
  import {
    bulkGetFileInfo,
    isExistingFileInfo,
    updateFileCategories,
    type FileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { showToast } from "#lib/ui/index.ts";
  import { sortEntries } from "#lib/utils/index.ts";
  import CategoryTreeBottomSheet from "./CategoryTreeBottomSheet.svelte";

  interface Props {
    fileIds: Uuid[]; // Must be the same array while it is open
    isOpen: boolean;
    onAssign?: () => void;
  }

  let { fileIds, isOpen = $bindable(), onAssign }: Props = $props();

  let files: FileInfo[] = $state.raw([]);
  const changes = new SvelteMap<Uuid, boolean>(); // Whether all files must be in the category

  let counter = $derived(
    files.length > 0 && files.every(({ contentType }) => contentType.startsWith("image/"))
      ? { noun: "사진", unit: "장" }
      : { noun: "파일", unit: "개" },
  );
  let fileCounts = $derived.by(() => {
    const categories = files.flatMap(({ categories }) => categories);
    return new Map(
      [...Map.groupBy(sortEntries(categories), ({ id }) => id)].map(([id, { length }]) => [
        id,
        length,
      ]),
    );
  });
  // Those changed are at the end
  let selectedIds = $derived([
    ...[...fileCounts]
      .filter(([id, count]) => count === files.length && !changes.has(id))
      .map(([id]) => id),
    ...[...changes].filter(([, isSelected]) => isSelected).map(([id]) => id),
  ]);
  let mixedIds = $derived(
    [...fileCounts]
      .filter(([id, count]) => count < files.length && !changes.has(id))
      .map(([id]) => id),
  );

  const toggle = (id: Uuid) => {
    if (files.length === 0) return; // Not loaded yet

    const isSelected = !selectedIds.includes(id);
    const count = fileCounts.get(id) ?? 0;
    changes.delete(id); // Moved to the end
    if (count !== (isSelected ? files.length : 0)) {
      changes.set(id, isSelected);
    }
  };

  const assign = async () => {
    const added: Uuid[] = [];
    const removed: Uuid[] = [];
    for (const [id, isSelected] of changes) {
      const count = fileCounts.get(id) ?? 0;
      if (isSelected && count < files.length) {
        added.push(id);
      } else if (!isSelected && count > 0) {
        removed.push(id);
      }
    }

    if (added.length + removed.length > 0) {
      const isUpdated = await tryAction(
        () => updateFileCategories(fileIds, { added, removed }),
        "카테고리를 바꾸지 못했어요.",
      );
      if (!isUpdated) return;
      showToast("카테고리를 바꿨어요.");
    }
    isOpen = false;
    onAssign?.();
  };

  const loadFiles = async () => {
    const requestedFileIds = fileIds;
    changes.clear();
    files = [];
    try {
      const infos = await bulkGetFileInfo(requestedFileIds);
      if (fileIds === requestedFileIds) {
        files = [...infos.values()].filter(isExistingFileInfo);
      }
    } catch (e) {
      showErrorToast(e, "카테고리를 불러오지 못했어요.");
    }
  };

  $effect.pre(() => {
    if (isOpen) {
      untrack(() => void loadFiles());
    }
  });
</script>

<CategoryTreeBottomSheet
  bind:isOpen
  confirmText="완료"
  description={fileIds.length > 1 ? `${counter.noun} ${fileIds.length}${counter.unit}` : undefined}
  getNote={(id) =>
    mixedIds.includes(id)
      ? `${counter.noun} ${files.length}${counter.unit} 중 ${fileCounts.get(id)}${counter.unit}`
      : undefined}
  {mixedIds}
  onConfirmClick={assign}
  onToggle={toggle}
  {selectedIds}
/>

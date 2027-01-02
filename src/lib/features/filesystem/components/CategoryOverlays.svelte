<script lang="ts">
  import { tryAction } from "#lib/features/errors.ts";
  import {
    createCategory,
    deleteCategory,
    renameCategory,
  } from "#lib/features/filesystem/index.ts";
  import { OverlayGroup, RenameModal } from "#lib/ui/index.ts";
  import type { SelectedCategory } from "./Categories.svelte";
  import CategoryCreateModal from "./CategoryCreateModal.svelte";
  import CategoryDeleteModal from "./CategoryDeleteModal.svelte";
  import CategoryMenuBottomSheet from "./CategoryMenuBottomSheet.svelte";

  interface Props {
    onDelete?: (category: SelectedCategory) => void;
  }

  let { onDelete }: Props = $props();

  const overlays = new OverlayGroup<"create" | "menu" | "rename" | "delete">();
  let selectedCategory: SelectedCategory | undefined = $state.raw();

  let parentId: CategoryId = $state("root"); // Of the category being created

  export const openCreateModal = (newParentId: CategoryId) => {
    parentId = newParentId;
    overlays.open("create");
  };

  export const openMenu = (category: SelectedCategory) => {
    selectedCategory = category;
    overlays.open("menu");
  };
</script>

<CategoryCreateModal
  bind:isOpen={overlays.getter("create"), overlays.setter("create")}
  onCreateClick={(name: string) =>
    tryAction(() => createCategory(parentId, name), "카테고리를 만들지 못했어요.")}
/>
<CategoryMenuBottomSheet
  bind:isOpen={overlays.getter("menu"), overlays.setter("menu")}
  category={selectedCategory}
  onCreateClick={() => openCreateModal(selectedCategory!.id)}
  onRenameClick={() => overlays.open("rename")}
  onDeleteClick={() => overlays.open("delete")}
/>
<RenameModal
  bind:isOpen={overlays.getter("rename"), overlays.setter("rename")}
  originalName={selectedCategory?.name}
  onRenameClick={(newName: string) =>
    tryAction(() => renameCategory(selectedCategory!, newName), "이름을 바꾸지 못했어요.")}
/>
<CategoryDeleteModal
  bind:isOpen={overlays.getter("delete"), overlays.setter("delete")}
  category={selectedCategory}
  onDeleteClick={async () => {
    const isDeleted = await tryAction(
      () => deleteCategory(selectedCategory!),
      "카테고리를 삭제하지 못했어요.",
    );
    if (isDeleted) {
      onDelete?.(selectedCategory!);
    }
    return isDeleted;
  }}
/>

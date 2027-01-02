<script lang="ts">
  import { BottomSheet, MenuButton } from "#lib/ui/index.ts";
  import type { SelectedCategory } from "./Categories.svelte";
  import CategoryLabel from "./CategoryLabel.svelte";

  import IconAdd from "~icons/material-symbols/add-rounded";
  import IconEdit from "~icons/material-symbols/edit-outline-rounded";
  import IconDelete from "~icons/material-symbols/delete-outline-rounded";

  interface Props {
    category: SelectedCategory | undefined;
    isOpen: boolean;
    onCreateClick: () => void;
    onDeleteClick: () => void;
    onRenameClick: () => void;
  }

  let {
    category,
    isOpen = $bindable(),
    onCreateClick,
    onDeleteClick,
    onRenameClick,
  }: Props = $props();
</script>

{#if category}
  <BottomSheet bind:isOpen>
    <CategoryLabel name={category.name} class="min-h-16 px-4" />
    <div class="mx-4 my-1 h-px bg-outline"></div>
    <MenuButton icon={IconAdd} onclick={onCreateClick}>새 카테고리</MenuButton>
    <MenuButton icon={IconEdit} onclick={onRenameClick}>이름 바꾸기</MenuButton>
    <MenuButton icon={IconDelete} onclick={onDeleteClick} color="danger">삭제</MenuButton>
  </BottomSheet>
{/if}

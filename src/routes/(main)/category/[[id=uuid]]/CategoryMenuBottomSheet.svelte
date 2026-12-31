<script lang="ts">
  import { CategoryLabel } from "#lib/features/filesystem/components/index.ts";
  import { BottomSheet, MenuButton } from "#lib/ui/index.ts";
  import { useContext } from "./service.svelte.ts";

  import IconEdit from "~icons/material-symbols/edit-outline-rounded";
  import IconDelete from "~icons/material-symbols/delete-outline-rounded";

  interface Props {
    isOpen: boolean;
    onDeleteClick: () => void;
    onRenameClick: () => void;
  }

  let { isOpen = $bindable(), onDeleteClick, onRenameClick }: Props = $props();
  let context = useContext();
</script>

{#if context.selectedCategory}
  {@const { name } = context.selectedCategory}
  <BottomSheet bind:isOpen>
    <CategoryLabel {name} class="min-h-16 px-4" />
    <div class="mx-4 my-1 h-px bg-outline"></div>
    <MenuButton icon={IconEdit} onclick={onRenameClick}>이름 바꾸기</MenuButton>
    <MenuButton icon={IconDelete} onclick={onDeleteClick} color="danger">삭제하기</MenuButton>
  </BottomSheet>
{/if}

<script lang="ts">
  import { BottomSheet, MenuButton } from "#lib/ui/index.ts";

  import IconCreateNewFolder from "~icons/material-symbols/create-new-folder-outline-rounded";
  import IconUpload from "~icons/material-symbols/upload-rounded";

  interface Props {
    isOpen: boolean;
    name: string; // Of the current directory
    onDirectoryCreateClick: () => void;
    onFileUploadClick: () => void;
  }

  let { isOpen = $bindable(), name, onDirectoryCreateClick, onFileUploadClick }: Props = $props();
</script>

<BottomSheet bind:isOpen title={name} titleSuffix="에 추가">
  <MenuButton icon={IconUpload} onclick={onFileUploadClick}>파일 업로드</MenuButton>
  <MenuButton icon={IconCreateNewFolder} onclick={onDirectoryCreateClick}>새 폴더</MenuButton>
</BottomSheet>

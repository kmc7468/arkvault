<script lang="ts">
  import { BottomSheet, MenuButton } from "#lib/ui/index.ts";

  import IconCreateNewFolder from "~icons/material-symbols/create-new-folder-outline-rounded";
  import IconUpload from "~icons/material-symbols/upload-rounded";

  interface Props {
    isOpen: boolean;
    onDirectoryCreateClick: () => void;
    onFileUploadClick: () => void;
  }

  let { isOpen = $bindable(), onDirectoryCreateClick, onFileUploadClick }: Props = $props();
</script>

<BottomSheet bind:isOpen>
  <MenuButton icon={IconCreateNewFolder} onclick={onDirectoryCreateClick}>폴더 만들기</MenuButton>
  <MenuButton icon={IconUpload} onclick={onFileUploadClick}>파일 업로드</MenuButton>
</BottomSheet>

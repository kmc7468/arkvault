<script lang="ts">
  import FileViewModeButton from "./FileViewModeButton.svelte";

  interface Props {
    directoryCount: number;
    fileCount: number;
  }

  let { directoryCount, fileCount }: Props = $props();
</script>

<div class="flex items-center justify-between pb-2">
  <p class="text-sm text-gray-600">
    {directoryCount > 0 ? `폴더 ${directoryCount}개, ` : ""}파일 {fileCount}개
  </p>
  <FileViewModeButton />
</div>

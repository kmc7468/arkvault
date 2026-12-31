<script lang="ts">
  import FileViewModeButton from "./FileViewModeButton.svelte";

  interface Props {
    directoryCount: number;
    fileCount: number;
  }

  let { directoryCount, fileCount }: Props = $props();
</script>

<div class="flex items-center justify-between pr-1.5 pl-4">
  <p class="text-sm text-muted">
    {directoryCount > 0 ? `폴더 ${directoryCount}개, ` : ""}파일 {fileCount}개
  </p>
  <FileViewModeButton />
</div>

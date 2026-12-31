<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import { DirectoryEntryLabel } from "#lib/features/filesystem/components/index.ts";
  import { useLoadedFile } from "#lib/features/filesystem/index.ts";

  interface Props {
    id: Uuid;
    name?: string; // Until the file is loaded
    progress?: number;
    subtext: string;
  }

  let { id, name = "", progress, subtext }: Props = $props();

  const file = useLoadedFile(() => id);
  let info = $derived(file.current);
</script>

<DirectoryEntryLabel
  type="file"
  name={info?.name ?? name}
  contentType={info?.contentType}
  thumbnail={info?.exists ? getFileThumbnail(info)?.url : undefined}
  {progress}
  {subtext}
/>

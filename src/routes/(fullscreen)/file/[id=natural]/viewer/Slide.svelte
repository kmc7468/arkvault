<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import { useFile } from "#lib/features/filesystem/index.ts";
  import CenteredNotice from "./CenteredNotice.svelte";
  import ImageSlide from "./ImageSlide.svelte";
  import VideoSlide from "./VideoSlide.svelte";
  import type { SlideProps } from "./types.ts";

  interface Props extends SlideProps {
    id: number;
  }

  let { id, ...props }: Props = $props();

  const file = useFile(() => id);
  let info = $derived(file.current);
  let thumbnail = $derived(
    info?.exists
      ? getFileThumbnail({ id, contentType: info.contentType, dataKey: info.dataKey })
      : undefined,
  );
</script>

{#if info?.exists && info.contentType.startsWith("video/")}
  <VideoSlide {info} thumbnailUrl={thumbnail?.url} {...props} />
{:else if info?.exists}
  <ImageSlide {info} thumbnailUrl={thumbnail?.url} {...props} />
{:else if info}
  <CenteredNotice title="파일을 찾을 수 없어요." />
{/if}

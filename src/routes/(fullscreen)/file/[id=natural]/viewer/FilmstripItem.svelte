<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import { ThumbnailBadges } from "#lib/features/filesystem/components/index.ts";
  import { useLoadedFile } from "#lib/features/filesystem/index.ts";

  interface Props {
    id: number;
    isSelected: boolean;
    onclick: () => void;
  }

  let { id, isSelected, onclick }: Props = $props();

  const file = useLoadedFile(() => id);
  let info = $derived(file.current);
  let thumbnail = $derived(
    info?.exists
      ? getFileThumbnail({ id, contentType: info.contentType, dataKey: info.dataKey })
      : undefined,
  );
</script>

<button {onclick} class="flex size-full items-center justify-center" data-filmstrip-item={id}>
  <div
    class={[
      "relative size-10 overflow-hidden rounded-sm bg-gray-800 transition-[scale,opacity]",
      isSelected ? "outline-2 outline-white" : "scale-85 opacity-70",
    ]}
  >
    {#if thumbnail?.url}
      <img src={thumbnail.url} alt="" class="size-full object-cover" />
    {/if}
    {#if info?.exists}
      <ThumbnailBadges {info} size="sm" />
    {/if}
  </div>
</button>

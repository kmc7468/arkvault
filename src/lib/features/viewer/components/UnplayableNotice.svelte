<script lang="ts">
  import type { ConversionSupport } from "#lib/features/filesystem/index.ts";
  import { Button, TextButton } from "#lib/ui/index.ts";
  import CenteredNotice from "./CenteredNotice.svelte";
  import StatusCard from "./StatusCard.svelte";

  interface Props {
    onConvertClick: () => void;
    support: ConversionSupport | undefined;
    track: "video" | "audio";
  }

  let { onConvertClick, support, track }: Props = $props();

  let isConvertible = $derived(support === "supported" || support === "silent");
</script>

{#snippet description()}
  {#if !support}
    변환할 수 있는지 확인하고 있어요.
  {:else if support === "silent"}
    변환하면 재생할 수 있지만, 소리는 나오지 않아요. 원본은 그대로 보관돼요.
  {:else if support !== "supported"}
    변환할 수 없는 형식이에요. 다운로드해서 다른 앱으로 재생해 주세요.
  {:else if track === "video"}
    변환하면 재생할 수 있어요. 원본은 그대로 보관돼요.
  {:else}
    변환하면 소리도 들을 수 있어요. 원본은 그대로 보관돼요.
  {/if}
{/snippet}

{#snippet button()}
  <Button color="gray" onclick={onConvertClick} class="px-6">변환하기</Button>
{/snippet}

{#snippet textButton()}
  <TextButton color="white" size="sm" onclick={onConvertClick}>변환하기</TextButton>
{/snippet}

{#if track === "video"}
  <CenteredNotice
    title="이 디바이스에서 재생할 수 없는 동영상이에요."
    {description}
    action={isConvertible ? button : undefined}
  />
{:else}
  <StatusCard
    title="이 디바이스에서 소리를 재생할 수 없어요."
    {description}
    action={isConvertible ? textButton : undefined}
  />
{/if}

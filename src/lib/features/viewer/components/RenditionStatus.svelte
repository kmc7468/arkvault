<script lang="ts">
  import type { RenditionState } from "#lib/features/filesystem/index.ts";
  import { Button, TextButton } from "#lib/ui/index.ts";
  import CenteredNotice from "./CenteredNotice.svelte";
  import StatusCard from "./StatusCard.svelte";

  interface Props {
    isVideoPlayable: boolean;
    onCancelClick: () => void;
    state: RenditionState;
  }

  let { isVideoPlayable, onCancelClick, state }: Props = $props();

  let isCancelable = $derived(state.status !== "uploading");

  const statusTexts = {
    queued: "변환을 기다리는 중",
    converting: "재생용으로 변환하는 중",
    uploading: "변환한 동영상을 업로드하는 중",
  } satisfies Record<RenditionState["status"], string>;
</script>

{#snippet description()}
  {#if state.status !== "queued"}
    {Math.floor(state.progress * 100)}% ·
  {/if}
  끝날 때까지 이 앱을 닫거나 화면을 끄지 마세요.
{/snippet}

{#snippet cancelButton()}
  <Button color="dark" onclick={onCancelClick} class="px-6">취소</Button>
{/snippet}

{#snippet cancelTextButton()}
  <TextButton color="white" size="sm" onclick={onCancelClick}>취소</TextButton>
{/snippet}

{#if isVideoPlayable}
  <div class="absolute inset-x-4 top-16" data-viewer-fading>
    <StatusCard
      title={statusTexts[state.status]}
      {description}
      action={isCancelable ? cancelTextButton : undefined}
    />
  </div>
{:else}
  <CenteredNotice
    title={statusTexts[state.status]}
    {description}
    action={isCancelable ? cancelButton : undefined}
  />
{/if}

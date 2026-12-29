<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { getViewerFileIds, getViewerOpenCount } from "#lib/features/filesystem/index.ts";
  import MediaViewer from "./MediaViewer.svelte";
  import { expandViewer, shrinkViewer } from "./overlay-motion.ts";

  let currentId = $derived(
    page.shallow?.route?.id === "/(fullscreen)/file/[id=natural]"
      ? Number(page.shallow.params!.id)
      : undefined,
  );
  let id = $state(untrack(() => currentId)); // Still used while the viewer is being closed
  // Another file can be opened while the viewer is being closed
  let sessions = $derived(currentId === undefined ? [] : [getViewerOpenCount()]);
  let openedSession: number | undefined = $state();

  let expandedSession = getViewerOpenCount(); // Nothing to expand if restored by the browser

  $effect.pre(() => {
    if (currentId !== undefined) {
      id = currentId;
    }
  });
</script>

<svelte:head>
  {#if currentId !== undefined}
    <meta name="theme-color" content="#000000" />
  {/if}
</svelte:head>

{#each sessions as session (session)}
  <div
    {@attach (element) => {
      if (session === expandedSession) {
        openedSession = session;
        return;
      }
      expandedSession = session;
      void expandViewer(
        element,
        untrack(() => id!),
      ).then(() => (openedSession = session));
    }}
    out:shrinkViewer
    class="relative z-20 touch-none"
  >
    <MediaViewer
      id={id!}
      fileIds={getViewerFileIds(id!) ?? [id!]}
      isOpened={openedSession === session}
      isOverlay
    />
  </div>
{/each}

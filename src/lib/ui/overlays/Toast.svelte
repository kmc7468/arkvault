<script lang="ts">
  import { fly, type TransitionConfig } from "svelte/transition";
  import { DragToClose } from "../gestures/drag-to-close.svelte.ts";
  import { fallMotion } from "../motion.ts";
  import { closeToast, holdToast, releaseToast, type Toast } from "./toast.svelte.ts";

  interface Props {
    toast: Toast;
  }

  let { toast }: Props = $props();

  const HEIGHT = 52;

  let closingVelocity: number | undefined; // Only if it is closed by dragging
  const drag = new DragToClose((velocity) => {
    closingVelocity = velocity;
    closeToast(toast.id);
  }, HEIGHT / 2);

  const disappear = (element: Element): TransitionConfig =>
    closingVelocity === undefined
      ? fly(element, { y: 8, duration: 200 })
      : {
          ...fallMotion(HEIGHT, closingVelocity),
          css: (t, u) => `transform: translateY(${u * HEIGHT}px); opacity: ${t}`,
        };
</script>

<div
  role="alert"
  ontouchstart={() => holdToast(toast.id)}
  ontouchend={() => releaseToast(toast.id)}
  ontouchcancel={() => releaseToast(toast.id)}
  in:fly={{ y: 8, duration: 200 }}
  out:disappear
  class="pointer-events-auto touch-none"
>
  <div
    {@attach drag.attach}
    style:transition={drag.transition}
    style:transform="translateY({drag.offset}px)"
    style:opacity={1 - Math.min(drag.offset / (HEIGHT * 2), 0.5)}
    class="flex min-h-13 items-center gap-x-2 rounded-[1.625rem] bg-inverse pr-1.5 pl-5 text-sm font-medium break-keep text-on-inverse shadow-[0_8px_24px_rgb(8_30_28/0.24)]"
  >
    <p class="grow py-3 pr-3.5">{toast.message}</p>
    {#if toast.action}
      <button
        onclick={() => {
          closeToast(toast.id);
          toast.action!.onclick();
        }}
        class="h-11 shrink-0 rounded-full px-3.5 font-semibold text-inverse-accent"
      >
        {toast.action.label}
      </button>
    {/if}
  </div>
</div>

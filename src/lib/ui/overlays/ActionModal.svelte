<script module lang="ts">
  export type ConfirmHandler = () => void | Promise<void> | boolean | Promise<boolean>;
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import Button from "../buttons/Button.svelte";
  import Modal from "./Modal.svelte";

  interface Props {
    cancelText?: string;
    children: Snippet;
    confirmColor?: "primary" | "danger";
    confirmText: string;
    isOpen: boolean;
    onbeforeclose?: () => void;
    oncancel?: () => void;
    onConfirmClick: ConfirmHandler;
    title: string;
  }

  let {
    cancelText = "취소",
    children,
    confirmColor = "primary",
    confirmText,
    isOpen = $bindable(),
    onbeforeclose,
    oncancel,
    onConfirmClick,
    title,
  }: Props = $props();

  const closeModal = () => {
    onbeforeclose?.();
    isOpen = false;
  };

  const cancelAction = () => {
    oncancel?.();
    closeModal();
  };

  const confirmAction = async () => {
    if ((await onConfirmClick()) !== false) {
      closeModal();
    }
  };
</script>

<Modal bind:isOpen onclose={cancelAction} class="space-y-5">
  <div class="space-y-1.5 break-keep text-muted">
    <h2 class="text-lg font-semibold wrap-anywhere text-content">{title}</h2>
    {@render children()}
  </div>
  <div class="flex gap-x-2">
    <Button color="gray" onclick={cancelAction} class="flex-1">{cancelText}</Button>
    <Button color={confirmColor} onclick={confirmAction} class="flex-1">{confirmText}</Button>
  </div>
</Modal>

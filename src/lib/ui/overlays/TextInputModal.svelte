<script lang="ts">
  import TextInput from "../inputs/TextInput.svelte";
  import ActionModal, { type ConfirmHandler } from "./ActionModal.svelte";

  interface Props {
    defaultValue?: string;
    isOpen: boolean;
    label: string;
    onbeforeclose?: () => void;
    onSubmitClick: (value: string) => ReturnType<ConfirmHandler>;
    submitText: string;
    title: string;
  }

  let {
    defaultValue = "",
    isOpen = $bindable(),
    label,
    onbeforeclose,
    onSubmitClick,
    submitText,
    title,
  }: Props = $props();

  let value = $state("");

  $effect.pre(() => {
    if (isOpen) {
      value = defaultValue;
    }
  });
</script>

<ActionModal
  bind:isOpen
  {onbeforeclose}
  {title}
  confirmText={submitText}
  onConfirmClick={() => onSubmitClick(value)}
>
  <TextInput bind:value {label} class="pt-2" />
</ActionModal>

<script lang="ts">
  import { CategoryTreeBottomSheet } from "#lib/features/filesystem/components/index.ts";
  import type { CategoryFilter } from "#lib/features/search/index.ts";
  import { TextButton } from "#lib/ui/index.ts";

  interface Props {
    filter: CategoryFilter;
    isOpen: boolean;
    onApply: (filter: CategoryFilter) => void;
  }

  let { filter, isOpen = $bindable(), onApply }: Props = $props();

  const MODES = [
    {
      name: "included",
      label: "포함",
      description: "모두에 속한 파일만 보여요. 하위 카테고리도 포함해요.",
      otherNote: "제외하고 있어요",
    },
    {
      name: "excluded",
      label: "제외",
      description: "하나라도 속한 파일은 숨겨요. 하위 카테고리도 포함해요.",
      otherNote: "포함하고 있어요",
    },
  ] as const;

  let mode: (typeof MODES)[number] = $state.raw(MODES[0]);
  let draft: CategoryFilter = $state.raw({ included: [], excluded: [] });
  let other = $derived(mode.name === "included" ? draft.excluded : draft.included);

  const toggle = (id: Uuid) => {
    const isSelected = draft[mode.name].includes(id);
    const remove = (ids: Uuid[]) => ids.filter((otherId) => otherId !== id);
    draft = { included: remove(draft.included), excluded: remove(draft.excluded) };
    if (!isSelected) {
      draft = { ...draft, [mode.name]: [...draft[mode.name], id] };
    }
  };

  $effect.pre(() => {
    if (isOpen) {
      mode = MODES[0];
      draft = filter;
    }
  });
</script>

<CategoryTreeBottomSheet
  bind:isOpen
  title="카테고리로 거르기"
  confirmText="결과 보기"
  getNote={(id) => (other.includes(id) ? mode.otherNote : undefined)}
  onConfirmClick={() => {
    isOpen = false;
    onApply(draft);
  }}
  onToggle={toggle}
  selectedIds={draft[mode.name]}
>
  {#snippet action()}
    {#if draft.included.length + draft.excluded.length > 0}
      <TextButton size="sm" onclick={() => (draft = { included: [], excluded: [] })}>
        초기화
      </TextButton>
    {/if}
  {/snippet}
  {#snippet controls()}
    <div class="mx-4 mt-1 flex shrink-0 rounded-full bg-fill p-0.5">
      {#each MODES as option (option.name)}
        {@const count = draft[option.name].length}
        <button
          onclick={() => (mode = option)}
          aria-pressed={option === mode}
          class={[
            "h-10 flex-1 rounded-full text-sm transition",
            option === mode ? "bg-accent font-semibold text-on-accent" : "font-medium text-muted",
          ]}
        >
          {option.label}{count > 0 ? ` ${count}` : ""}
        </button>
      {/each}
    </div>
    <p class="shrink-0 px-4 pt-2 text-sm text-muted">{mode.description}</p>
  {/snippet}
</CategoryTreeBottomSheet>

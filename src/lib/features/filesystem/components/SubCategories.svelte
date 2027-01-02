<script lang="ts">
  import type { Component } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";
  import type { CategoryInfo } from "#lib/features/filesystem/index.ts";
  import { IconEntryButton } from "#lib/ui/index.ts";
  import Categories, { type SelectedCategory } from "./Categories.svelte";

  import IconAdd from "~icons/material-symbols/add-rounded";

  interface Props {
    class?: ClassValue;
    info: CategoryInfo;
    onSubCategoryClick: (subCategory: SelectedCategory) => void;
    onSubCategoryCreateClick?: () => void;
    onSubCategoryMenuClick?: (category: SelectedCategory) => void;
    subCategoryCreatePosition?: "top" | "bottom" | "none";
    subCategoryMenuIcon?: Component<SvelteHTMLElements["svg"]>;
  }

  let {
    class: className,
    info,
    onSubCategoryClick,
    onSubCategoryCreateClick,
    onSubCategoryMenuClick,
    subCategoryCreatePosition = "none",
    subCategoryMenuIcon,
  }: Props = $props();
</script>

<div class={className}>
  {#snippet subCategoryCreate()}
    <IconEntryButton icon={IconAdd} onclick={onSubCategoryCreateClick} showChevron={false}>
      카테고리 추가하기
    </IconEntryButton>
  {/snippet}

  {#if subCategoryCreatePosition === "top"}
    {@render subCategoryCreate()}
  {/if}
  <Categories
    categories={info.subCategories}
    categoryMenuIcon={subCategoryMenuIcon}
    onCategoryClick={onSubCategoryClick}
    onCategoryMenuClick={onSubCategoryMenuClick}
  />
  {#if subCategoryCreatePosition === "bottom"}
    {@render subCategoryCreate()}
  {/if}
</div>

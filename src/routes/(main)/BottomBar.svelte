<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { AdaptiveDiv } from "#lib/ui/index.ts";

  import IconHome from "~icons/material-symbols/home-rounded";
  import IconPhotoLibrary from "~icons/material-symbols/photo-library-sharp";
  import IconFolder from "~icons/material-symbols/folder-rounded";
  import IconBookmarks from "~icons/material-symbols/bookmarks-rounded";
  import IconSearch from "~icons/material-symbols/search-rounded";

  const tabs = [
    { path: "/home", label: "홈", icon: IconHome },
    { path: "/photos", label: "사진", icon: IconPhotoLibrary },
    { path: "/directory", label: "파일", icon: IconFolder },
    {
      path: "/collections",
      label: "모음",
      icon: IconBookmarks,
      childPaths: ["/favorites", "/category"],
    },
    { path: "/search", label: "검색", icon: IconSearch },
  ];

  // Searches in the directory or the favorites being displayed
  let searchQuery = $derived.by(() => {
    const { pathname } = page.url;
    if (pathname === "/favorites") {
      return "?from=favorites";
    } else if (pathname.startsWith("/directory/")) {
      return `?directoryId=${page.params.id}`;
    }
  });

  const openTab = (path: string) => {
    if (path === "/search" && searchQuery) {
      return goto(path + searchQuery);
    }
    return goto(path, { replace: true });
  };
</script>

<!-- Replaced while entries are being selected -->
<nav
  data-bottom="bar"
  class="pointer-events-none fixed inset-x-0 bottom-4 z-10 [:root:has([data-selection-bar])_&]:hidden"
>
  <AdaptiveDiv class="px-3">
    <div class="pointer-events-auto flex h-16.5 items-center rounded-full px-1.25 glass">
      {#each tabs as { path, label, icon: Icon, childPaths = [] } (path)}
        {@const isActive = [path, ...childPaths].some((path) => page.url.pathname.startsWith(path))}
        <button
          onclick={() => openTab(path)}
          aria-current={isActive ? "page" : undefined}
          class={[
            "flex h-13.5 flex-1 flex-col items-center justify-center gap-y-px rounded-full text-xs/[1.2] transition active:scale-95",
            isActive ? "bg-accent font-bold text-on-accent" : "font-medium active:bg-content/8",
          ]}
        >
          <Icon class="text-2xl" />
          {label}
        </button>
      {/each}
    </div>
  </AdaptiveDiv>
</nav>

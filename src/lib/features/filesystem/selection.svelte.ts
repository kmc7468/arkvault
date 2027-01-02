import { SvelteSet } from "svelte/reactivity";
import type { Entry } from "./entry.ts";

export class EntrySelection {
  private readonly ids = new SvelteSet<Uuid>();
  // Those deleted in the meantime are ignored
  readonly entries = $derived.by(() => this.getEntries().filter(({ id }) => this.ids.has(id)));
  readonly isActive = $derived(this.entries.length > 0);

  constructor(private readonly getEntries: () => Entry[]) {}

  has(id: Uuid) {
    return this.ids.has(id);
  }

  toggle(id: Uuid) {
    if (!this.ids.delete(id)) {
      this.ids.add(id);
    }
  }

  selectAll() {
    this.getEntries().forEach(({ id }) => this.ids.add(id));
  }

  clear() {
    this.ids.clear();
  }
}

<script>
import ControlRow from './ControlRow.vue';
import GroupHeader from './GroupHeader.vue';
import { COPY } from '../utils/copy';

/**
 * The grouped list, worst first: one listbox, sticky group headers, and the
 * active row carried by aria-activedescendant so focus stays on the list while
 * j, k and the arrow keys move. Clicking a row opens its peek.
 */
export default {
  name: 'AgTriageList',

  components: { ControlRow, GroupHeader },

  props: {
    /** groupRows() output, already filtered. */
    groups:   { type: Array, required: true },
    activeId: { type: String, default: null },
    openId:   { type: String, default: null },
    label:    { type: String, required: true },
  },

  emits: ['open', 'move'],

  data() {
    return { copy: COPY };
  },

  watch: {
    activeId(id) {
      this.$nextTick(() => this.reveal(id));
    },
  },

  methods: {
    focus() {
      this.$refs.list?.focus?.({ preventScroll: true });
    },
    /** Bring the active row into view, below the sticky header. */
    reveal(id) {
      const el = id && this.$el?.querySelector?.(`#ag-opt-${ id }`);

      el?.scrollIntoView?.({ block: 'nearest' });
    },
    onKey(e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.$emit('move', e.key === 'ArrowDown' ? 1 : -1);
      }
    },
  },
};
</script>

<template>
  <div
    ref="list"
    class="ag-list"
    role="listbox"
    tabindex="0"
    :aria-label="label"
    :aria-activedescendant="activeId ? `ag-opt-${ activeId }` : undefined"
    data-testid="ag-list"
    @keydown="onKey"
  >
    <div
      v-for="g in groups"
      :key="g.key"
      class="ag-list-group"
      role="group"
      :aria-labelledby="`ag-group-${ g.key }`"
      :data-testid="`ag-group-${ g.key }`"
    >
      <GroupHeader
        :id="`ag-group-${ g.key }`"
        :title="copy.group[g.key]"
        :count="g.rows.length"
      />
      <ControlRow
        v-for="r in g.rows"
        :key="r.row.id"
        :resolved="r"
        :active="activeId === r.row.id"
        :open="openId === r.row.id"
        @open="$emit('open', $event)"
      />
    </div>
    <slot />
  </div>
</template>

<style lang="scss" scoped>
.ag-list {
  outline: none;

  &:focus-visible {
    outline: 2px solid var(--ag-accent);
    outline-offset: -2px;
  }
}
</style>

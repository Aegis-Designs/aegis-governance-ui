<script>
import { COPY } from '../utils/copy';

let seq = 0;

/**
 * One chip: tone, short text, and a popover with every fact it was built from.
 * The chip does no reading itself; callers pass a chip from utils/chip.ts.
 */
export default {
  name: 'InForceChip',

  props: {
    chip:       { type: Object, required: true },
    label:      { type: String, default: '' },
    rows:       { type: Array, default: () => [] },
    commitText: { type: String, default: '' },
    ledgerTo:   { type: Function, default: null },
    noPopover:  { type: Boolean, default: false },
  },

  data() {
    seq++;

    return {
      open: false, copy: COPY, popoverId: `aegis-pop-${ seq }`
    };
  },

  computed: {
    toneClass() {
      return `aegis-tone-${ this.chip.tone }`;
    },
  },

  methods: {
    toggle() {
      if (!this.noPopover) {
        this.open = !this.open;
      }
    },
    close() {
      this.open = false;
    },
  },
};
</script>

<template>
  <span
    class="aegis-chip-wrap"
    @keydown.esc="close"
  >
    <button
      type="button"
      class="aegis-chip"
      :class="toneClass"
      :aria-expanded="noPopover ? undefined : String(open)"
      :aria-controls="noPopover ? undefined : popoverId"
      :data-testid="`aegis-chip-${ chip.tone }`"
      @click.stop="toggle"
    >
      <span
        class="aegis-dot"
        aria-hidden="true"
      />
      <span
        v-if="label"
        class="aegis-chip-label"
      >{{ label }}</span>
      <span class="aegis-chip-text">{{ chip.text }}</span>
    </button>
    <div
      v-if="open"
      :id="popoverId"
      class="aegis-popover"
      role="dialog"
      @click.stop
    >
      <div class="aegis-popover-head">
        {{ copy.popover.facts }}
      </div>
      <dl class="aegis-facts">
        <template
          v-for="(f, i) in chip.facts"
          :key="i"
        >
          <dt>{{ f.label }}</dt>
          <dd :class="f.tone ? `aegis-text-${ f.tone }` : ''">
            {{ f.value }}
          </dd>
        </template>
      </dl>
      <div
        v-if="commitText"
        class="aegis-popover-commit"
      >
        {{ commitText }}
      </div>
      <div class="aegis-popover-head mt-10">
        {{ copy.popover.rows }}
      </div>
      <ul
        v-if="rows.length"
        class="aegis-popover-rows"
      >
        <li
          v-for="r in rows"
          :key="r.id"
        >
          <router-link
            v-if="ledgerTo"
            :to="ledgerTo(r.id)"
          >
            {{ r.id }} {{ r.risk }}
          </router-link>
          <span v-else>{{ r.id }} {{ r.risk }}</span>
        </li>
      </ul>
      <p
        v-else
        class="text-muted"
      >
        {{ copy.popover.noRows }}
      </p>
    </div>
  </span>
</template>

<style lang="scss" scoped>
.aegis-chip-wrap {
  position: relative;
  display: inline-block;
}

.aegis-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--body-bg);
  color: var(--body-text);
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
  white-space: nowrap;

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }
}

.aegis-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
}

.aegis-chip-label {
  font-weight: 600;
}

.aegis-tone-ok { border-color: var(--success); .aegis-dot { background: var(--success); } }
.aegis-tone-info { border-color: var(--info); .aegis-dot { background: var(--info); } }
.aegis-tone-warn { border-color: var(--warning); .aegis-dot { background: var(--warning); } }
.aegis-tone-error { border-color: var(--error); .aegis-dot { background: var(--error); } }
.aegis-tone-none {
  border-style: dashed;
  color: var(--muted);
  .aegis-dot { background: var(--disabled-bg, #bbb); }
}

.aegis-popover {
  position: absolute;
  z-index: 50;
  top: calc(100% + 4px);
  left: 0;
  min-width: 280px;
  max-width: 420px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--body-bg);
  box-shadow: 0 4px 12px var(--shadow, rgba(0, 0, 0, 0.15));
  white-space: normal;
  text-align: left;
}

.aegis-popover-head {
  font-weight: 600;
  margin-bottom: 4px;
}

.aegis-facts {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 2px 12px;
  margin: 0;

  dt { color: var(--muted); }
  dd { margin: 0; word-break: break-all; }
}

.aegis-popover-commit {
  margin-top: 6px;
  font-family: monospace;
  font-size: 12px;
}

.aegis-popover-rows {
  margin: 0;
  padding-left: 16px;
}

.aegis-text-ok { color: var(--success); }
.aegis-text-warn { color: var(--warning); }
.aegis-text-error { color: var(--error); }
.aegis-text-none { color: var(--muted); }
</style>

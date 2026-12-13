<script>
import ToneGlyph from './ToneGlyph.vue';
import { COPY } from '../utils/copy';
import { plainName } from '../utils/plain';

let seq = 0;

/**
 * One chip: tone, short text, and a popover with every fact it was built from.
 * The chip does no reading itself; callers pass a chip from utils/chip.ts.
 */
export default {
  name: 'InForceChip',

  components: { ToneGlyph },

  props: {
    chip:       { type: Object, required: true },
    label:      { type: String, default: '' },
    rows:       { type: Array, default: () => [] },
    commitText: { type: String, default: '' },
    ledgerTo:   { type: Function, default: null },
    noPopover:  { type: Boolean, default: false },
    /** With noPopover: the caller shows this chip's facts somewhere else and marks it open. */
    active:     { type: Boolean, default: false },
  },

  emits: ['select'],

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
    plainName,
    toggle() {
      if (this.noPopover) {
        this.$emit('select');
      } else {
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
      :class="[toneClass, { 'aegis-chip-active': active }]"
      :aria-expanded="noPopover ? (active ? 'true' : 'false') : String(open)"
      :aria-controls="noPopover ? undefined : popoverId"
      :data-testid="`aegis-chip-${ chip.tone }`"
      @click.stop="toggle"
    >
      <ToneGlyph
        :tone="chip.tone"
        :size="11"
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
            {{ r.id }} {{ plainName(r.risk) }}
          </router-link>
          <span v-else>{{ r.id }} {{ plainName(r.risk) }}</span>
        </li>
      </ul>
      <router-link
        v-if="ledgerTo && rows.length"
        class="aegis-popover-open"
        :to="ledgerTo(rows[0].id)"
        data-testid="aegis-popover-open"
      >
        {{ copy.popover.openRow }} ›
      </router-link>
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
  max-width: 100%;
  min-height: 28px;
  padding: 3px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--body-bg);
  color: var(--body-text);
  font-size: 13px;
  line-height: 18px;
  cursor: pointer;
  text-align: left;

  &:hover { background: var(--sortable-table-hover-bg, var(--box-bg)); }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }
}

.aegis-chip-label {
  font-weight: 700;
  overflow-wrap: anywhere;
}

.aegis-chip-text { white-space: nowrap; }

// Tone rides on shape (ToneGlyph) and border style, never on colour alone:
// solid for green, dashed for blue, solid on a tint for amber and red, dotted for grey.
.aegis-tone-ok { border-color: var(--success); }
.aegis-tone-info { border-color: var(--info); border-style: dashed; }
.aegis-tone-warn { border-color: var(--warning); background: var(--warning-banner-bg, var(--body-bg)); }
.aegis-tone-error { border-color: var(--error); background: var(--error-banner-bg, var(--body-bg)); }
.aegis-tone-none {
  border-style: dotted;
  border-color: var(--muted);
  color: var(--muted);
}

.aegis-chip-active {
  box-shadow: 0 0 0 2px var(--primary);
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
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 12px;
}

.aegis-popover-open {
  display: inline-block;
  margin-top: 6px;
  font-weight: 600;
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

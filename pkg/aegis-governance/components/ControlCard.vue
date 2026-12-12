<script>
import InForceChip from './InForceChip.vue';
import MixBar from './MixBar.vue';
import ToneGlyph from './ToneGlyph.vue';
import { COPY } from '../utils/copy';
import { byLayer, mixOf, riskParts } from '../utils/posture';
import { fixKind } from '../utils/remedy';

/**
 * One Ledger row as a card. Closed, it shows the risk, the chip mix, the beat
 * and the gap. Open, it lists every chip grouped by layer; picking a chip shows
 * the facts it was read from right under its group, one level deeper.
 */
export default {
  name: 'AegisControlCard',

  components: {
    InForceChip, MixBar, ToneGlyph
  },

  props: {
    resolved:   { type: Object, required: true },
    expanded:   { type: Boolean, default: false },
    current:    { type: Boolean, default: false },
    selected:   { type: Boolean, default: false },
    /** key() of the chip whose facts are shown, or null. */
    activeChip: { type: String, default: null },
  },

  emits: ['toggle', 'details', 'chip', 'fix'],

  data() {
    return { copy: COPY };
  },

  computed: {
    row() {
      return this.resolved.row;
    },
    parts() {
      return riskParts(this.row.risk);
    },
    mix() {
      return mixOf(this.resolved.objects);
    },
    groups() {
      return byLayer(this.resolved.objects);
    },
    active() {
      return this.resolved.objects.find((o) => this.key(o) === this.activeChip) || null;
    },
    emptyText() {
      return this.row.noClusterControl ? COPY.row.noClusterControl : COPY.row.noObjects;
    },
    fix() {
      return fixKind(this.row);
    },
    openItem() {
      return this.row.gap || this.row.remedy?.item || '';
    },
    has2025() {
      return this.row.id2025 && this.row.id2025 !== 'n/a';
    },
  },

  methods: {
    key(o) {
      return `${ o.ref.type }/${ o.ref.namespace || '' }/${ o.ref.name }`;
    },
    label(o) {
      return o.derived ? (o.ref.namespace || o.ref.name) : o.ref.name;
    },
    focusHead() {
      this.$refs.head?.focus?.();
    },
  },
};
</script>

<template>
  <article
    class="aegis-card-row"
    :class="[`aegis-row-${ resolved.tone }`, { selected, current, open: expanded }]"
    :data-testid="`aegis-row-${ row.id }`"
    :data-tone="resolved.tone"
  >
    <button
      ref="head"
      type="button"
      class="aegis-card-head"
      :aria-expanded="String(expanded)"
      :aria-controls="`aegis-card-body-${ row.id }`"
      @click="$emit('toggle')"
    >
      <span class="aegis-card-id">
        <span class="aegis-card-code">{{ row.id }}</span>
        <span class="aegis-card-tone">
          <ToneGlyph :tone="resolved.tone" />
          {{ copy.posture.toneName[resolved.tone] }}
        </span>
      </span>
      <span class="aegis-card-risk">
        <span class="aegis-card-name">{{ parts.name }}</span>
        <span class="aegis-card-sub">
          <span v-if="parts.code">{{ parts.code }}</span>
          <span v-if="has2025">2025: {{ row.id2025 }}</span>
        </span>
      </span>
      <span class="aegis-card-objects">
        <span class="aegis-card-label">{{ copy.drawer.objects }}</span>
        <MixBar
          v-if="resolved.objects.length && !row.noClusterControl"
          :mix="mix"
        />
        <span
          v-else
          class="text-muted aegis-card-empty"
        >{{ emptyText }}</span>
      </span>
      <span class="aegis-card-beat">
        <span class="aegis-card-label">{{ copy.drawer.beat }}</span>
        <span>{{ row.beat || '-' }}</span>
      </span>
      <svg
        class="aegis-card-chev"
        viewBox="0 0 12 12"
        width="14"
        height="14"
        aria-hidden="true"
      ><path
        d="M4 2 L8 6 L4 10"
        fill="none"
        stroke-width="1.8"
      /></svg>
    </button>

    <div
      v-if="openItem"
      class="aegis-card-gap"
      data-testid="aegis-gap"
    >
      <span class="aegis-card-gap-label">{{ row.gap ? copy.drawer.gap : copy.fix.gap }}</span>
      <span class="aegis-card-gap-text">{{ openItem }}</span>
      <button
        v-if="fix"
        type="button"
        class="btn btn-sm aegis-fix-btn"
        :class="fix === 'escalate' ? 'aegis-fix-btn-triage' : 'role-secondary'"
        :data-testid="`aegis-fix-btn-${ row.id }`"
        :data-kind="fix"
        @click="$emit('fix')"
      >
        {{ fix === 'escalate' ? copy.fix.needsTriage : copy.fix.button }}
      </button>
    </div>

    <div
      v-if="expanded"
      :id="`aegis-card-body-${ row.id }`"
      class="aegis-card-body"
    >
      <p
        v-if="!groups.length"
        class="text-muted m-0"
      >
        {{ emptyText }}
      </p>
      <div
        v-for="g in groups"
        :key="g.layer"
        class="aegis-layer"
      >
        <h4 class="aegis-layer-name">
          {{ copy.layers[g.layer] }}
        </h4>
        <div class="aegis-layer-chips">
          <InForceChip
            v-for="o in g.objects"
            :key="key(o)"
            :chip="o.chip"
            :label="label(o)"
            :active="activeChip === key(o)"
            no-popover
            @select="$emit('chip', activeChip === key(o) ? null : key(o))"
          />
        </div>
        <div
          v-if="active && g.objects.includes(active)"
          class="aegis-facts-inline"
          data-testid="aegis-facts-inline"
        >
          <div class="aegis-facts-head">
            <span>{{ active.ref.kind }} <strong>{{ active.ref.namespace ? `${ active.ref.namespace }/` : '' }}{{ active.ref.name }}</strong></span>
            <button
              type="button"
              class="btn btn-sm role-tertiary"
              @click="$emit('chip', null)"
            >
              {{ copy.layout.collapse }}
            </button>
          </div>
          <dl
            v-if="active.chip.facts.length"
            class="aegis-facts-dl"
          >
            <template
              v-for="(f, i) in active.chip.facts"
              :key="i"
            >
              <dt>{{ f.label }}</dt>
              <dd :class="f.tone ? `aegis-fact-${ f.tone }` : ''">
                <ToneGlyph
                  v-if="f.tone"
                  :tone="f.tone"
                  :size="10"
                />
                {{ f.value }}
              </dd>
            </template>
          </dl>
          <p
            v-else
            class="text-muted m-0"
          >
            {{ active.chip.text }}
          </p>
        </div>
      </div>
      <div class="aegis-card-foot">
        <button
          type="button"
          class="btn btn-sm role-secondary"
          data-testid="aegis-open-details"
          @click="$emit('details')"
        >
          {{ copy.layout.details }}
        </button>
      </div>
    </div>
  </article>
</template>

<style lang="scss" scoped>
.aegis-card-row {
  position: relative;
  border: 1px solid var(--border);
  border-left-width: 4px;
  border-radius: 4px;
  background: var(--body-bg);

  & + & { margin-top: 8px; }

  &.current { box-shadow: 0 0 0 2px var(--primary); }
  &.selected { background: var(--sortable-table-hover-bg, var(--box-bg)); }
}

// The row's tone rides on the left edge: solid for green, dashed for blue, dotted for grey.
.aegis-row-ok { border-left-color: var(--success); }
.aegis-row-info { border-left-color: var(--info); border-left-style: dashed; }
.aegis-row-warn { border-left-color: var(--warning); }
.aegis-row-error { border-left-color: var(--error); }
.aegis-row-none { border-left-color: var(--muted); border-left-style: dotted; }

.aegis-card-head {
  display: grid;
  grid-template-columns: 112px minmax(0, 1.5fr) minmax(0, 1fr) minmax(90px, 0.6fr) 16px;
  gap: 16px;
  align-items: start;
  width: 100%;
  padding: 12px 14px;
  border: 0;
  background: none;
  color: var(--body-text);
  font: inherit;
  line-height: 1.35;
  text-align: left;
  white-space: normal; // Rancher's button styles set nowrap, which pushed long risk names over the next column
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }
}

.aegis-card-id {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.aegis-card-code {
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 18px;
  font-weight: 700;
}

.aegis-card-tone {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

.aegis-card-risk {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.aegis-card-name {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.3;
}

.aegis-card-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  color: var(--muted);
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 13px;
}

.aegis-card-label {
  display: block;
  margin-bottom: 4px;
  color: var(--muted);
  font-size: 13px;
}

.aegis-card-beat { font-size: 14px; }
.aegis-card-empty { font-size: 13px; }

.aegis-card-chev {
  margin-top: 6px;
  stroke: var(--muted);
  transition: transform 120ms ease;

  .open & { transform: rotate(90deg); }
}

.aegis-card-gap {
  display: flex;
  gap: 10px;
  margin: 0 14px 12px;
  padding: 7px 10px;
  // Not a tone: a gap is lab text, so it takes the neutral body colour, not amber.
  border-left: 3px solid var(--body-text);
  border-radius: 0 3px 3px 0;
  background: var(--box-bg);
  font-size: 14px;
  line-height: 1.4;
}

.aegis-card-gap-label { font-weight: 700; flex: none; }
.aegis-card-gap-text { flex: 1; }

.aegis-fix-btn {
  flex: none;
  align-self: center;
  white-space: nowrap;
}

// "Needs triage" is a stop sign, not a call to action: amber edge on the page colour.
.aegis-fix-btn-triage {
  border: 1px solid var(--warning);
  background: var(--warning-banner-bg, var(--body-bg));
  color: var(--body-text);
}

.aegis-card-body {
  padding: 4px 14px 14px;
  border-top: 1px solid var(--border);
}

.aegis-layer { margin-top: 12px; }

.aegis-layer-name {
  margin: 0 0 6px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.aegis-layer-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.aegis-facts-inline {
  margin-top: 8px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--box-bg);
}

.aegis-facts-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
  font-size: 14px;
}

.aegis-facts-dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 16px;
  margin: 0;
  font-size: 14px;

  dt { color: var(--muted); }
  dd { margin: 0; overflow-wrap: anywhere; }
}

.aegis-card-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

// The card list is narrower than the viewport (side menu, posture column), so
// the layout follows the list's own width.
@container aegis-list (max-width: 760px) {
  .aegis-card-head {
    grid-template-columns: 92px minmax(0, 1fr) minmax(0, 0.8fr) 16px;
    row-gap: 10px;

    .aegis-card-risk { grid-column: 2 / 4; }
    .aegis-card-objects { grid-column: 2; grid-row: 2; }
    .aegis-card-beat { grid-column: 3; grid-row: 2; }
    .aegis-card-chev { grid-column: 4; grid-row: 1; }
  }
}
</style>

<script>
import { STORE } from '../types';
import { COPY } from '../utils/copy';

const LABEL = {
  edited:   COPY.strip.edited,
  restored: COPY.strip.restored,
  added:    COPY.strip.added,
  removed:  COPY.strip.removed,
  commit:   COPY.strip.commit,
  modified: COPY.strip.modified,
};

export function clock(ms) {
  if (!ms) {
    return '--:--:--';
  }
  const d = new Date(ms);

  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

/**
 * The live strip under the Ledger: every edit, restore, commit move and Fleet
 * modified record seen by this browser tab since the page opened. It is built
 * from watch events only, so it starts empty on every load.
 */
export default {
  name: 'AegisSessionStrip',

  data() {
    return { copy: COPY };
  },

  computed: {
    events() {
      return this.$store.getters[`${ STORE }/timeline`] || [];
    },
    fixtureMode() {
      return this.$store.getters[`${ STORE }/isFixtureMode`];
    },
    simulating() {
      return this.$store.getters[`${ STORE }/isSimulating`];
    },
    emptyText() {
      return COPY.strip.since(clock(this.$store.getters[`${ STORE }/startedAt`]), this.$store.getters[`${ STORE }/watchedCount`] || 0);
    },
  },

  methods: {
    clock,
    label(kind) {
      return LABEL[kind] || kind.toUpperCase();
    },
    simulate() {
      this.$store.dispatch(`${ STORE }/simulateEditAndRevert`);
    },
    clear() {
      this.$store.commit(`${ STORE }/clearTimeline`);
    },
  },
};
</script>

<template>
  <section
    class="aegis-strip"
    aria-live="polite"
  >
    <div class="aegis-strip-head">
      <h3 class="m-0">
        {{ copy.strip.title }}
      </h3>
      <div class="aegis-strip-actions">
        <button
          v-if="fixtureMode"
          type="button"
          class="btn btn-sm role-secondary"
          data-testid="aegis-simulate"
          :disabled="simulating"
          @click="simulate"
        >
          {{ simulating ? copy.strip.simulating : copy.strip.simulate }}
        </button>
        <button
          v-if="events.length"
          type="button"
          class="btn btn-sm role-tertiary"
          @click="clear"
        >
          {{ copy.strip.clear }}
        </button>
      </div>
    </div>
    <p
      v-if="!events.length"
      class="text-muted m-0"
      data-testid="aegis-strip-empty"
    >
      {{ emptyText }}
    </p>
    <ol
      v-else
      class="aegis-strip-list"
    >
      <li
        v-for="e in events"
        :key="e.seq"
        :class="`aegis-ev-${ e.kind }`"
        data-testid="aegis-strip-event"
      >
        <span class="aegis-ev-time">{{ clock(e.at) }}</span>
        <span class="aegis-ev-name">{{ e.namespace ? `${ e.namespace }/` : '' }}{{ e.name }}</span>
        <span class="aegis-ev-kind">{{ label(e.kind) }}</span>
        <span
          v-if="copy.strip.gen(e.fromGen, e.toGen)"
          class="aegis-ev-gen"
        >({{ copy.strip.gen(e.fromGen, e.toGen) }})</span>
        <span class="aegis-ev-detail">{{ e.detail }}</span>
      </li>
    </ol>
  </section>
</template>

<style lang="scss" scoped>
.aegis-strip {
  margin-top: 20px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--box-bg, var(--body-bg));
}

.aegis-strip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.aegis-strip-actions {
  display: flex;
  gap: 8px;
}

.aegis-strip-list {
  margin: 0;
  padding: 0;
  list-style: none;
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 13px;

  li {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 2px 0;
  }
}

.aegis-ev-time { color: var(--muted); }
.aegis-ev-name { font-weight: 600; }
.aegis-ev-kind { font-weight: 700; }
.aegis-ev-edited .aegis-ev-kind { color: var(--warning); }
.aegis-ev-restored .aegis-ev-kind { color: var(--success); }
.aegis-ev-removed .aegis-ev-kind { color: var(--error); }
.aegis-ev-detail { color: var(--muted); }
</style>

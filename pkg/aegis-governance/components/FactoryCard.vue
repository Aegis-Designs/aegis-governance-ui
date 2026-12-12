<script>
import ToneGlyph from './ToneGlyph.vue';
import { COPY } from '../utils/copy';
import { changeLinks } from '../utils/factory';
import { LEDGER_PAGE, PRODUCT } from '../types';

/**
 * One change on the Factory board. The head shows the record (id, title,
 * tenant, status) and a track of nine glyphs, one per station. Opening it lists
 * each station's reading with the facts it was read from, then plain links out
 * (GitHub and SUSE Observability) and into the Ledger rows behind it.
 */
export default {
  name: 'AegisFactoryCard',

  components: { ToneGlyph },

  props: {
    card:    { type: Object, required: true },
    doc:     { type: Object, required: true },
    cluster: { type: String, default: 'local' },
  },

  data() {
    return { copy: COPY, open: false };
  },

  computed: {
    change() {
      return this.card.change;
    },
    links() {
      return changeLinks(this.change, this.doc);
    },
    ledgerRows() {
      const ids = this.card.readings.flatMap((r) => r.rowIds || []);

      return [...new Set(ids)];
    },
    bodyId() {
      return `aegis-fx-${ this.change.id }`;
    },
  },

  methods: {
    ledgerRoute(id) {
      return {
        name:   `c-cluster-${ PRODUCT }-${ LEDGER_PAGE }`,
        params: { cluster: this.cluster, product: PRODUCT },
        query:  { row: id },
      };
    },
  },
};
</script>

<template>
  <article
    class="aegis-fx-card"
    :class="{ open }"
    :data-testid="`aegis-fx-card-${ change.id }`"
  >
    <button
      type="button"
      class="aegis-fx-head"
      :aria-expanded="String(open)"
      :aria-controls="bodyId"
      :aria-label="`${ change.id }: ${ change.title }. ${ open ? copy.factory.hide : copy.factory.open }`"
      @click="open = !open"
    >
      <span class="aegis-fx-id">{{ change.id }}</span>
      <span class="aegis-fx-title">{{ change.title }}</span>
      <span class="aegis-fx-meta">
        <span>{{ change.tenant }}</span>
        <span>{{ copy.factory.status[change.status] }}</span>
        <span>{{ copy.factory.author[change.author] || change.author }}</span>
        <span v-if="change.example">{{ copy.factory.example }}</span>
      </span>
      <span
        class="aegis-fx-track"
        role="img"
        :aria-label="copy.factory.track(change.id) + ': ' + card.readings.map((r) => `${ copy.factory.stations[r.station] } ${ copy.posture.toneName[r.tone] }`).join(', ')"
        data-testid="aegis-fx-track"
      >
        <span
          v-for="r in card.readings"
          :key="r.station"
          class="aegis-fx-step"
          :class="{ here: r.station === card.lane }"
          :title="`${ copy.factory.stations[r.station] }: ${ r.text }`"
        >
          <ToneGlyph
            :tone="r.tone"
            :size="10"
          />
        </span>
      </span>
    </button>

    <div
      v-if="open"
      :id="bodyId"
      class="aegis-fx-body"
    >
      <ol class="aegis-fx-readings">
        <li
          v-for="r in card.readings"
          :key="r.station"
          :class="{ here: r.station === card.lane }"
          :data-testid="`aegis-fx-reading-${ r.station }`"
        >
          <ToneGlyph :tone="r.tone" />
          <span class="aegis-fx-station">{{ copy.factory.stations[r.station] }}</span>
          <span class="aegis-fx-text">{{ r.text }}</span>
          <ul
            v-if="r.facts.length"
            class="aegis-fx-facts"
          >
            <li
              v-for="(f, i) in r.facts"
              :key="i"
            >
              <span class="text-muted">{{ f.label }}</span> <code>{{ f.value }}</code>
            </li>
          </ul>
        </li>
      </ol>
      <div class="aegis-fx-links">
        <a
          v-if="links.spec"
          :href="links.spec"
          target="_blank"
          rel="noopener noreferrer nofollow"
        >{{ copy.factory.links.spec }}</a>
        <a
          v-if="links.pulls"
          :href="links.pulls"
          target="_blank"
          rel="noopener noreferrer nofollow"
          data-testid="aegis-fx-pr"
        >{{ copy.factory.links.pulls }}</a>
        <a
          v-if="links.branch"
          :href="links.branch"
          target="_blank"
          rel="noopener noreferrer nofollow"
        >{{ copy.factory.links.branch }}</a>
        <a
          v-if="links.issue"
          :href="links.issue"
          target="_blank"
          rel="noopener noreferrer nofollow"
        >{{ copy.factory.links.issue(change.issue) }}</a>
        <a
          v-if="links.observability"
          :href="links.observability"
          target="_blank"
          rel="noopener noreferrer nofollow"
          data-testid="aegis-fx-obs"
        >{{ copy.factory.links.observability }}</a>
        <router-link
          v-for="id in ledgerRows"
          :key="id"
          :to="ledgerRoute(id)"
        >
          {{ copy.factory.links.ledger(id) }}
        </router-link>
      </div>
    </div>
  </article>
</template>

<style lang="scss" scoped>
.aegis-fx-card {
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--body-bg);

  &.open { border-color: var(--primary); }
}

.aegis-fx-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: 10px;
  border: 0;
  background: none;
  color: var(--body-text);
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover { background: var(--sortable-table-hover-bg, var(--box-bg)); }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }
}

.aegis-fx-id {
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-size: 12px;
  color: var(--muted);
}

.aegis-fx-title {
  font-weight: 700;
  line-height: 1.3;
}

.aegis-fx-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  color: var(--muted);
  font-size: 12px;
}

.aegis-fx-track {
  display: flex;
  gap: 3px;
  margin-top: 4px;
}

.aegis-fx-step {
  display: inline-flex;
  padding: 2px;
  border-radius: 2px;

  &.here { box-shadow: inset 0 -2px 0 var(--primary); }
}

.aegis-fx-body {
  padding: 0 10px 10px;
  border-top: 1px solid var(--border);
}

.aegis-fx-readings {
  margin: 8px 0;
  padding: 0;
  list-style: none;

  > li {
    display: grid;
    grid-template-columns: 14px 64px 1fr;
    gap: 2px 6px;
    align-items: baseline;
    padding: 3px 0;
    font-size: 13px;

    &.here .aegis-fx-station { font-weight: 700; }
  }
}

.aegis-fx-station { color: var(--muted); }

.aegis-fx-facts {
  grid-column: 2 / -1;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 12px;

  code { font-size: 12px; word-break: break-all; }
}

.aegis-fx-links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 13px;
}
</style>

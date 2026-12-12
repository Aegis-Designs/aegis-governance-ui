<script>
import ToneGlyph from './ToneGlyph.vue';
import { COPY } from '../utils/copy';
import { layerMatrix, LAYERS, riskParts } from '../utils/posture';

/**
 * Rows against the layers that hold their objects: agentgateway, Kubewarden,
 * NeuVector, k3k tenancy, Fleet and the CIS scan. A cell draws one mark per
 * object in that layer, shaped and coloured by its chip. Picking a cell opens
 * the row with that layer's objects first.
 */
export default {
  name: 'AegisLayerMatrix',

  components: { ToneGlyph },

  props: {
    rows:     { type: Array, required: true },
    selected: { type: String, default: null },
  },

  emits: ['open'],

  data() {
    return { copy: COPY, layers: LAYERS };
  },

  computed: {
    matrix() {
      return layerMatrix(this.rows);
    },
  },

  methods: {
    name(r) {
      return riskParts(r.row.risk).name;
    },
    cellLabel(r, c) {
      const layer = COPY.layers[c.layer];

      return c.objects.length ? COPY.matrix.cell(r.row.id, layer, c.objects.map((o) => `${ o.ref.name } ${ o.chip.text }`).join(', ')) : COPY.matrix.empty(r.row.id, layer);
    },
  },
};
</script>

<template>
  <div
    class="aegis-matrix-wrap"
    data-testid="aegis-matrix"
  >
    <p class="aegis-matrix-caption">
      {{ copy.matrix.caption }}
    </p>
    <table class="aegis-matrix">
      <thead>
        <tr>
          <th scope="col">
            {{ copy.matrix.rowCol }}
          </th>
          <th
            v-for="l in layers"
            :key="l"
            scope="col"
          >
            <span class="aegis-matrix-layer">{{ copy.layers[l] }}</span>
            <span class="aegis-matrix-total">{{ copy.matrix.total(matrix.totals[l].objects, matrix.totals[l].rows) }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="m in matrix.rows"
          :key="m.row.row.id"
          :class="[`aegis-row-${ m.row.tone }`, { selected: selected === m.row.row.id }]"
          :data-testid="`aegis-mrow-${ m.row.row.id }`"
        >
          <th
            scope="row"
            class="aegis-matrix-row"
          >
            <span class="aegis-matrix-id">{{ m.row.row.id }}</span>
            <span class="aegis-matrix-name">{{ name(m.row) }}</span>
          </th>
          <td
            v-for="c in m.cells"
            :key="c.layer"
          >
            <button
              v-if="c.objects.length"
              type="button"
              class="aegis-cell"
              :aria-label="cellLabel(m.row, c)"
              :title="cellLabel(m.row, c)"
              :data-testid="`aegis-cell-${ m.row.row.id }-${ c.layer }`"
              @click="$emit('open', m.row.row.id, c.layer)"
            >
              <span class="aegis-cell-marks">
                <ToneGlyph
                  v-for="(o, i) in c.objects"
                  :key="i"
                  :tone="o.chip.tone"
                  :size="12"
                />
              </span>
              <span class="aegis-cell-n">{{ c.objects.length }}</span>
            </button>
            <span
              v-else
              class="aegis-cell-empty"
              :aria-label="cellLabel(m.row, c)"
            >–</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style lang="scss" scoped>
.aegis-matrix-wrap { overflow-x: auto; }

.aegis-matrix-caption {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 14px;
}

.aegis-matrix {
  width: 100%;
  min-width: 720px;
  table-layout: fixed;
  border-collapse: collapse;

  thead th:first-child { width: 25%; }
  font-size: 14px;

  th, td {
    padding: 0;
    border-bottom: 1px solid var(--border);
    text-align: left;
    vertical-align: middle;
  }

  thead th {
    padding: 8px 8px;
    font-size: 13px;
    word-break: keep-all;
    background: var(--box-bg);
    font-weight: 600;
    vertical-align: bottom;
  }

  td + td, th + td { border-left: 1px solid var(--border); }

  tbody tr.selected { background: var(--sortable-table-hover-bg, var(--box-bg)); }
}

.aegis-matrix-layer { display: block; }

.aegis-matrix-total {
  display: block;
  color: var(--muted);
  font-size: 13px;
  font-weight: 400;
}

.aegis-matrix-row {
  padding: 8px 10px !important;
  border-left: 4px solid transparent;
  font-weight: 400;
}

.aegis-row-ok .aegis-matrix-row { border-left-color: var(--success); }
.aegis-row-info .aegis-matrix-row { border-left: 4px dashed var(--info); }
.aegis-row-warn .aegis-matrix-row { border-left-color: var(--warning); }
.aegis-row-error .aegis-matrix-row { border-left-color: var(--error); }
.aegis-row-none .aegis-matrix-row { border-left: 4px dotted var(--muted); }

.aegis-matrix-id {
  margin-right: 10px;
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-weight: 700;
}

.aegis-matrix-name { font-weight: 400; }

.aegis-cell {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  min-height: 40px;
  padding: 6px 8px;
  border: 0;
  background: none;
  color: var(--body-text);
  font: inherit;
  cursor: pointer;

  &:hover { background: var(--sortable-table-hover-bg, var(--box-bg)); }

  &:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }
}

.aegis-cell-marks {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}

.aegis-cell-n {
  font-family: 'Roboto Mono', Menlo, Consolas, monospace;
  font-weight: 700;
}

.aegis-cell-empty {
  display: block;
  padding: 6px 10px;
  color: var(--muted);
  text-align: center;
}
</style>

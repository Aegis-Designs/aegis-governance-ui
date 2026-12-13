<script>
import { COPY } from '../utils/copy';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * The peek: a 400px column beside the list when the page is at least 1000px
 * wide, otherwise a full-height dialog sheet with a Back button and focus held
 * inside it. The page decides which (it measures its own width, because
 * Rancher's side nav changes it); this part only lays the content out.
 * Esc and Back close it; the page puts focus back on the list.
 */
export default {
  name: 'AgPeekPanel',

  props: {
    sheet: { type: Boolean, default: false },
    label: { type: String, required: true },
  },

  emits: ['close'],

  data() {
    return { copy: COPY };
  },

  mounted() {
    if (this.sheet) {
      // The content may already have put focus inside (?fix= focuses How to fix); keep it there.
      this.$nextTick(() => {
        if (!this.$el.contains(document.activeElement)) {
          this.focusables()[0]?.focus?.();
        }
      });
    }
  },

  methods: {
    focusables() {
      return Array.from(this.$el?.querySelectorAll?.(FOCUSABLE) || []).filter((el) => !el.closest('[hidden]'));
    },
    /** Sheet only: Tab and Shift+Tab cycle inside it. */
    trap(e) {
      if (!this.sheet || e.key !== 'Tab') {
        return;
      }
      const list = this.focusables();

      if (!list.length) {
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const at = document.activeElement;

      if (e.shiftKey && (at === first || !this.$el.contains(at))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !this.$el.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    },
  },
};
</script>

<template>
  <div
    v-if="sheet"
    class="ag-peek-layer"
  >
    <div
      class="ag-peek-scrim"
      aria-hidden="true"
      @click="$emit('close')"
    />
    <section
      class="ag-peek ag-peek-sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="label"
      data-ag-peek
      data-testid="ag-peek"
      @keydown="trap"
    >
      <div class="ag-peek-back">
        <button
          type="button"
          class="ag-link"
          data-testid="ag-peek-back"
          @click="$emit('close')"
        >
          ‹ {{ copy.button.back }}
        </button>
      </div>
      <div class="ag-peek-body">
        <slot />
      </div>
    </section>
  </div>
  <aside
    v-else
    class="ag-peek ag-peek-column"
    :aria-label="label"
    data-ag-peek
    data-testid="ag-peek"
  >
    <div class="ag-peek-body">
      <slot />
    </div>
  </aside>
</template>

<style lang="scss" scoped>
.ag-peek {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--ag-line);
  border-radius: 8px;
  background: var(--ag-card);
}

.ag-peek-column {
  position: sticky;
  top: 12px;
  max-height: calc(100vh - 140px);
}

// Dims the page behind the sheet toward its own background, in light and dark alike.
.ag-peek-scrim {
  position: fixed;
  z-index: 39;
  inset: 0;
  background: color-mix(in srgb, var(--ag-canvas) 60%, transparent);
}

.ag-peek-sheet {
  position: fixed;
  z-index: 40;
  inset: 0 0 0 auto;
  width: min(560px, 100vw);
  border-radius: 0;
  border-width: 0 0 0 1px;
}

.ag-peek-back {
  padding: 12px 24px 0;
}

.ag-peek-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 24px 24px;
}

@keyframes ag-peek-in {
  from { opacity: 0; transform: translateX(12px); }
  to { opacity: 1; transform: none; }
}

@media (prefers-reduced-motion: no-preference) {
  .ag-peek { animation: ag-peek-in 180ms cubic-bezier(.22, 1, .36, 1); }
}
</style>

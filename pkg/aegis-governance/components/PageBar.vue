<script>
/**
 * The 44px page bar: the title and its count, and how fresh the reading is
 * at the right. No search button: Rancher's own header search is one click away.
 */
export default {
  name: 'AgPageBar',

  props: {
    title:     { type: String, required: true },
    product:   { type: String, default: '' },
    count:     { type: Number, default: null },
    freshness: { type: String, default: '' },
  },
};
</script>

<template>
  <header class="ag-pagebar">
    <span
      v-if="product"
      class="ag-pagebar-product"
    >{{ product }}</span>
    <span
      v-if="product"
      class="ag-pagebar-sep"
      aria-hidden="true"
    >/</span>
    <h1 class="ag-pagebar-title">
      {{ title }}
    </h1>
    <span
      v-if="count !== null"
      class="ag-pagebar-count"
      data-testid="ag-count"
    >{{ count }}</span>
    <span
      v-if="freshness"
      class="ag-pagebar-fresh"
      data-testid="ag-freshness"
    >{{ freshness }}</span>
    <slot />
  </header>
</template>

<style lang="scss" scoped>
.ag-pagebar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  border-bottom: 1px solid var(--ag-line);
}

.ag-pagebar-product,
.ag-pagebar-sep {
  color: var(--ag-muted);
  font-size: 15px;
  line-height: 20px;
}

.ag-pagebar-title {
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
}

.ag-pagebar-count {
  color: var(--ag-muted);
  font-size: 13px;
}

.ag-pagebar-fresh {
  min-width: 0;
  margin-left: auto;
  overflow: hidden;
  color: var(--ag-muted);
  font-size: 12px;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

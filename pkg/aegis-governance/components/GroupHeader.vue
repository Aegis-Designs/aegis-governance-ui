<script>
/** A 32px sticky group header: the group's name and how many rows it holds. */
export default {
  name: 'AgGroupHeader',

  props: {
    id:    { type: String, required: true },
    title: { type: String, required: true },
    count: { type: Number, required: true },
  },
};
</script>

<template>
  <div
    class="ag-group-head"
    role="presentation"
  >
    <h2
      :id="id"
      class="ag-group-title"
    >
      {{ title }}
    </h2>
    <span class="ag-group-count">{{ count }}</span>
  </div>
</template>

<style lang="scss" scoped>
.ag-group-head {
  position: sticky;
  z-index: 2;
  top: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 0 16px;
  border-bottom: 1px solid var(--ag-line);
  background: var(--ag-canvas);
}

.ag-group-title {
  font-size: 12px;
  font-weight: 600;
  line-height: 16px;
}

.ag-group-count {
  color: var(--ag-muted);
  font-size: 12px;
  line-height: 16px;
}
</style>

<script>
/** A property row in the peek: a fixed label column and the value beside it. */
export default {
  name: 'AgProp',

  props: {
    label: { type: String, required: true },
    mono:  { type: Boolean, default: false },
  },
};
</script>

<template>
  <div class="ag-prop">
    <dt>{{ label }}</dt>
    <dd :class="{ 'ag-prop-mono': mono }">
      <slot />
    </dd>
  </div>
</template>

<style lang="scss" scoped>
.ag-prop {
  display: grid;
  grid-template-columns: 104px minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  padding: 5px 0;

  dt {
    color: var(--ag-muted);
    font-size: 12px;
    line-height: 16px;
  }

  dd {
    min-width: 0;
    margin: 0;
    font-size: 13px;
    line-height: 20px;
    overflow-wrap: anywhere;
  }
}

.ag-prop-mono {
  font-family: var(--ag-mono);
  font-size: 12px !important;
}
</style>

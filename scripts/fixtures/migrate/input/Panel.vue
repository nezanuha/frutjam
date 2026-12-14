<template>
  <section :class="['collapsible', { 'is-collapsible-open': open }]" class="surface-1">
    <table class="table table-zebra-rows"></table>
    <span :class="open ? 'badge badge-rounded' : 'badge'">{{ open ? 'surface-1' : '' }}</span>
    <div class="rating"><input v-for="n in 3" :key="n" type="radio" :class="`rate rate-${color} mask mask-star`" :aria-label="n"></div>
  </section>
</template>

<script setup>
import { computed } from "vue"
const props = defineProps({ open: Boolean, color: String })
const state = computed(() => (props.open ? "toc-link-active" : ""))
</script>

<style scoped>
.collapsible { --peek-height: 4rem; }
.surface-1 { padding: 1rem; }
</style>

<script>
  export let open = false
  export let color = "warning"
  const tone = "surface-1"
</script>

<div class="collapsible" class:is-collapsible-open={open} class:surface-1={!open}>
  {#each [1, 2, 3] as n}
    <input type="radio" class="rate rate-{color} mask mask-star" aria-label={n} />
  {/each}
  {#if open}
    <p class="text-on-base-muted {open ? 'surface-2' : ''}">Open</p>
  {:else}
    <p class="para-3xl">Closed</p>
  {/if}
</div>

<style>
  :global(.surface-1) { border-radius: 1rem; }
</style>

export function openAll(root) {
  root.querySelectorAll(".collapsible").forEach((el) => {
    el.classList.add("collapsible-when-open")
    el.classList.remove("collapsible-when-closed")
    el.style.setProperty("--collapsible-peek-height", "0")
  })
  const active = root.querySelector(".toc .toc-active")
  if (active) active.className = "toc-link toc-active"
  root.insertAdjacentHTML("beforeend", `<div class="surface-soft ${active ? "surface-strong" : ""}">Done</div>`)
  return root.dataset.variant === "surface-1"
}

export const shapes = { pill: "badge-rounded", soft: "surface-1" }

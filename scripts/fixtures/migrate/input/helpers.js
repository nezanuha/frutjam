export function openAll(root) {
  root.querySelectorAll(".collapsible").forEach((el) => {
    el.classList.add("is-collapsible-open")
    el.classList.remove("is-collapsible-close")
    el.style.setProperty("--peek-height", "0")
  })
  const active = root.querySelector(".toc .toc-link-active")
  if (active) active.className = "toc-link toc-link-active"
  root.insertAdjacentHTML("beforeend", `<div class="surface-1 ${active ? "surface-2" : ""}">Done</div>`)
  return root.dataset.variant === "surface-1"
}

export const shapes = { pill: "badge-rounded", soft: "surface-1" }

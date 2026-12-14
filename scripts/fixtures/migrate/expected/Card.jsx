import clsx from "clsx"

export function Card({ raised, children }) {
  return (
    <div className={clsx("card surface-soft", raised && "surface-strong", { "border-primary-strong": raised })}>
      <div className="card-body" style={{ "--card-padding": "2rem" }}>{children}</div>
      <img className="avatar mask mask-shape-hexagon" src="/a.png" alt="" />
      <input className="input" aria-label="Name" />
      <p>surface-1 in JSX text stays</p>
    </div>
  )
}

export function Stars({ color = "warning" }) {
  return (
    <div className="rating">
      {[1, 2, 3].map((n) => <input key={n} type="radio" className={`rating-item rate-${color} mask mask-shape-star`} aria-label={`${n} stars`} />)}
    </div>
  )
}

export function Hearts() {
  return (
    <div className="rating rating-error rating-sm">
      <input type="radio" className="rating-item mask mask-shape-heart" aria-label="1 heart" />
      <input type="radio" className="rating-item mask mask-shape-heart" aria-label="2 hearts" />
    </div>
  )
}

export const isRate = (variant) => variant === "rate"
const label = "surface-1 is the 2.x name"

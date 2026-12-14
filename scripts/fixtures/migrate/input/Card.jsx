import clsx from "clsx"

export function Card({ raised, children }) {
  return (
    <div className={clsx("card surface-1", raised && "surface-2", { "border-primary-line": raised })}>
      <div className="card-body" style={{ "--card-content-padding": "2rem" }}>{children}</div>
      <img className="avatar mask mask-hexagon" src="/a.png" alt="" />
      <input className="input input-outline" aria-label="Name" />
      <p>surface-1 in JSX text stays</p>
    </div>
  )
}

export function Stars({ color = "warning" }) {
  return (
    <div className="rating">
      {[1, 2, 3].map((n) => <input key={n} type="radio" className={`rate rate-${color} mask mask-star`} aria-label={`${n} stars`} />)}
    </div>
  )
}

export function Hearts() {
  return (
    <div className="rating rating-sm">
      <input type="radio" className="rate rate-error mask mask-heart" aria-label="1 heart" />
      <input type="radio" className="rate rate-error mask mask-heart" aria-label="2 hearts" />
    </div>
  )
}

export const isRate = (variant) => variant === "rate"
const label = "surface-1 is the 2.x name"

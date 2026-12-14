import { cva, type VariantProps } from "class-variance-authority"
import { useEffect, useRef } from "react"

const item = cva("rating-item mask mask-shape-star", {
  variants: {
    color: { warning: "rating-warning", error: "rating-error" },
  },
})

type Props = VariantProps<typeof item> & { count: number }

export function Rating<T extends Props>({ count, color }: T) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelectorAll<HTMLInputElement>(".rating-item").forEach((el) => el.classList.add("surface-soft"))
  }, [])
  const styles: Record<string, string> = {}
  return (
    <div ref={ref} className="rating">
      {Array.from({ length: count }, (_, i) => <input key={i} className={item({ color })} aria-label={`${i + 1}`} />)}
      <span className={styles["surface-1"]} />
    </div>
  )
}

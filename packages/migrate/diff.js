/**
 * A unified diff of two versions of a file, for --dry-run. Lines are
 * compared after the common head and tail are set aside, so a large file
 * with a few changed lines costs little.
 */
export function unifiedDiff(path, before, after, context = 3) {
  const a = before.split("\n")
  const b = after.split("\n")
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  const midA = a.slice(head, a.length - tail)
  const midB = b.slice(head, b.length - tail)

  // The codemod edits inside lines, so the line counts match and line i
  // pairs with line i: runs of changed lines become removals, then additions.
  // Otherwise the longest common subsequence of the middles.
  const ops = []
  if (midA.length === midB.length) {
    for (let i = 0; i < midA.length; ) {
      if (midA[i] === midB[i]) { ops.push([" ", midA[i]]); i++; continue }
      let j = i
      while (j < midA.length && midA[j] !== midB[j]) j++
      for (let k = i; k < j; k++) ops.push(["-", midA[k]])
      for (let k = i; k < j; k++) ops.push(["+", midB[k]])
      i = j
    }
  } else if (midA.length * midB.length > 4_000_000) {
    for (const line of midA) ops.push(["-", line])
    for (const line of midB) ops.push(["+", line])
  } else {
    const n = midA.length
    const m = midB.length
    const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = midA[i] === midB[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    let i = 0
    let j = 0
    while (i < n || j < m) {
      if (i < n && j < m && midA[i] === midB[j]) { ops.push([" ", midA[i]]); i++; j++ }
      else if (i < n && (j === m || lcs[i + 1][j] >= lcs[i][j + 1])) { ops.push(["-", midA[i]]); i++ }
      else { ops.push(["+", midB[j]]); j++ }
    }
  }
  const all = [...a.slice(0, head).map((l) => [" ", l]), ...ops, ...a.slice(a.length - tail).map((l) => [" ", l])]

  // Group into hunks with `context` unchanged lines around each change.
  const out = [`--- a/${path}`, `+++ b/${path}`]
  let oldLine = 1
  let newLine = 1
  const lines = all.map(([op, text]) => {
    const row = { op, text, oldLine, newLine }
    if (op !== "+") oldLine++
    if (op !== "-") newLine++
    return row
  })
  for (let i = 0; i < lines.length; ) {
    if (lines[i].op === " ") { i++; continue }
    let start = Math.max(0, i - context)
    let end = i
    while (end < lines.length) {
      if (lines[end].op !== " ") { end++; continue }
      let k = end
      while (k < lines.length && lines[k].op === " ") k++
      if (k === lines.length || k - end > context * 2) break
      end = k
    }
    end = Math.min(lines.length, end + context)
    const hunk = lines.slice(start, end)
    const oldCount = hunk.filter((l) => l.op !== "+").length
    const newCount = hunk.filter((l) => l.op !== "-").length
    out.push(`@@ -${hunk[0].oldLine},${oldCount} +${hunk[0].newLine},${newCount} @@`)
    for (const l of hunk) out.push(l.op + l.text)
    i = end
  }
  return out.join("\n")
}

/**
 * «Чертёж»: figures inside a sentence in IBM Plex Mono (`.num`), words stay in Fira Sans.
 * «44% готово» → <span class="num">44%</span> готово. Text only; no markup in, no markup out
 * other than the spans.
 */
const RUN = /(\d[\d.,:/]*(?:\s?%)?)/

export function MonoNums({ text }: { text: string }) {
  const parts = text.split(RUN)
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <span key={i} className="num">{part}</span> : part))}
    </>
  )
}

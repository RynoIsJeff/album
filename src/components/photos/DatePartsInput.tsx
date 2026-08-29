"use client"

import { useRef, useState, useEffect } from "react"

interface Props {
  value: string  // "YYYY-MM-DD" or ""
  onChange: (val: string) => void
  variant?: "light" | "dark"
}

type Parts = { y: string; m: string; d: string }

function split(value: string): Parts {
  const p = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return { y: p?.[1] ?? "", m: p?.[2] ?? "", d: p?.[3] ?? "" }
}

export default function DatePartsInput({ value, onChange, variant = "light" }: Props) {
  const [parts, setParts] = useState<Parts>(() => split(value))

  // Mirrors `parts`, but updated synchronously inside the handlers. Auto-advance
  // calls focus() from within onChange, so the previous field's blur runs before
  // React has re-rendered — the blur handler has to see the digit that was just
  // typed rather than the one from the last render.
  const partsRef = useRef(parts)

  // What we last sent up. The parent echoes it back as `value`, and that echo must
  // not overwrite what is being typed: a single-digit month is emitted padded
  // ("1" -> "01"), which would refill the 2-char input and block the next digit.
  const lastEmitted = useRef(value)

  const mRef = useRef<HTMLInputElement>(null)
  const dRef = useRef<HTMLInputElement>(null)

  // Sync when the parent changes the value itself (e.g. switching photos).
  useEffect(() => {
    if (value === lastEmitted.current) return
    lastEmitted.current = value
    const next = split(value)
    partsRef.current = next
    setParts(next)
  }, [value])

  const commit = (next: Parts) => {
    partsRef.current = next
    setParts(next)

    const mo = Number(next.m)
    const da = Number(next.d)
    const complete =
      next.y.length === 4 &&
      next.m.length >= 1 && mo >= 1 && mo <= 12 &&
      next.d.length >= 1 && da >= 1 && da <= 31
    const emitted = complete
      ? `${next.y}-${next.m.padStart(2, "0")}-${next.d.padStart(2, "0")}`
      : ""

    lastEmitted.current = emitted
    onChange(emitted)
  }

  const change = (key: keyof Parts, raw: string, max: number) => {
    const v = raw.replace(/\D/g, "").slice(0, max)
    commit({ ...partsRef.current, [key]: v })
    return v
  }

  // Pad "3" to "03" when leaving the field, but drop a lone "0" rather than
  // padding it to an out-of-range "00".
  const padOnBlur = (key: "m" | "d") => {
    const cur = partsRef.current[key]
    if (cur.length !== 1) return
    commit({ ...partsRef.current, [key]: cur === "0" ? "" : cur.padStart(2, "0") })
  }

  const isDark = variant === "dark"
  const inputCls = isDark
    ? "w-full text-center text-sm rounded-lg py-3 bg-white/10 text-white placeholder-white/30 border border-white/20 outline-none focus:border-white/50"
    : "w-full text-center text-sm rounded-xl py-3 border outline-none focus:border-stone-400"
  const inputStyle = isDark ? {} : { borderColor: "var(--border)" }
  const labelCls = `text-xs text-center mt-1 ${isDark ? "text-white/40" : "text-stone-400"}`

  return (
    <div className="flex items-start gap-2">
      {/* Year */}
      <div className="flex-[5]">
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="YYYY"
          maxLength={4}
          value={parts.y}
          className={inputCls}
          style={inputStyle}
          onChange={(e) => {
            if (change("y", e.target.value, 4).length === 4) mRef.current?.select()
          }}
        />
        <p className={labelCls}>Year</p>
      </div>

      <span className={`text-lg mt-2.5 ${isDark ? "text-white/30" : "text-stone-300"}`}>/</span>

      {/* Month */}
      <div className="flex-[3]">
        <input
          ref={mRef}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="MM"
          maxLength={2}
          value={parts.m}
          className={inputCls}
          style={inputStyle}
          onChange={(e) => {
            if (change("m", e.target.value, 2).length === 2) dRef.current?.select()
          }}
          onBlur={() => padOnBlur("m")}
        />
        <p className={labelCls}>Month</p>
      </div>

      <span className={`text-lg mt-2.5 ${isDark ? "text-white/30" : "text-stone-300"}`}>/</span>

      {/* Day */}
      <div className="flex-[3]">
        <input
          ref={dRef}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="DD"
          maxLength={2}
          value={parts.d}
          className={inputCls}
          style={inputStyle}
          onChange={(e) => change("d", e.target.value, 2)}
          onBlur={() => padOnBlur("d")}
        />
        <p className={labelCls}>Day</p>
      </div>
    </div>
  )
}

"use client"

import { useRef, useState, useEffect } from "react"

interface Props {
  value: string  // "YYYY-MM-DD" or ""
  onChange: (val: string) => void
  variant?: "light" | "dark"
}

export default function DatePartsInput({ value, onChange, variant = "light" }: Props) {
  const parts = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const [y, setY] = useState(parts?.[1] ?? "")
  const [m, setM] = useState(parts?.[2] ?? "")
  const [d, setD] = useState(parts?.[3] ?? "")

  const mRef = useRef<HTMLInputElement>(null)
  const dRef = useRef<HTMLInputElement>(null)

  // What we last sent up. The parent echoes it back as `value`, and that echo
  // must not overwrite what is being typed: a single-digit month is emitted
  // padded ("1" -> "01"), and syncing that back would fill the 2-char input
  // and block the second digit.
  const lastEmitted = useRef(value)

  // Sync when parent resets the value (e.g. switching photos)
  useEffect(() => {
    if (value === lastEmitted.current) return
    lastEmitted.current = value
    const p = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    const ny = p?.[1] ?? ""
    const nm = p?.[2] ?? ""
    const nd = p?.[3] ?? ""
    setY(ny); setM(nm); setD(nd)
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps

  const emit = (year: string, month: string, day: string) => {
    const mo = Number(month)
    const da = Number(day)
    const complete =
      year.length === 4 &&
      month.length >= 1 && mo >= 1 && mo <= 12 &&
      day.length >= 1 && da >= 1 && da <= 31
    const next = complete
      ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`
      : ""
    lastEmitted.current = next
    onChange(next)
  }

  // Pad "3" to "03" on blur, but drop a lone "0" rather than padding it to an
  // out-of-range "00".
  const padOnBlur = (part: string) =>
    part.length === 1 ? (part === "0" ? "" : part.padStart(2, "0")) : part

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
          value={y}
          className={inputCls}
          style={inputStyle}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 4)
            setY(v)
            emit(v, m, d)
            if (v.length === 4) mRef.current?.focus()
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
          value={m}
          className={inputCls}
          style={inputStyle}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 2)
            setM(v)
            emit(y, v, d)
            if (v.length === 2) dRef.current?.focus()
          }}
          onBlur={() => {
            const padded = padOnBlur(m)
            if (padded !== m) { setM(padded); emit(y, padded, d) }
          }}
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
          value={d}
          className={inputCls}
          style={inputStyle}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 2)
            setD(v)
            emit(y, m, v)
          }}
          onBlur={() => {
            const padded = padOnBlur(d)
            if (padded !== d) { setD(padded); emit(y, m, padded) }
          }}
        />
        <p className={labelCls}>Day</p>
      </div>
    </div>
  )
}

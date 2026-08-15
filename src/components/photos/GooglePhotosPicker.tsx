"use client"

import { useEffect, useRef, useState } from "react"

// Minimal types for the Google Identity Services library
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(cfg: {
            client_id: string
            scope: string
            callback: (r: { access_token?: string; error?: string; error_description?: string }) => void
          }): { requestAccessToken(opts?: { prompt?: string }): void }
        }
      }
    }
  }
}

const SCOPE = "https://www.googleapis.com/auth/photospicker.mediaitems.readonly"
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ""

type Phase = "idle" | "auth" | "picking" | "downloading" | "error"

interface Props {
  onFiles: (files: File[]) => void
  disabled?: boolean
}

export default function GooglePhotosPicker({ onFiles, disabled }: Props) {
  const [phase, setPhase] = useState<Phase>("idle")
  const [progress, setProgress] = useState("")
  const gisLoaded = useRef(false)

  // Pre-load the Google Identity Services script on mount
  useEffect(() => {
    if (typeof window === "undefined" || gisLoaded.current) return
    if (window.google?.accounts?.oauth2) { gisLoaded.current = true; return }
    const s = document.createElement("script")
    s.src = "https://accounts.google.com/gsi/client"
    s.async = true
    s.defer = true
    s.onload = () => { gisLoaded.current = true }
    document.head.appendChild(s)
  }, [])

  const getToken = (): Promise<string> =>
    new Promise((resolve, reject) => {
      const run = () => {
        const client = window.google!.accounts.oauth2.initTokenClient({
          client_id: CLIENT_ID,
          scope: SCOPE,
          callback: (r) => {
            if (r.access_token) resolve(r.access_token)
            else reject(new Error(r.error_description || r.error || "Auth failed"))
          },
        })
        client.requestAccessToken()
      }

      if (window.google?.accounts?.oauth2) {
        run()
      } else {
        // GIS not loaded yet — load now and retry
        const s = document.createElement("script")
        s.src = "https://accounts.google.com/gsi/client"
        s.onload = run
        s.onerror = () => reject(new Error("Failed to load Google Sign-In"))
        document.head.appendChild(s)
      }
    })

  const handleClick = async () => {
    if (!CLIENT_ID) {
      setProgress("Google Photos not configured — see setup instructions below")
      setPhase("error")
      return
    }

    // Open a blank popup immediately (before any await) so mobile browsers don't block it
    const popup = window.open("about:blank", "_blank", "width=960,height=680,menubar=no,toolbar=no,location=no")

    setPhase("auth")
    setProgress("Connecting to Google…")

    try {
      const token = await getToken()

      // Create a Google Photos Picker session
      setPhase("picking")
      setProgress("Opening Google Photos…")

      const sessRes = await fetch("https://photospicker.googleapis.com/v1/sessions", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!sessRes.ok) {
        const err = await sessRes.json().catch(() => ({}))
        throw new Error(err.error?.message || "Could not open Google Photos picker")
      }
      const sess = await sessRes.json()

      // Navigate the pre-opened popup to the picker
      if (popup && !popup.closed) {
        popup.location.href = sess.pickerUri
      } else {
        // Popup was blocked; fall back to same-tab navigation (user returns via back button)
        window.open(sess.pickerUri, "_blank")
      }

      // Poll until the user finishes selecting (or closes the popup)
      const pollMs = Math.max((parseInt(sess.pollingConfig?.pollInterval) || 2) * 1000, 1500)

      await new Promise<void>((resolve, reject) => {
        const timer = setInterval(async () => {
          try {
            const checkRes = await fetch(
              `https://photospicker.googleapis.com/v1/sessions/${sess.id}`,
              { headers: { Authorization: `Bearer ${token}` } }
            )
            const check = await checkRes.json()

            if (check.mediaItemsSet) {
              clearInterval(timer)
              resolve()
              return
            }

            // If user closed the popup without finishing, treat as cancel
            if (popup?.closed && !check.mediaItemsSet) {
              clearInterval(timer)
              reject(new Error("cancelled"))
            }
          } catch {
            // Network blip — keep polling
          }
        }, pollMs)

        // Hard timeout after 10 minutes
        setTimeout(() => {
          clearInterval(timer)
          reject(new Error("Picker timed out — please try again"))
        }, 10 * 60 * 1000)
      })

      popup?.close()

      // Fetch all selected media items (paginated)
      setPhase("downloading")
      const items: any[] = []
      let pageToken: string | undefined
      do {
        const url = new URL(`https://photospicker.googleapis.com/v1/sessions/${sess.id}/mediaItems`)
        if (pageToken) url.searchParams.set("pageToken", pageToken)
        const res = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } })
        const data = await res.json()
        items.push(...(data.mediaItems ?? []))
        pageToken = data.nextPageToken
      } while (pageToken)

      // Download each selected photo (=d suffix → direct download URL, no auth needed)
      const files: File[] = []
      for (let i = 0; i < items.length; i++) {
        const item = items[i]
        setProgress(`Downloading ${i + 1} of ${items.length}…`)
        const res = await fetch(item.mediaFile.baseUrl + "=d")
        if (!res.ok) throw new Error(`Failed to download ${item.mediaFile.filename}`)
        const blob = await res.blob()
        files.push(
          new File([blob], item.mediaFile.filename || `photo_${item.id}.jpg`, {
            type: item.mediaFile.mimeType || "image/jpeg",
          })
        )
      }

      setPhase("idle")
      setProgress("")
      onFiles(files)
    } catch (err: any) {
      popup?.close()
      if (err.message === "cancelled") {
        setPhase("idle")
        setProgress("")
        return
      }
      setProgress(err.message || "Something went wrong")
      setPhase("error")
    }
  }

  const busy = phase === "auth" || phase === "picking" || phase === "downloading"

  if (!CLIENT_ID) {
    return (
      <div className="rounded-xl border p-4 text-sm" style={{ borderColor: "var(--border)", background: "#fefce8" }}>
        <p className="font-medium mb-1">⚙️ Google Photos setup needed</p>
        <ol className="list-decimal list-inside space-y-0.5 text-xs" style={{ color: "var(--muted)" }}>
          <li>Go to <strong>console.cloud.google.com</strong> → Create a project</li>
          <li>Enable <strong>Google Photos Picker API</strong></li>
          <li>Create an <strong>OAuth 2.0 Client ID</strong> (Web application type)</li>
          <li>Add your site URL as an Authorised JavaScript origin</li>
          <li>Add <code className="bg-amber-100 px-1 rounded">NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-client-id</code> to your Vercel env vars</li>
        </ol>
      </div>
    )
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || busy}
        className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl border text-sm font-medium transition-colors active:scale-[0.99] disabled:opacity-60"
        style={{ borderColor: "var(--border)", background: "white", color: "var(--foreground)" }}
      >
        {/* Google Photos pinwheel icon */}
        <svg viewBox="0 0 20 20" className="w-5 h-5 shrink-0" aria-hidden="true">
          <circle cx="6.5" cy="6.5" r="4.5" fill="#EA4335" />
          <circle cx="13.5" cy="6.5" r="4.5" fill="#FBBC04" />
          <circle cx="6.5" cy="13.5" r="4.5" fill="#4285F4" />
          <circle cx="13.5" cy="13.5" r="4.5" fill="#34A853" />
          <circle cx="10" cy="10" r="2.5" fill="white" />
        </svg>
        {busy ? progress : "Add from Google Photos"}
      </button>

      {phase === "error" && (
        <p className="text-xs text-red-600 px-1">{progress}</p>
      )}
      {phase === "picking" && (
        <p className="text-xs text-center px-1" style={{ color: "var(--muted)" }}>
          Select photos in the Google Photos window, then click Done
        </p>
      )}
    </div>
  )
}

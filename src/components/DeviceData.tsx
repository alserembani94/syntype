/**
 * Run history on this device (src/lib/history.ts): how much is stored, asking
 * the browser to keep it, export and import, and clearing it. In Settings, and
 * in short in My runs, where clearing one language's runs stays.
 */
import { useEffect, useRef, useState } from 'react'
import { Tip } from '@/components/composites/tip'
import { useToast } from '@/components/composites/use-toast'
import { AlertDialog, AlertDialogCancel, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { keepSafe, storageInfo, type History } from '../lib/history'

type Info = { bytes: number | null; persisted: boolean }

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)

function useStorageInfo() {
  const [info, setInfo] = useState<Info | null>(null)
  useEffect(() => {
    // storageInfo() never rejects: it answers "unknown" instead.
    void storageInfo().then(setInfo)
  }, [])
  return [info, setInfo] as const
}

/** "Saved in this browser · 120 KB · kept safe ✓" */
function Saved({ info }: { info: Info | null }) {
  return (
    <span className="mr-1">
      Saved in this browser{info?.bytes != null && ` · ${size(info.bytes)}`}
      {info?.persisted && ' · kept safe ✓'}
    </span>
  )
}

/** Clearing, after asking: one language's runs (when given) or everything. */
function ClearButton({ label, store, language, onChanged }: { label: string; store: History; language?: { id: string; name: string }; onChanged: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const toast = useToast()
  const clear = async (lang?: string) => {
    try {
      await store.clear(lang)
    } catch (err) {
      return toast.show(`Couldn’t clear your runs: ${(err as Error).message}`, { tone: 'error' })
    }
    setConfirming(false)
    toast.show(lang && language ? `Cleared your ${language.name} runs.` : 'Cleared all runs on this device.')
    onChanged()
  }
  return (
    <>
      <Button variant="destructive" size="sm" onPress={() => setConfirming(true)}>
        {label}
      </Button>
      <AlertDialog isOpen={confirming} onOpenChange={setConfirming} isDismissable>
        <AlertDialogHeader>
          <AlertDialogTitle>{language ? `Clear your ${language.name} runs?` : 'Clear all runs on this device?'}</AlertDialogTitle>
          <AlertDialogDescription>
            Runs, their replays and your bests here are deleted. Runs on the leaderboards stay. Export a copy first if you want to keep them.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:flex-wrap">
          <AlertDialogCancel autoFocus>Cancel</AlertDialogCancel>
          <Button variant="destructive" onPress={() => void clear(language?.id)}>
            {language ? `Clear ${language.name} runs` : 'Clear everything'}
          </Button>
        </AlertDialogFooter>
      </AlertDialog>
    </>
  )
}

/** Everything, for Settings. */
export function DeviceData({ store, onChanged = () => {} }: { store: History; onChanged?: () => void }) {
  const [info, setInfo] = useStorageInfo()
  const fileRef = useRef<HTMLInputElement>(null)
  const toast = useToast()

  const exportFile = async () => {
    let data: Awaited<ReturnType<typeof store.exportAll>>
    try {
      data = await store.exportAll()
    } catch (err) {
      return toast.show(`Couldn’t export your runs: ${(err as Error).message}`, { tone: 'error' })
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `syntype-history-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.show(`Exported ${data.runs.length} runs.`)
  }

  const importFile = async (file: File) => {
    try {
      const { added, skipped } = await store.importAll(JSON.parse(await file.text()))
      toast.show(`Imported ${added} ${added === 1 ? 'run' : 'runs'}${skipped ? `; ${skipped} already here or unreadable` : ''}.`)
      onChanged()
    } catch (err) {
      toast.show(err instanceof SyntaxError ? 'That file isn’t a Syntype history file.' : (err as Error).message, { tone: 'error' })
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Saved info={info} />
      {info && !info.persisted && (
        <Tip label="Ask the browser not to delete this site’s data when the disk fills up">
          <Button
            variant="outline"
            size="sm"
            // keepSafe() never rejects: it answers false instead.
            onPress={() =>
              void keepSafe().then((kept) => {
                setInfo({ ...info, persisted: kept })
                toast.show(kept ? 'Your browser will keep your history.' : 'Your browser didn’t agree this time. Export a copy to be sure.')
              })
            }
          >
            Keep my history safe
          </Button>
        </Tip>
      )}
      <Button variant="outline" size="sm" onPress={() => void exportFile()}>
        Export
      </Button>
      <Button variant="outline" size="sm" onPress={() => fileRef.current?.click()}>
        Import
      </Button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          // importFile() shows its own failure.
          if (f) void importFile(f)
          e.target.value = ''
        }}
      />
      <ClearButton label="Clear all runs…" store={store} onChanged={onChanged} />
    </div>
  )
}

/** In short, for My runs: the size, clearing this language's runs, and the way to the rest in Settings. */
export function DeviceDataLine({
  store,
  language,
  onChanged,
  onSettings,
}: {
  store: History
  language: { id: string; name: string }
  onChanged: () => void
  onSettings?: () => void
}) {
  const [info] = useStorageInfo()
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Saved info={info} />
      <ClearButton label={`Clear ${language.name} runs…`} store={store} language={language} onChanged={onChanged} />
      {onSettings && (
        <Button variant="link" size="sm" onPress={onSettings}>
          Export, import and more in Settings
        </Button>
      )}
    </div>
  )
}

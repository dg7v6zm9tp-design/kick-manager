export default function App() {
  return (
    <main className="min-h-full flex flex-col items-center justify-center gap-6 px-4 text-center">
      <h1 className="font-display text-5xl font-bold tracking-tight">Kick Manager</h1>
      <p className="text-mut max-w-sm">
        Übernimm einen fiktiven Verein und führe ihn durch die Saison.
      </p>
      <button className="min-h-11 rounded-xl bg-club px-6 font-semibold text-club-ink">
        Neues Spiel
      </button>
    </main>
  )
}

export type RecruiterNote = {
  id: string;
  text: string;
  author: string;
  createdAt: string;
  tags: string[];
};

/**
 * Read-only legacy presentation for sections that have no notes endpoint.
 * Application notes use the API-backed panel in ApplicationDetailView.
 */
export function RecruiterNotesPanel({
  initialNotes,
  description,
}: {
  initialNotes: readonly RecruiterNote[];
  description: string;
}) {
  return <section aria-labelledby="recruiter-notes-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <h2 className="text-lg font-semibold text-slate-950" id="recruiter-notes-heading">Recruiter Notes</h2>
    <p className="mt-1 text-sm text-slate-500">{description}</p>
    <p className="mt-3 text-xs text-slate-500">Adding notes is available only from application records.</p>
    <ol aria-label="Recruiter note history" className="mt-5 space-y-3">
      {initialNotes.map((note) => <li className="rounded-xl border border-slate-100 bg-slate-50/70 p-4" key={note.id}>
        <div className="flex flex-wrap items-start justify-between gap-2"><p className="text-sm font-semibold text-slate-900">{note.author}</p><time className="text-xs text-slate-500">{note.createdAt}</time></div>
        <p className="mt-2 break-words text-sm leading-6 text-slate-700">{note.text}</p>
        {note.tags.length > 0 && <ul aria-label="Note tags" className="mt-3 flex flex-wrap gap-2">{note.tags.map((tag) => <li className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800" key={tag}>{tag}</li>)}</ul>}
      </li>)}
    </ol>
  </section>;
}

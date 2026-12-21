"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { createNote, getNotes, updateNote, deleteNote } from "@/services/notes";
import { Spinner } from "@/components/ui/spinner";
import Modal from "@/components/Modal";

type Note = {
  id: string;
  attemptId?: string;
  sectionId?: string;
  selectedText?: string;
  content: string;
  createdAt: string;
  updatedAt: string;
};

type NotesPanelProps = {
  attemptId?: string;
  sectionId?: string;
  className?: string;
};

export default function NotesPanel({ attemptId, sectionId, className = "" }: NotesPanelProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [newContent, setNewContent] = useState("");
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void fetchNotes();
  }, [attemptId]);

  const fetchNotes = async () => {
    try {
      setLoading(true);
      const res = await getNotes({ attemptId, pageSize: 50 });
      const data = res.data?.data?.items ?? res.data?.items ?? [];
      setNotes(data);
    } catch (err) {
      console.error("Failed to fetch notes:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!newContent.trim() || creating) return;
    try {
      setCreating(true);
      await createNote({
        attemptId,
        sectionId,
        content: newContent.trim(),
      });
      setNewContent("");
      await fetchNotes();
    } catch (err) {
      console.error("Failed to create note:", err);
    } finally {
      setCreating(false);
    }
  };

  const handleEdit = (note: Note) => {
    setEditingId(note.id);
    setEditContent(note.content);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditContent("");
  };

  const handleSaveEdit = async (noteId: string) => {
    if (!editContent.trim()) return;
    try {
      setSaving(true);
      await updateNote(noteId, editContent.trim());
      setNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? { ...n, content: editContent.trim(), updatedAt: new Date().toISOString() }
            : n
        )
      );
      setEditingId(null);
      setEditContent("");
    } catch (err) {
      console.error("Failed to update note:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteId) return;
    try {
      setDeleting(true);
      await deleteNote(pendingDeleteId);
      setNotes((prev) => prev.filter((n) => n.id !== pendingDeleteId));
      setPendingDeleteId(null);
    } catch (err) {
      console.error("Failed to delete note:", err);
    } finally {
      setDeleting(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString("en-US", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className={`space-y-4 px-5 py-4 ${className}`}>
      {/* Quick Note Composer */}
      <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
        <textarea
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          placeholder="Jot down a quick note for this test..."
          rows={2}
          className="w-full resize-none rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-normal text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
        />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={!newContent.trim() || creating}
            className="inline-flex h-8 items-center justify-center rounded-[8px] border border-transparent bg-[#2563EB] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100"
          >
            {creating ? "Adding..." : "Add note"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#DBEAFE] border-t-[#2563EB]" />
        </div>
      ) : notes.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#CBD5E1] bg-white px-4 py-8 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">No notes yet</p>
          <p className="mt-1 text-xs text-[#64748B]">
            Use the Note tool (N) to highlight passage text, or write a quick note above.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
            <span>
              Saved notes (<span className="tabular-nums">{notes.length}</span>)
            </span>
          </div>

          <AnimatePresence mode="popLayout">
            {notes.map((note) => (
              <motion.div
                key={note.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-white"
              >
                {note.selectedText && (
                  <div className="border-b border-[#E2E8F0] bg-[#EFF6FF] px-3.5 py-2">
                    <p className="line-clamp-2 text-xs italic text-[#1D4ED8]">
                      &ldquo;{note.selectedText}&rdquo;
                    </p>
                  </div>
                )}

                <div className="px-3.5 pt-3 pb-2.5">
                  {editingId === note.id ? (
                    <div className="space-y-2.5">
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        rows={3}
                        className="w-full resize-none rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-normal text-[#0F172A] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
                        autoFocus
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="inline-flex h-8 items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(note.id)}
                          disabled={saving || !editContent.trim()}
                          className="inline-flex h-8 items-center justify-center gap-1 rounded-[8px] border border-transparent bg-[#2563EB] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100"
                        >
                          {saving ? (
                            <Spinner className="h-3.5 w-3.5 border border-white/30 border-t-white" />
                          ) : (
                            "Save"
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#0F172A]">
                        {note.content}
                      </p>

                      <div className="mt-2.5 flex items-center justify-between border-t border-[#F1F5F9] pt-2">
                        <span className="text-[11px] tabular-nums text-[#64748B]">
                          {formatDate(note.createdAt)}
                        </span>

                        <div className="-mr-2 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEdit(note)}
                            className="rounded-[6px] px-2 py-0.5 text-xs font-semibold text-[#2563EB] transition-colors hover:bg-[#EFF6FF]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(note.id)}
                            className="rounded-[6px] px-2 py-0.5 text-xs font-semibold text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <Modal
        open={Boolean(pendingDeleteId)}
        onClose={() => !deleting && setPendingDeleteId(null)}
        title="Delete Note"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingDeleteId(null)}
              disabled={deleting}
              className="duo-btn-secondary h-10 px-4 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
              className="h-10 px-4 rounded-[14px] text-sm font-bold text-white bg-[#DC2626] border-2 border-[#B91C1C] shadow-[0_3px_0_#991B1B] hover:bg-[#B91C1C] active:translate-y-[2px] active:shadow-[0_1px_0_#991B1B] disabled:opacity-60 transition-all"
            >
              {deleting ? "Deleting..." : "Delete Note"}
            </button>
          </>
        }
      >
        <p className="text-sm font-medium text-[#475569] leading-relaxed">
          Are you sure you want to delete this note? This action cannot be undone.
        </p>
      </Modal>
    </div>
  );
}

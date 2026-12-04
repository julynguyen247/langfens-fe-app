"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getNotes, updateNote, deleteNote } from "@/services/notes";
import { useUserStore } from "@/stores/userStore";
import { EmptyState } from "@/components/ui/EmptyState";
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

function NotesIcon() {
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <line x1="10" y1="9" x2="8" y2="9" />
    </svg>
  );
}

export default function NotesPage() {
  const { user } = useUserStore();
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const pageSize = 10;

  useEffect(() => {
    if (user) {
      fetchNotes();
    }
  }, [user, page]);

  const fetchNotes = async () => {
    try {
      setLoading(true);
      const res = await getNotes({ page, pageSize });
      const data = res.data?.data ?? res.data ?? {};
      setNotes(data.items ?? []);
      setTotal(data.total ?? 0);
    } catch (err) {
      console.error("Failed to fetch notes:", err);
    } finally {
      setLoading(false);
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
      setNotes(
        notes.map((n) =>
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
      setTotal((t) => Math.max(0, t - 1));
      setPendingDeleteId(null);
    } catch (err) {
      console.error("Failed to delete note:", err);
    } finally {
      setDeleting(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const filteredNotes = searchQuery
    ? notes.filter(
        (n) =>
          n.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
          n.selectedText?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : notes;

  const totalPages = Math.ceil(total / pageSize);

  if (!user) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="duo-card max-w-md mx-auto p-6 text-center">
          <p className="text-sm font-bold text-[#334155]">
            Please log in to view your notes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          My Notes
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          <span className="font-bold tabular-nums text-[#2563EB]">{total}</span>{" "}
          {total === 1 ? "note" : "notes"} from reading passages
        </p>
      </div>

      {/* Search */}
      <div className="relative max-w-md mb-6">
        <svg
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search notes..."
          aria-label="Search notes"
          className="duo-input w-full h-11 pl-10 pr-3.5 text-sm font-medium text-[#0F172A] placeholder:font-normal placeholder:text-[#64748B]"
        />
      </div>

      {/* Notes Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner className="mx-auto" />
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="duo-card">
          <EmptyState
            icon={<NotesIcon />}
            title={searchQuery ? "No matching notes" : "No notes yet"}
            subtitle={
              searchQuery
                ? "Try searching with a different keyword"
                : "Notes will appear here when you highlight and save them during Reading practice"
            }
            ctaText={searchQuery ? undefined : "Go to Reading Practice"}
            ctaHref={searchQuery ? undefined : "/practice/reading"}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <AnimatePresence mode="popLayout">
            {filteredNotes.map((note, idx) => (
              <motion.div
                key={note.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ delay: idx * 0.03 }}
                className="duo-card overflow-hidden"
              >
                {/* Selected text preview */}
                {note.selectedText && (
                  <div className="px-5 py-3 bg-[#EFF6FF] border-b-2 border-[#DBEAFE]">
                    <p className="text-sm text-[#1D4ED8] font-semibold italic line-clamp-2">
                      &ldquo;{note.selectedText}&rdquo;
                    </p>
                  </div>
                )}

                {/* Content */}
                <div className="p-5 sm:p-6">
                  {editingId === note.id ? (
                    <div className="space-y-4">
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        className="duo-input w-full h-32 py-3 px-4 text-sm font-medium text-[#0F172A] resize-none"
                        autoFocus
                      />
                      <div className="flex gap-2.5 justify-end">
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="duo-btn-secondary h-9 px-4 text-[13.5px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(note.id)}
                          disabled={saving || !editContent.trim()}
                          className="duo-btn-primary h-9 px-4 text-[13.5px]"
                        >
                          {saving ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm text-[#334155] whitespace-pre-wrap leading-relaxed line-clamp-4">
                        {note.content}
                      </p>

                      {/* Footer */}
                      <div className="flex items-center justify-between mt-4 pt-4 border-t-2 border-[#F1F5F9] gap-3">
                        <span className="text-xs font-semibold tabular-nums text-[#64748B]">
                          {formatDate(note.createdAt)}
                        </span>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleEdit(note)}
                            className="duo-btn-secondary h-8 px-3 text-xs text-[#1D4ED8]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(note.id)}
                            className="h-8 px-3 rounded-[10px] text-xs font-bold text-[#B91C1C] bg-[#FFF1F2] border-2 border-[#FDA4AF] shadow-[0_2px_0_#FECDD3] hover:bg-[#DC2626] hover:text-white hover:border-[#B91C1C] transition-all"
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

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2.5 mt-8">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="duo-btn-secondary h-10 px-4 text-[13.5px]"
          >
            &larr; Previous
          </button>
          <div className="inline-flex items-center h-10 px-4 text-[13.5px] font-extrabold tabular-nums text-[#1D4ED8] bg-[#EFF6FF] rounded-[14px] border-2 border-[#93C5FD] shadow-[0_3px_0_#DBEAFE]">
            {page} / {totalPages}
          </div>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="duo-btn-secondary h-10 px-4 text-[13.5px]"
          >
            Next &rarr;
          </button>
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

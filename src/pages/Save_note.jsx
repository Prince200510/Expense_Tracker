import React, { useState, useEffect, useMemo } from 'react';
import { ref, onValue, push, remove, update } from 'firebase/database';
import { database } from '../services/firebase';
import Swal from 'sweetalert2';
import {
  LuStickyNote,
  LuPlus,
  LuSearch,
  LuTrash2,
  LuX,
  LuCheck,
  LuClock
} from 'react-icons/lu';

const ACCENTS = [
  { id: 'default', label: 'Neutral', dot: 'bg-slate-400', border: 'border-slate-200/80 dark:border-white/[0.08]' },
  { id: 'amber', label: 'Gold', dot: 'bg-amber-400', border: 'border-amber-400/50 dark:border-amber-400/35' },
  { id: 'emerald', label: 'Emerald', dot: 'bg-emerald-400', border: 'border-emerald-400/50 dark:border-emerald-400/35' },
  { id: 'indigo', label: 'Indigo', dot: 'bg-indigo-400', border: 'border-indigo-400/50 dark:border-indigo-400/35' },
  { id: 'rose', label: 'Rose', dot: 'bg-rose-400', border: 'border-rose-400/50 dark:border-rose-400/35' },
  { id: 'sky', label: 'Sky', dot: 'bg-sky-400', border: 'border-sky-400/50 dark:border-sky-400/35' }
];

const getAccentObj = (val) => ACCENTS.find((a) => a.id === val) || ACCENTS[0];

const Save_note = () => {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [accent, setAccent] = useState('default');
  const [searchQuery, setSearchQuery] = useState('');

  const [notes, setNotes] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedNote, setSelectedNote] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editAccent, setEditAccent] = useState('default');

  useEffect(() => {
    const dataRetrieval = ref(database, 'keep_note');
    const unsubscribe = onValue(dataRetrieval, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const notesList = Object.keys(data).map((key) => ({
          id: key,
          ...data[key]
        }));
        setNotes(notesList.reverse());
      } else {
        setNotes([]);
      }
      setIsLoaded(true);
    });

    return () => unsubscribe();
  }, []);

  const handleKeyDown = (e, text, setText) => {
    if (e.key === 'Enter') {
      const cursorPosition = e.target.selectionStart;
      const textBeforeCursor = text.substring(0, cursorPosition);
      const textAfterCursor = text.substring(cursorPosition);
      const lines = textBeforeCursor.split('\n');
      const currentLine = lines[lines.length - 1];

      const bulletMatch = currentLine.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
      const emptyBulletMatch = currentLine.match(/^(\s*)([-*]|\d+\.)\s*$/);

      if (emptyBulletMatch) {
        e.preventDefault();
        const newTextBefore = textBeforeCursor.substring(0, textBeforeCursor.length - currentLine.length);
        setText(newTextBefore + '\n' + textAfterCursor);
        setTimeout(() => {
          e.target.selectionStart = e.target.selectionEnd = newTextBefore.length + 1;
        }, 0);
      } else if (bulletMatch) {
        e.preventDefault();
        const prefix = bulletMatch[1];
        const listMarker = bulletMatch[2];
        let newMarker = listMarker;
        if (/\d+\./.test(listMarker)) {
          newMarker = `${parseInt(listMarker, 10) + 1}.`;
        }
        const insertStr = `\n${prefix}${newMarker} `;
        const newText = textBeforeCursor + insertStr + textAfterCursor;
        setText(newText);
        setTimeout(() => {
          e.target.selectionStart = e.target.selectionEnd = cursorPosition + insertStr.length;
        }, 0);
      }
    }
  };

  const formatDateAndTime = () => {
    const now = new Date();
    return {
      date: now.toLocaleDateString('en-GB'),
      time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!title.trim() && !note.trim()) return;
    const { date, time } = formatDateAndTime();
    await push(ref(database, 'keep_note'), {
      title: title.trim(),
      note: note.trim(),
      color: accent,
      date,
      time
    });
    setTitle('');
    setNote('');
    setAccent('default');
  };

  const deleteNote = async (id, e) => {
    e.stopPropagation();
    const result = await Swal.fire({
      title: 'Delete Note?',
      text: 'This note will be permanently removed.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Delete'
    });

    if (result.isConfirmed) {
      await remove(ref(database, `keep_note/${id}`));
      if (isModalOpen && selectedNote?.id === id) {
        closeModal();
      }
    }
  };

  const openModal = (noteItem) => {
    setSelectedNote(noteItem);
    setEditTitle(noteItem.title || '');
    setEditNote(noteItem.note || '');
    setEditAccent(ACCENTS.some((a) => a.id === noteItem.color) ? noteItem.color : 'default');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedNote(null);
  };

  const updateNote = async () => {
    if (!selectedNote) return;
    const { date, time } = formatDateAndTime();
    await update(ref(database, `keep_note/${selectedNote.id}`), {
      title: editTitle,
      note: editNote,
      color: editAccent,
      updated_date: date,
      updated_time: time
    });
    closeModal();
  };

  const filteredNotes = useMemo(() => {
    if (!searchQuery.trim()) return notes;
    const q = searchQuery.toLowerCase();
    return notes.filter(
      (n) => (n.title && n.title.toLowerCase().includes(q)) || (n.note && n.note.toLowerCase().includes(q))
    );
  }, [notes, searchQuery]);

  if (!isLoaded) {
    return (
      <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-7 w-32 rounded-lg skeleton-shimmer" />
            <div className="h-4 w-56 rounded skeleton-shimmer" />
          </div>
          <div className="h-10 w-60 rounded-xl skeleton-shimmer" />
        </div>
        <div className="max-w-2xl mx-auto h-36 rounded-2xl skeleton-shimmer" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-white dark:bg-[#11151E] border border-slate-200/80 dark:border-white/[0.07] p-5 space-y-3">
              <div className="h-5 w-36 rounded skeleton-shimmer" />
              <div className="h-4 w-full rounded skeleton-shimmer" />
              <div className="h-4 w-3/4 rounded skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight">Notes</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            {notes.length} saved financial {notes.length === 1 ? 'note' : 'notes'} synced with Firebase
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <LuSearch className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes..."
            className="w-full h-10 pl-10 pr-4 bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.08] rounded-xl text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 shadow-sm dark:shadow-none"
          />
        </div>
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSave}
        className={`max-w-2xl mx-auto bg-white dark:bg-[#11151E] rounded-2xl border ${getAccentObj(accent).border} shadow-sm dark:shadow-none overflow-hidden transition-colors`}
      >
        <div className="p-5 space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note title..."
            className="w-full bg-transparent outline-none text-[16px] font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => handleKeyDown(e, note, setNote)}
            placeholder="Write a financial reminder, bill checklist, or savings plan... (use -, *, or 1. for lists)"
            className="w-full bg-transparent outline-none text-[13.5px] text-slate-700 dark:text-slate-300 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none min-h-[84px] leading-relaxed"
          />
        </div>

        <div className="px-5 py-3 bg-slate-50/80 dark:bg-white/[0.02] border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {ACCENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAccent(a.id)}
                title={a.label}
                className={`w-5 h-5 rounded-full ${a.dot} transition-transform cursor-pointer ${
                  accent === a.id ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#11151E] ring-amber-400 scale-110' : 'opacity-65 hover:opacity-100'
                }`}
              />
            ))}
          </div>

          <button
            type="submit"
            disabled={!title.trim() && !note.trim()}
            className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 text-[12.5px] font-bold flex items-center gap-1.5 disabled:opacity-40 transition-all cursor-pointer"
          >
            <LuPlus className="w-4 h-4" />
            <span>Save Note</span>
          </button>
        </div>
      </form>

      {/* Notes Grid */}
      {filteredNotes.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredNotes.map((noteItem) => {
            const acc = getAccentObj(noteItem.color);
            return (
              <div
                key={noteItem.id}
                onClick={() => openModal(noteItem)}
                className={`bg-white dark:bg-[#11151E] rounded-2xl border ${acc.border} p-5 shadow-sm dark:shadow-none hover:border-amber-400/50 transition-all cursor-pointer group flex flex-col justify-between min-h-[168px]`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${acc.dot}`} />
                      <h3 className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
                        {noteItem.title || 'Untitled Note'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => deleteNote(noteItem.id, e)}
                      className="w-7 h-7 rounded-lg opacity-60 group-hover:opacity-100 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center transition-all shrink-0 cursor-pointer"
                      title="Delete Note"
                    >
                      <LuTrash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-[13px] text-slate-600 dark:text-slate-400 whitespace-pre-wrap break-words line-clamp-5 leading-relaxed">
                    {noteItem.note}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.06] text-[11px] text-slate-400 dark:text-slate-500">
                  <LuClock className="w-3 h-3" />
                  <span>{noteItem.updated_date || noteItem.date}</span>
                  {(noteItem.updated_time || noteItem.time) && <span>• {noteItem.updated_time || noteItem.time}</span>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-16 text-center bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07]">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.07] text-amber-500 dark:text-amber-400 flex items-center justify-center mx-auto mb-3">
            <LuStickyNote className="w-5 h-5" />
          </div>
          <p className="text-[14.5px] font-semibold text-slate-800 dark:text-slate-200">No notes yet</p>
          <p className="text-[12.5px] text-slate-500 mt-1">Create a quick note above to track reminders or financial goals.</p>
        </div>
      )}

      {/* Edit Modal */}
      {isModalOpen && selectedNote && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 dark:bg-black/75 backdrop-blur-sm" onClick={closeModal}>
          <div
            className={`w-full max-w-xl bg-white dark:bg-[#11151E] rounded-3xl shadow-2xl border ${getAccentObj(editAccent).border} overflow-hidden flex flex-col max-h-[85vh]`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <span className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">Edit Note</span>
              <button
                type="button"
                onClick={closeModal}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto space-y-3">
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Note title..."
                className="w-full bg-transparent outline-none text-[20px] font-bold text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <textarea
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, editNote, setEditNote)}
                placeholder="Take a note..."
                className="w-full bg-transparent outline-none text-[14px] text-slate-700 dark:text-slate-300 min-h-[200px] resize-none leading-relaxed"
              />
            </div>

            <div className="px-6 py-4 bg-slate-50/80 dark:bg-white/[0.02] border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {ACCENTS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setEditAccent(a.id)}
                    className={`w-5 h-5 rounded-full ${a.dot} cursor-pointer ${
                      editAccent === a.id ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#11151E] ring-amber-400 scale-110' : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 h-9 rounded-xl text-[13px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={updateNote}
                  className="px-5 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[13px] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <LuCheck className="w-4 h-4" />
                  <span>Save</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Save_note;

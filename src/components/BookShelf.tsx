"use client";
import { useEffect, useMemo, useState } from "react";
import { api, type BookSummary, type ClassLite, type User } from "@/lib/client";
import BookReader from "./BookReader";
import { Btn, Busy, Card, Empty, ErrorNote, Pill } from "./ui";

type Data = { role: User["role"]; books: BookSummary[]; classes: ClassLite[] };

const bySubject = (books: BookSummary[]) => {
  const m = new Map<string, BookSummary[]>();
  for (const b of books) m.set(b.subject, [...(m.get(b.subject) ?? []), b]);
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
};

export default function BookShelf({ user }: { user: User }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    api<Data>("/api/books").then(setData).catch((e) => setError((e as Error).message));
  }, []);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Busy label="Loading your books…" />;
  if (openId) return <BookReader bookId={openId} onClose={() => setOpenId(null)} />;

  if (user.role === "student") return <StudentShelf books={data.books} onOpen={setOpenId} />;
  return <ClassShelf data={data} onOpen={setOpenId} />;
}

function BookItem({ book, onOpen }: { book: BookSummary; onOpen: (id: string) => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium">{book.title} {book.status === "draft" && <Pill tone="warn">Draft</Pill>}</p>
        <p className="text-sm text-slate-500">
          {book.author ? `${book.author} · ` : ""}{book.chapters} chapter{book.chapters === 1 ? "" : "s"} · {book.pages} page{book.pages === 1 ? "" : "s"}
        </p>
      </div>
      <Btn onClick={() => onOpen(book.id)} disabled={book.pages === 0}>Read</Btn>
    </li>
  );
}

function StudentShelf({ books, onOpen }: { books: BookSummary[]; onOpen: (id: string) => void }) {
  const groups = useMemo(() => bySubject(books), [books]);
  if (books.length === 0) return <Empty>No books yet. Books your teacher assigns to your class will appear here.</Empty>;
  return (
    <>
      {groups.map(([subject, items]) => (
        <Card key={subject} title={subject}>
          <ul className="divide-y divide-line">
            {items.map((b) => <BookItem key={b.id} book={b} onOpen={onOpen} />)}
          </ul>
        </Card>
      ))}
    </>
  );
}

function ClassShelf({ data, onOpen }: { data: Data; onOpen: (id: string) => void }) {
  const relevant = data.classes.filter((c) => data.books.some((b) => b.classes.some((bc) => bc.id === c.id)));
  const unassigned = data.books.filter((b) => b.classes.length === 0);

  if (data.books.length === 0) {
    return <Empty>No books yet. An administrator uploads books and assigns them to classes.</Empty>;
  }

  return (
    <>
      {relevant.length === 0 && unassigned.length === 0 && <Empty>No books are assigned to your classes yet.</Empty>}
      {relevant.map((cls) => {
        const forClass = data.books.filter((b) => b.classes.some((bc) => bc.id === cls.id));
        return (
          <Card key={cls.id} title={cls.name}>
            {cls.teacher && <p className="mb-2 text-sm text-slate-500">Teacher: {cls.teacher}</p>}
            {forClass.length === 0 ? (
              <Empty>No books assigned.</Empty>
            ) : (
              bySubject(forClass).map(([subject, items]) => (
                <div key={subject} className="mb-3 last:mb-0">
                  <p className="mb-1 text-sm font-semibold text-slate-700">{subject}</p>
                  <ul className="divide-y divide-line">
                    {items.map((b) => <BookItem key={b.id} book={b} onOpen={onOpen} />)}
                  </ul>
                </div>
              ))
            )}
          </Card>
        );
      })}
      {data.role === "admin" && unassigned.length > 0 && (
        <Card title="Not assigned to any class">
          <ul className="divide-y divide-line">
            {unassigned.map((b) => <BookItem key={b.id} book={b} onOpen={onOpen} />)}
          </ul>
        </Card>
      )}
    </>
  );
}

"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { Busy, Card, Empty, ErrorNote, Pill } from "./ui";

type Quiz = { id: string; passageId: string; title: string; kind: string; status: string; dueAt: string; isDue: boolean };
type Practice = { passageId: string; title: string; dueCount: number };
type Schedule = { quizzes: Quiz[]; practice: Practice[] };

function when(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function StudyPlan() {
  const [data, setData] = useState<Schedule | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Schedule>("/api/schedule").then(setData).catch((e) => setError((e as Error).message));
  }, []);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Busy label="Loading your study plan…" />;

  const upcoming = data.quizzes.filter((q) => !q.isDue);
  const due = data.quizzes.filter((q) => q.isDue);

  return (
    <>
      <Card title="Practice due now">
        {data.practice.length === 0 ? (
          <Empty>No practice questions are due right now.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {data.practice.map((p) => (
              <li key={p.passageId} className="flex items-center justify-between gap-3 py-2 text-sm">
                <p className="font-medium">{p.title}</p>
                <Pill tone="warn">{p.dueCount} due</Pill>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Quizzes and reminders">
        {data.quizzes.length === 0 ? (
          <Empty>No quizzes scheduled yet. Quizzes appear after you submit your questions for a passage.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {data.quizzes.map((q) => (
              <li key={q.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium">{q.title}</p>
                  <p className="text-slate-600">{when(q.dueAt)} · {q.kind === "day4" ? "Scheduled quiz" : "Practice quiz"}</p>
                </div>
                <Pill tone={q.isDue ? "warn" : "good"}>{q.isDue ? "Due now" : "Scheduled"}</Pill>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Coming up">
        {upcoming.length === 0 ? (
          <Empty>Nothing scheduled ahead.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {upcoming.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{q.title}</span>
                <span className="text-slate-600">{when(q.dueAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

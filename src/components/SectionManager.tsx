"use client";
import { useCallback, useEffect, useState } from "react";
import { api, post } from "@/lib/client";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls } from "./ui";

type Section = { id: string; name: string; joinCode: string; students: number };

export default function SectionManager({ classId, onChanged }: { classId: string; onChanged?: () => void }) {
  const [sections, setSections] = useState<Section[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ sections: Section[] }>(`/api/classes/${classId}/sections`);
      setSections(r.sections);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [classId]);
  useEffect(() => {
    void load();
  }, [load]);

  async function add() {
    setError(null);
    setNotice(null);
    try {
      await post(`/api/classes/${classId}/sections`, { name });
      setName("");
      setNotice("Section added.");
      await load();
      onChanged?.();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(section: Section) {
    if (!confirm(`Delete section ${section.name}? This cannot be undone.`)) return;
    setError(null);
    setNotice(null);
    try {
      await api(`/api/classes/${classId}/sections/${section.id}`, { method: "DELETE" });
      setNotice("Section deleted.");
      await load();
      onChanged?.();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Card title="Sections">
      <p className="mb-3 text-sm text-slate-600">Each section has its own join code. Students in any section get this class&apos;s books and passages.</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">New section</span>
          <input className={`${inputCls} min-w-[12rem]`} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Section B" aria-label="New section name" />
        </label>
        <Btn onClick={add} disabled={!name.trim()}>Add section</Btn>
      </div>
      <ErrorNote message={error} />
      {notice && <p className="mt-2 text-sm text-accent-deep">{notice}</p>}
      {!sections ? <div className="mt-3"><Busy label="Loading sections…" /></div> : sections.length === 0 ? <div className="mt-3"><Empty>No sections yet.</Empty></div> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-slate-600"><tr><th className="py-2 pr-3 font-medium">Section</th><th className="py-2 pr-3 font-medium">Join code</th><th className="py-2 pr-3 font-medium">Students</th><th className="py-2 font-medium" /></tr></thead>
            <tbody className="divide-y divide-line">
              {sections.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 pr-3 font-medium">{s.name}</td>
                  <td className="py-2 pr-3 font-mono">{s.joinCode}</td>
                  <td className="py-2 pr-3">{s.students}</td>
                  <td className="py-2 text-right">
                    <button className="text-xs text-red-700 underline disabled:text-slate-400" onClick={() => remove(s)} disabled={s.students > 0 || sections.length <= 1}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

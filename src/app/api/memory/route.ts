import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { handle, notFound, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { ensureNodes } from "@/lib/nodes";
import { getPassage } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type TreeNode = { id: string; label: string; parent: string | null; blank?: boolean };

const firstSentence = (s: string) => {
  const t = s.trim();
  const m = t.match(/^[^.!?]*[.!?]/);
  return (m ? m[0] : t).slice(0, 160).trim();
};

/** Builds "Remember it" memory aids from the ideas (nodes) of the working passage. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid() }));
    if (!q.ok) return q.res;
    await assertPassageAccess(user.id, q.data.passageId);
    const passage = await getPassage(q.data.passageId);
    if (!passage) return notFound("Passage");

    const nodes = (await ensureNodes(passage)).sort((a, b) => a.orderIndex - b.orderIndex);
    const topic = passage.title || passage.chapterTitle;
    const titles = nodes.map((n) => n.title);

    // Root → one child per idea, with the idea's summary as a detail leaf below it.
    const hierarchy: TreeNode[] = [{ id: "root", label: topic, parent: null }];
    nodes.forEach((n, i) => {
      const id = `n${i}`;
      hierarchy.push({ id, label: n.title, parent: "root", blank: i % 2 === 0 });
      const detail = firstSentence(n.summary ?? "");
      if (detail) hierarchy.push({ id: `${id}-d`, label: detail, parent: id });
    });

    const blankOptions = titles.length > 0 ? titles : [];

    const acronym = nodes
      .map((n) => n.title.replace(/[^A-Za-z]/g, "").charAt(0).toUpperCase())
      .filter(Boolean)
      .slice(0, 8)
      .join("");

    const causeRows = nodes
      .map((n) => ({ cause: n.title, effect: firstSentence(n.summary ?? "") }))
      .filter((r) => r.effect)
      .slice(0, 8);

    const middle = titles.slice(1, -1);

    return NextResponse.json({
      id: passage.id,
      subject: passage.syllabusScope,
      topic,
      paragraph: (passage.rawText ?? "").slice(0, 500),
      hierarchy,
      blankOptions,
      mnemonic: {
        title: "Mnemonic",
        text: acronym ? `“${acronym}”` : "“Follow the ideas in order.”",
        how: acronym ? "The first letter of each idea, in the order the passage builds them." : "Read the ideas top to bottom.",
      },
      slogan: {
        title: "Slogan",
        text: titles.length >= 2 ? `“${topic}: ${titles[0]} → ${titles[titles.length - 1]}.”` : `“${topic}.”`,
      },
      ultraMini: {
        title: "Ultra-mini notes",
        items: titles.length ? titles.slice(0, 8) : ["Add a longer passage to see the ideas broken out here."],
      },
      flow: {
        title: "Flowchart (process)",
        steps: titles.length ? titles : [topic],
      },
      cause: {
        title: "Idea → what it means",
        rows: causeRows,
      },
      io: {
        title: "Start → process → end",
        input: titles.length ? [titles[0]] : [topic],
        process: middle,
        output: titles.length >= 2 ? [titles[titles.length - 1]] : [],
      },
    });
  });
}

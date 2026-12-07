import { chatJson, embedTexts } from "./ollama";
import { ExtractionSchema, FlowSchema, type Flow } from "./schemas";
import { json, sql, textArray, toVector } from "./db";
import { getNodes, type NodeRow, type PassageRow } from "./repo";
import { studentSafe } from "./language";
import { pickHidden, renderConceptMapSvg, renderFlowSvg } from "./svg";

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "node";

/** Models often return dangling edges or duplicate ids. Repair instead of failing the whole upload. */
function cleanFlow(f: Flow): Flow {
  const seen = new Set<string>();
  const nodes = f.nodes
    .filter((n) => n.id.trim() && !seen.has(n.id) && (seen.add(n.id), true))
    .slice(0, 10)
    .map((n) => ({ id: n.id, label: n.label.trim().slice(0, 60) || n.id }));
  if (nodes.length < 2) throw new Error("The model did not return a usable flowchart.");
  const ids = new Set(nodes.map((n) => n.id));
  let edges = f.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to).slice(0, 20);
  if (edges.length === 0) edges = nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id }));
  return { title: f.title.trim().slice(0, 80) || "Flow", nodes, edges, explanation: f.explanation };
}

/** Loads the passage's knowledge nodes, extracting and embedding them on first use. */
export async function ensureNodes(passage: PassageRow): Promise<NodeRow[]> {
  const existing = await getNodes(passage.id);
  if (existing.length) return existing;

  const out = await chatJson({
    system:
      "You split study passages into atomic knowledge nodes. Each node is one self-contained idea that can be tested on its own. " +
      "Use only information present in the passage. List nodes in the order a learner should meet them. Mark a node critical only if the passage cannot be understood without it.",
    user: `PASSAGE (${passage.chapterTitle}${passage.title ? " / " + passage.title : ""}):\n"""\n${passage.rawText}\n"""\nExtract 4 to 10 nodes.`,
    schema: ExtractionSchema,
    temperature: 0,
  });

  const seen = new Set<string>();
  const nodes = out.nodes.slice(0, 12).map((n, i) => {
    let key = slug(n.nodeKey || n.title);
    while (seen.has(key)) key = `${key}-${i}`;
    seen.add(key);
    return {
      ...n,
      nodeKey: key,
      title: n.title.trim().slice(0, 80),
      summary: n.summary.trim().slice(0, 400),
      keywords: n.keywords.map((k) => k.trim()).filter(Boolean).slice(0, 6),
    };
  });
  const keys = new Set(nodes.map((n) => n.nodeKey));
  const embeddings = await embedTexts(nodes.map((n) => `${n.title}: ${n.summary}`), "document");

  await sql.begin(async (tx) => {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const prereqs = n.prerequisiteKeys.map(slug).filter((k) => keys.has(k) && k !== n.nodeKey);
      await tx`
        INSERT INTO knowledge_nodes
          (passage_id, chapter_id, syllabus_scope, node_key, title, summary, keywords, prerequisites, is_critical, order_index, embedding)
        VALUES
          (${passage.id}, ${passage.chapterId}, ${passage.syllabusScope}, ${n.nodeKey}, ${n.title}, ${n.summary},
           ${textArray(n.keywords)}, ${json(prereqs)}, ${n.isCritical}, ${i}, ${toVector(embeddings[i])}::vector)
        ON CONFLICT (passage_id, node_key) DO NOTHING`;
    }
  });
  return getNodes(passage.id);
}

/**
 * Builds the four hint-ladder assets once, at ingestion, so the panic screen can serve them instantly.
 * 1 keyword cues, 2 flowchart skeleton, 3 concept map / image with hidden parts, 4 worked flowchart.
 */
export async function ensureHintAssets(passage: PassageRow, nodes: NodeRow[], imageDataUrl?: string) {
  const have = await sql<{ level: number }[]>`SELECT level FROM hint_assets WHERE passage_id = ${passage.id}`;
  if (have.length >= 4) return;

  const flow = cleanFlow(
    await chatJson({
      system:
        "You turn a study passage into a flowchart that shows how the ideas connect or the order in which things happen. " +
        "Use short labels (a few words each). Node ids are short strings like n1, n2. Every edge must use ids that exist in nodes. Use only facts from the passage. " +
        "The explanation is for a student: plain words, no mention of nodes or ids.",
      user: `PASSAGE:\n"""\n${passage.rawText}\n"""\nReturn the flowchart (4 to 10 boxes) and a short explanation of the whole flow (at most 6 sentences).`,
      schema: FlowSchema,
      temperature: 0,
    }),
  );

  const hiddenFlow = pickHidden(flow.nodes, (n) => n.id);
  const mapNodes = nodes.map((n) => ({ nodeKey: n.nodeKey, title: n.title, prerequisiteKeys: n.prerequisiteKeys }));
  const hiddenMap = pickHidden(mapNodes, (n) => n.nodeKey);
  const title = passage.title || passage.chapterTitle;

  const assets: Array<{ level: number; kind: string; payload: unknown; blanked: unknown }> = [
    {
      level: 1,
      kind: "keyword",
      payload: { cues: nodes.map((n) => ({ nodeKey: n.nodeKey, title: n.title, keywords: n.keywords })) },
      blanked: null,
    },
    { level: 2, kind: "flowchart", payload: { svg: renderFlowSvg(flow, new Set()) }, blanked: { svg: renderFlowSvg(flow, hiddenFlow) } },
    {
      level: 3,
      kind: "image",
      payload: { svg: renderConceptMapSvg(title, mapNodes, new Set()), imageDataUrl: imageDataUrl ?? null },
      blanked: { svg: renderConceptMapSvg(title, mapNodes, hiddenMap), imageDataUrl: imageDataUrl ?? null },
    },
    { level: 4, kind: "worked", payload: { svg: renderFlowSvg(flow, new Set()), explanation: studentSafe(flow.explanation).slice(0, 900) }, blanked: null },
  ];

  await sql.begin(async (tx) => {
    for (const a of assets) {
      await tx`
        INSERT INTO hint_assets (passage_id, level, kind, payload, blanked_payload)
        VALUES (${passage.id}, ${a.level}, ${a.kind}, ${json(a.payload)}, ${a.blanked === null ? null : json(a.blanked)})
        ON CONFLICT (passage_id, level) DO NOTHING`;
    }
  });
}

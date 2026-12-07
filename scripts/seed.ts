import "dotenv/config";
import { sql } from "../src/lib/db";
import { ensureHintAssets, ensureNodes } from "../src/lib/nodes";
import { getPassage } from "../src/lib/repo";

const SAMPLES = [
  {
    chapterTitle: "Cells and energy",
    chapterOrder: 1,
    sectionOrder: 1,
    title: "Mitochondria and ATP",
    rawText:
      "Cells need a steady supply of usable energy. That energy is carried by a small molecule called ATP. When a cell needs to do work, such as moving a molecule across a membrane, " +
      "ATP loses one phosphate group and becomes ADP, releasing energy. Mitochondria rebuild ATP from ADP using energy stored in food molecules like glucose. " +
      "This process, called cellular respiration, uses oxygen and releases carbon dioxide and water. Because the inner membrane of a mitochondrion is folded into cristae, " +
      "it has a large surface area where many ATP-making enzymes can sit. Cells that need more energy, such as muscle cells, contain more mitochondria.",
  },
  {
    chapterTitle: "Photosynthesis",
    chapterOrder: 2,
    sectionOrder: 1,
    title: "Light reactions and the Calvin cycle",
    rawText:
      "Photosynthesis stores light energy as chemical energy in sugar. It happens in two linked stages inside the chloroplast. In the light reactions, chlorophyll in the thylakoid membranes " +
      "absorbs light, splits water, releases oxygen, and produces ATP and NADPH. In the Calvin cycle, which takes place in the stroma, the cell uses that ATP and NADPH to turn carbon dioxide " +
      "into glucose. The Calvin cycle does not use light directly, but it depends on the products of the light reactions, so it stops soon after the light is switched off. " +
      "Like respiration, photosynthesis makes and uses ATP, but the two processes run in opposite directions for carbon and oxygen.",
  },
];

async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email) throw new Error("Usage: npm run db:seed -- you@example.com  (the account that will own the sample chapters)");
  const owner = await sql<{ id: string }[]>`SELECT id FROM users WHERE lower(email) = ${email}`;
  if (!owner[0]) throw new Error(`No account with email ${email}. Register first.`);
  const ownerId = owner[0].id;
  for (const s of SAMPLES) {
    const ch = await sql<{ id: string }[]>`
      INSERT INTO chapters (owner_id, title, syllabus_scope, chapter_order) VALUES (${ownerId}, ${s.chapterTitle}, 'Biology 11', ${s.chapterOrder})
      ON CONFLICT (owner_id, title, syllabus_scope) DO UPDATE SET chapter_order = EXCLUDED.chapter_order RETURNING id`;
    const existing = await sql<{ id: string }[]>`SELECT id FROM passages WHERE chapter_id = ${ch[0].id} AND section_order = ${s.sectionOrder}`;
    const id =
      existing[0]?.id ??
      (
        await sql<{ id: string }[]>`
          INSERT INTO passages (owner_id, chapter_id, title, section_order, syllabus_scope, raw_text)
          VALUES (${ownerId}, ${ch[0].id}, ${s.title}, ${s.sectionOrder}, 'Biology 11', ${s.rawText}) RETURNING id`
      )[0].id;
    const passage = await getPassage(id);
    if (!passage) continue;
    console.log(`Preparing "${s.title}" (this calls Ollama)…`);
    const nodes = await ensureNodes(passage);
    await ensureHintAssets(passage, nodes);
    console.log(`  ${nodes.length} ideas, hints ready.`);
  }
  await sql.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

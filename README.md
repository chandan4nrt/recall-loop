# Recall Loop — generative learning app

Students learn a chapter by **writing their own questions**, get diagnostic nudges (never answers), practise LLM-mutated versions of those questions on a spaced schedule, **rebuild the chapter from memory**, and have a **blank-out recovery screen** with a paid hint ladder for exam panic.

Stack: Next.js 15 (App Router, TypeScript, Tailwind 3, Zod) · LangGraph.js · Ollama (`/api/chat` structured JSON + `/api/embed`) · PostgreSQL + pgvector (HNSW, cosine).

## Quick start

```bash
cp .env.example .env
docker compose up -d                  # Postgres+pgvector (pg17 image, pgvector 0.8) and Ollama
docker compose exec ollama ollama pull qwen2.5:7b-instruct
docker compose exec ollama ollama pull nomic-embed-text
npm install
npm run db:migrate                    # safe to re-run; also upgrades databases from earlier versions
npm run dev                           # http://localhost:3000
```

Optional model for reading handwritten answers from photos: `ollama pull qwen2.5vl:7b` (set `OLLAMA_VISION_MODEL` to change it). Everything else works without it.

Make an administrator: pick **Admin** on the sign-up screen (the first admin needs no code), or register normally and run `npm run admin:create -- you@example.com`.

Open the app and create an account. The first **teacher** account can be created without a code; after that, teacher sign-up needs the `TEACHER_SIGNUP_CODE` you set in `.env`. The same applies to admins via `ADMIN_SIGNUP_CODE` — the first admin can sign up without it, and once an admin exists, admin sign-up needs the code (or is closed if none is set). Students sign up normally and can enter a class code (given by their teacher) at sign-up or later in the Library.

Uploaded book and chapter files are kept byte-for-byte under `uploads/` (override with `UPLOADS_DIR`) and can be opened from the reader; extracted text is what powers study.

Optional: `npm run db:seed -- you@example.com` adds two sample chapters owned by that account (calls Ollama).
Coming from the earlier single-user version? `npm run db:claim -- you@example.com` moves the old data to your new account.

Already running Ollama on the host? Skip the `ollama` service and keep `OLLAMA_BASE_URL=http://localhost:11434`.
The schema is `vector(768)`, so use a 768-dim embedding model (`nomic-embed-text`, `embeddinggemma`).

Checks: `npm run typecheck`, `npm test`, `npm run build`.

## Accounts, teachers and students

- **Sign-in:** email and password (scrypt-hashed), sessions stored in Postgres, httpOnly same-site cookie, login and sign-up rate limits, and a same-origin check on every write. Set `COOKIE_SECURE=true` when serving over HTTPS.
- **Students** add their own passages (private to them) and study passages their teacher assigned. Nobody can see another student's passages, questions or answers; retrieval across chapters only searches passages the student can see.
- **Teachers** add passages, create classes (each has a join code), assign passages to classes and see progress per student and per passage: mastery, answers given, questions due, blind spots, hint use. Teachers never see a student's questions or answers.
- **Adjustable hint penalties** are set per class: the total % of marks lost once each of the four hints is opened, plus a marks floor. Students see the exact cost before they open a hint. Passages students add themselves use the defaults (5 / 15 / 25 / 40, floor 20).
- **Setup check:** a banner explains in plain words if the database is down, Ollama is not running, or a model has not been downloaded.

## Study features

**Learn**
- **Today:** streak, XP and level, a daily goal, badges, what is coming up (quizzes, due practice) and chapters that need revision.
- **Read:** paragraph cards. Tap any word for its meaning (the chapter glossary, then your own dictionary entries, topic before chapter before subject) and save your own meaning. *Listen* and *Slow* read a paragraph aloud with each word highlighted; pick a voice. Each card has Add to confusion, Share with teacher, See doubts (own thread, teacher answers shared with the class, curated videos with text solutions), Critique (say it in your own words; 60% or better clears the doubt), Comments (teachers can pin or hide), topic tags, and "also appears in" links to other chapters with the same tags. It also shows which points your questions have not covered.
- **My dictionary:** filter by subject, chapter or topic, search, edit, with a field for the meaning in your own language.

**Practise**
- **Answer three ways** (Practice and quizzes): type, speak (browser dictation) or write on paper and photograph it (read by a vision model, shown for you to correct before it is marked).
- **Question bank:** create by hand in ten formats (multiple choice, true/false, fill in the blank, match, put in order, chapter or section title, short, long, spot the error, scenario), or write a batch. Objective, ordering and title questions are marked by code; written ones by the model against a rubric. Multiple-choice answers are double-checked blind, near-duplicates are blocked, and "Spice it up" makes a harder twist one level deeper (levels unlock as your question depth grows).
- **Quizzes:** a first quiz is scheduled a set number of days after your questions are accepted (day 4 by default, set per class). It follows a recipe (default 1 title, 1 ordering, 4 objective, 2 written), covers every critical idea, favours your weak ones and writes any missing questions.
- **Word games:** spell bee (hear a word at normal or slow speed, spell it; hard words return first), flashcards (Leitner boxes) from your dictionary and the key ideas, and fill in the blanks built from a paragraph.
- **Connect the dots:** link ideas across chapters; links are graded and drawn as a growing map.

**Review**
- **Last-minute doubts:** the top 10, 20 or 50 paragraphs for a subject or chapter, ranked by your open doubts, classmates' flags, teacher "important" marks and weak mastery, with answers, videos and your words. Download or print.
- **Streaks:** reach the daily goal to extend the streak. One missed day is covered by a freeze; a longer break lowers confidence on your last finished chapter (10 points per missed day, up to 30) and puts its questions back in the queue until you revise (3 answers at 60% or better). Doubling the goal right after a short break repairs the streak. Stored scores are never changed; only the displayed confidence drops. Teachers can turn the confidence drop off per class.

**Answer weighting:** a question that covers every point of a paragraph (a paragraph with at least two points) counts three times in mastery and quiz scores; others count 1 to 2 by share covered. Answers and quizzes name the points you missed.

**Teachers:** a doubts inbox (only what students chose to share; replies can be shared with the class without names), Read and moderate, a question bank with drafts to review, curated videos (students' suggestions wait for approval), per-class quiz schedule, recipe, hint penalties, streak rule and optional camera check.

**Admin:** a role with dropdown filters (teacher, class, subject, chapter) over students and passages, user roles and on/off, school-wide settings and an activity log.

### Camera checks (optional, read before turning on)
Off by default. An admin must allow it, then a teacher enables it per class. Students see what is checked and can decline. Checks run in the browser: tab changes always, plus camera-covered and, where the browser has a face detector, face-missing and more-than-one-face. **No video or image is recorded or sent; only the kind and time of an event is stored**, shown to the teacher as counts, with nothing penalised automatically. Browser face detection is not available everywhere, so treat it as a prompt for a conversation, not proof. If students are minors, check your school's policy and local children's-data rules and inform guardians first.

## How it works

```
Next.js UI ──► /api/evaluate  /api/cycle  /api/answer  /api/reconstruct  /api/challenge  /api/hint ...
                    │
                    ▼
        LangGraph.js  (src/lib/graph/learningGraph.ts)
 extractOrLoadNodes → retrieveSyllabusContext ─┬─ (author)  evaluateQuestionsAndDiagnose ─ routeByQuality ─┬─ emitScaffoldingOnly → END
                                               └─ (advance) ───────────────────────────────────────────┐ └─ generateCycleMutations
                                                                                                         ▼              │
                                                                          generateCycleMutations → computeMasteryTelemetry → END
                    │
        Ollama (structured output)   Postgres + pgvector   Scoring code (deterministic TypeScript)
```

- **Authoring** (`/api/evaluate`): runs the graph in `author` mode. Questions are scored on Bloom's taxonomy, mapped to knowledge nodes, diagnosed (`missing_prerequisite | surface_recall | ambiguous_wording | misconception`) and given a nudge. A question is a **high-confidence blind spot** when the student said "very sure" but it is shallow, flawed, stuck or covers no node. Work is routed to scaffolding when critical-node coverage is below `MIN_CRITICAL_COVERAGE` (0.6) or at least `MAX_STUCK_RATIO` (0.5) of questions are stuck; otherwise Cycle 1 questions are generated.
- **Cycles** (`/api/cycle`): `advance` mode skips evaluation and generates the next cycle from the student's validated questions. 1 seed validation · 2 scenario inversion · 3 cross-concept synthesis / confusion pairs using cross-chapter pgvector neighbours · 4 peer-error critique (a second pass verifies the planted error is real). Every question carries node refs, validated against the allowed set; invalid output is retried.
- **Practice** (`/api/answer`): answers are graded against checkpoints and the passage. A cycle completes when every question's latest score is ≥ 60%.
- **Reconstruction** (`/api/reconstruct`): shuffled prompts from the student's bank plus a shuffled skeleton to order; the passage is never sent to the browser. Semantic diff returns `retainedCoreTruths`, `misconceptions`, `omittedTerms`, `fidelityScore` (blended 85/15 with order accuracy).
- **Challenge** (`/api/challenge`): re-evaluates an evaluation, answer or reconstruction against the passage and prerequisite context. The defense is treated as untrusted text, a non-"upheld" verdict needs a quote that actually appears in the passage, and requests are rate-limited (5/min).
- **Blank-out screen**: 15-second two-sigh timer, the student's own breadcrumbs / 3-box flows, an easy anchor prompt, a local scratchpad, and the **hint ladder**.

### Hint ladder (marks reduce with each hint)

Default penalties shown below. Teachers can change them per class.

| Level | Content | Cumulative penalty |
|---|---|---|
| 1 | Keyword cues | 5% |
| 2 | Flowchart skeleton, some boxes hidden | 15% |
| 3 | Concept map with hidden parts (+ your uploaded figure) | 25% |
| 4 | Worked flowchart + explanation | 40% |

Marks floor at 20%. Levels open in order, the cost is shown before the student confirms, reopening an unlocked level is free, and the **server** owns the penalty (`hint_events`). Hint assets are generated once at ingestion, as SVG drawn by code from LLM-extracted structure, so diagrams are reliable.

### Scores (all computed in `src/lib/scoring.ts`, never by the LLM)

- **GLI** = 35% Bloom depth + 30% node coverage + 20% reconstruction fidelity + 15% hint-free recall (missing parts are re-weighted).
- **CLBS** = load from latency ratio (40%), revision churn (30%), scaffold dependency (30%): `> 0.66 overloaded`, `< 0.25 underloaded`, else `optimal`.
- **DDTS** = 50% cycle-weighted accuracy (after hint penalty) + 30% transfer delta + 20% spacing stability.
- **Composite** = 0.45·GLI + 0.35·DDTS + 0.20·load balance → next interval = base days (1, 3, 7, 16 by cycle) × clamp(composite/60, 0.4, 1.8); a score under 50% returns in 1 day.

## Layout

```
db/schema.sql                  tables, HNSW index, constraints (idempotent)
scripts/migrate.ts, seed.ts
src/lib/ollama.ts              structured-output chat + embeddings
src/lib/rag/retriever.ts       filtered pgvector queries (<=>)
src/lib/graph/learningGraph.ts the StateGraph
src/lib/{scoring,hints,stems,svg,nodes,telemetry,repo}.ts
src/app/api/*                  route handlers
src/components/*               Authoring, Practice, ReverseBuilder, MasteryDashboard, ExamPanicReset, HintLadder ...
```

## Working with real (imperfect) models

Small local models break strict formats, so the app is built to cope instead of failing:

- Schemas have no length limits; text is trimmed in code afterwards. Scores given as `85` or `85%` are accepted. Idea references given as titles or in the wrong case are matched back to real ids and unknown ones are dropped. A missing evaluation is filled in safely instead of failing the request.
- If a hint flowchart cannot be built when a passage is added, the passage is still saved and a **Build hints** button appears in the Library.
- Student-facing text is cleaned of internal wording ("source nodes", ids like L1/X2, "checkpoints"). Prompts also tell the model the student has only read the passage, so questions must stand on their own and refer to "the passage" or name the chapter.
- Ollama calls have no 5-minute header timeout (slow CPU inference is fine) and give a clear error if a model is missing. Set `LLM_DEBUG=1` to print raw model output while tuning prompts. Prompts live in `src/lib/graph/learningGraph.ts` and `src/lib/nodes.ts`; shared wording rules are in `src/lib/language.ts`.

## Notes and limits

- **Tested** with 48 unit tests, a production build, and two end-to-end suites (about 75 and 149 checks) that call every API route against real Postgres + pgvector with a deliberately sloppy *mock* model. It has **not** been run against a real model here, so expect to tune prompts after you see real output. **The screens compile but have not been clicked through in a browser**, and speech, camera and handwriting features depend on browser support and a vision model, so try those first on your own machine.
- Iterative filtered HNSW scans need pgvector ≥ 0.8; older versions work but may return fewer than 5 neighbours under heavy filtering.
- The blank-out timer, hooks and scratchpad work offline (kit cached in `localStorage`); hints need a connection.
- Speech input, read-aloud voices and the camera face detector vary by browser (Chrome and Edge are the best bets). Handwriting reading needs a vision model and is imperfect, which is why the text is always shown for correction.
- Rate limits are in-memory (per server process). Use a shared store if you run several instances. There is no email verification or password reset yet.
- `@langchain/ollama` is not used: structured output goes straight to Ollama's `format` parameter.
- Hints and penalties are for practice and mock tests, not a record of real exam marks.

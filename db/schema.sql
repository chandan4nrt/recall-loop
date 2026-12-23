-- Generative learning app — PostgreSQL + pgvector schema (idempotent)
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'student';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check') THEN
    ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('student','teacher'));
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY, -- sha256 of the cookie token
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  syllabus_scope text NOT NULL,
  chapter_number int NOT NULL DEFAULT 0,
  chapter_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE chapters ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES users(id) ON DELETE CASCADE;
UPDATE chapters SET owner_id = '00000000-0000-0000-0000-000000000001' WHERE owner_id IS NULL;
ALTER TABLE chapters ALTER COLUMN owner_id SET NOT NULL;
ALTER TABLE chapters ADD COLUMN IF NOT EXISTS chapter_number int NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS chapters_owner_title_scope_key ON chapters (owner_id, title, syllabus_scope);

CREATE TABLE IF NOT EXISTS passages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '',
  section_order int NOT NULL DEFAULT 0,
  syllabus_scope text NOT NULL,
  raw_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE passages ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES users(id) ON DELETE CASCADE;
UPDATE passages p SET owner_id = c.owner_id FROM chapters c WHERE p.chapter_id = c.id AND p.owner_id IS NULL;
ALTER TABLE passages ALTER COLUMN owner_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS passages_chapter_idx ON passages (chapter_id, section_order);
CREATE INDEX IF NOT EXISTS passages_owner_idx ON passages (owner_id);

-- Classes group students, passages and settings; a teacher and sections can be added later.
CREATE TABLE IF NOT EXISTS classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  join_code text NOT NULL UNIQUE,
  hint_penalties jsonb NOT NULL DEFAULT '{"cumulativePct":[5,15,25,40],"floorPct":20}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- A class can be created without a teacher and have one assigned later.
ALTER TABLE classes ALTER COLUMN teacher_id DROP NOT NULL;
CREATE INDEX IF NOT EXISTS classes_teacher_idx ON classes (teacher_id);

CREATE TABLE IF NOT EXISTS class_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  name text NOT NULL,
  join_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS class_sections_class_idx ON class_sections (class_id);
CREATE UNIQUE INDEX IF NOT EXISTS class_sections_class_name_key ON class_sections (class_id, lower(name));

CREATE TABLE IF NOT EXISTS class_members (
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section_id uuid REFERENCES class_sections(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, student_id)
);
ALTER TABLE class_members ADD COLUMN IF NOT EXISTS section_id uuid REFERENCES class_sections(id) ON DELETE CASCADE;
INSERT INTO class_sections (id, class_id, name, join_code, created_at)
SELECT gen_random_uuid(), c.id, 'A',
       CASE WHEN EXISTS (SELECT 1 FROM class_sections s2 WHERE s2.join_code = c.join_code)
            THEN upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 12))
            ELSE c.join_code END,
       c.created_at
FROM classes c
WHERE NOT EXISTS (SELECT 1 FROM class_sections s WHERE s.class_id = c.id)
ON CONFLICT (join_code) DO NOTHING;
UPDATE class_members cm SET section_id = s.id
FROM class_sections s
WHERE s.class_id = cm.class_id
  AND cm.section_id IS NULL
  AND s.id = (SELECT s2.id FROM class_sections s2 WHERE s2.class_id = cm.class_id ORDER BY s2.created_at LIMIT 1);
ALTER TABLE class_members ALTER COLUMN section_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS class_members_student_idx ON class_members (student_id);
CREATE INDEX IF NOT EXISTS class_members_section_idx ON class_members (section_id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'class_members_one_class_per_student_idx')
     AND NOT EXISTS (SELECT student_id FROM class_members GROUP BY student_id HAVING count(*) > 1) THEN
    CREATE UNIQUE INDEX class_members_one_class_per_student_idx ON class_members (student_id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS passage_classes (
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (passage_id, class_id)
);
CREATE INDEX IF NOT EXISTS passage_classes_class_idx ON passage_classes (class_id);

CREATE OR REPLACE FUNCTION can_view_passage(uid uuid, pid uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM passages p WHERE p.id = pid AND p.owner_id = uid)
      OR EXISTS (SELECT 1 FROM passage_classes pc JOIN class_members cm ON cm.class_id = pc.class_id
                 WHERE pc.passage_id = pid AND cm.student_id = uid)
$$;

CREATE TABLE IF NOT EXISTS knowledge_nodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  syllabus_scope text NOT NULL,
  node_key text NOT NULL,
  title text NOT NULL,
  summary text NOT NULL,
  keywords text[] NOT NULL DEFAULT '{}',
  prerequisites jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_critical boolean NOT NULL DEFAULT false,
  order_index int NOT NULL DEFAULT 0,
  embedding vector(768) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (passage_id, node_key)
);
CREATE INDEX IF NOT EXISTS knowledge_nodes_scope_idx ON knowledge_nodes (syllabus_scope);
CREATE INDEX IF NOT EXISTS knowledge_nodes_embedding_hnsw
  ON knowledge_nodes USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE TABLE IF NOT EXISTS passage_progress (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  current_cycle smallint NOT NULL DEFAULT 1 CHECK (current_cycle BETWEEN 1 AND 4),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, passage_id)
);

CREATE TABLE IF NOT EXISTS student_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  question_text text NOT NULL,
  confidence text NOT NULL CHECK (confidence IN ('low','medium','high')),
  bloom_level text NOT NULL,
  bloom_rank smallint NOT NULL,
  covered_node_keys text[] NOT NULL DEFAULT '{}',
  anchor_hook text,
  visual_skeleton text,
  stuck_diagnosis jsonb NOT NULL DEFAULT '{}'::jsonb,
  micro_scaffold_nudge text NOT NULL DEFAULT '',
  high_confidence_blind_spot boolean NOT NULL DEFAULT false,
  validated boolean NOT NULL DEFAULT false,
  delayed_mode boolean NOT NULL DEFAULT false,
  revision_count int NOT NULL DEFAULT 0,
  authoring_latency_ms int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_questions_user_passage_idx ON student_questions (user_id, passage_id);

CREATE TABLE IF NOT EXISTS mutated_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  cycle_number smallint NOT NULL CHECK (cycle_number BETWEEN 1 AND 4),
  mutation_type text NOT NULL,
  prompt_text text NOT NULL,
  answer_key text NOT NULL,
  checkpoints jsonb NOT NULL DEFAULT '[]'::jsonb,
  node_keys text[] NOT NULL DEFAULT '{}',
  grounding jsonb NOT NULL DEFAULT '[]'::jsonb,
  due_at timestamptz NOT NULL DEFAULT now(),
  calibration_flag boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mutated_questions_due_idx ON mutated_questions (user_id, passage_id, cycle_number, due_at);

CREATE TABLE IF NOT EXISTS review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mutated_question_id uuid NOT NULL REFERENCES mutated_questions(id) ON DELETE CASCADE,
  answer_text text NOT NULL,
  accuracy real NOT NULL,
  marks_fraction real NOT NULL DEFAULT 1,
  matched_checkpoints jsonb NOT NULL DEFAULT '[]'::jsonb,
  feedback text NOT NULL DEFAULT '',
  latency_ms int NOT NULL DEFAULT 0,
  hint_level smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS review_events_user_idx ON review_events (user_id, created_at);

CREATE TABLE IF NOT EXISTS reconstruction_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  order_keys text[] NOT NULL DEFAULT '{}',
  order_score real NOT NULL DEFAULT 0,
  answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  retained_core_truths jsonb NOT NULL DEFAULT '[]'::jsonb,
  misconceptions jsonb NOT NULL DEFAULT '[]'::jsonb,
  omitted_terms jsonb NOT NULL DEFAULT '[]'::jsonb,
  fidelity_score real NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('evaluation','answer','reconstruction')),
  target_id uuid NOT NULL,
  defense text NOT NULL,
  verdict text NOT NULL CHECK (verdict IN ('upheld','overturned','partial')),
  revised_score real,
  rationale text NOT NULL,
  evidence_quote text NOT NULL DEFAULT '',
  evidence_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mastery_telemetry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  cycle_number smallint NOT NULL,
  gli real NOT NULL,
  clbs_state text NOT NULL CHECK (clbs_state IN ('overloaded','optimal','underloaded')),
  clbs_load real NOT NULL,
  ddts real NOT NULL,
  composite_score real NOT NULL,
  components jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mastery_telemetry_idx ON mastery_telemetry (user_id, passage_id, created_at);

CREATE TABLE IF NOT EXISTS hint_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  level smallint NOT NULL CHECK (level BETWEEN 1 AND 4),
  kind text NOT NULL CHECK (kind IN ('keyword','flowchart','image','worked')),
  payload jsonb NOT NULL,
  blanked_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (passage_id, level)
);

CREATE TABLE IF NOT EXISTS hint_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  mutated_question_id uuid REFERENCES mutated_questions(id) ON DELETE SET NULL,
  level smallint NOT NULL CHECK (level BETWEEN 1 AND 4),
  penalty_pct real NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, level)
);

-- ============================================================================
-- Study features: paragraphs, confusion/doubts, comments, dictionary, videos,
-- question bank, quizzes, connect-the-dots, streaks.
-- ============================================================================
ALTER TABLE passages ADD COLUMN IF NOT EXISTS enriched_at timestamptz;
ALTER TABLE passage_progress ADD COLUMN IF NOT EXISTS completed_at timestamptz;
ALTER TABLE review_events ADD COLUMN IF NOT EXISTS answer_mode text NOT NULL DEFAULT 'typed';
ALTER TABLE classes ADD COLUMN IF NOT EXISTS quiz_days int NOT NULL DEFAULT 3;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS quiz_recipe jsonb NOT NULL DEFAULT '{"title":1,"rearrange":1,"objective":4,"subjective":2}'::jsonb;
ALTER TABLE classes ADD COLUMN IF NOT EXISTS streak_penalty_enabled boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS paragraphs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  idx int NOT NULL,
  text text NOT NULL,
  important boolean NOT NULL DEFAULT false,
  UNIQUE (passage_id, idx)
);

CREATE TABLE IF NOT EXISTS paragraph_tags (
  paragraph_id uuid NOT NULL REFERENCES paragraphs(id) ON DELETE CASCADE,
  tag text NOT NULL,
  source text NOT NULL CHECK (source IN ('ai','student','teacher')),
  added_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (paragraph_id, tag)
);
CREATE INDEX IF NOT EXISTS paragraph_tags_tag_idx ON paragraph_tags (tag);

CREATE TABLE IF NOT EXISTS confusions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  paragraph_id uuid NOT NULL REFERENCES paragraphs(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  shared_with_teacher boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (user_id, paragraph_id)
);
CREATE INDEX IF NOT EXISTS confusions_paragraph_idx ON confusions (paragraph_id);

CREATE TABLE IF NOT EXISTS doubt_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  confusion_id uuid NOT NULL REFERENCES confusions(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  share_with_class boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS doubt_replies_confusion_idx ON doubt_replies (confusion_id);

CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paragraph_id uuid NOT NULL REFERENCES paragraphs(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  hidden boolean NOT NULL DEFAULT false,
  pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS comments_paragraph_idx ON comments (paragraph_id, created_at);

CREATE TABLE IF NOT EXISTS critiques (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  paragraph_id uuid NOT NULL REFERENCES paragraphs(id) ON DELETE CASCADE,
  text text NOT NULL,
  score real NOT NULL,
  feedback jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS passage_glossary (
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  term_norm text NOT NULL,
  term text NOT NULL,
  meaning text NOT NULL,
  example text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'ai' CHECK (source IN ('ai','teacher')),
  PRIMARY KEY (passage_id, term_norm)
);

CREATE TABLE IF NOT EXISTS dictionary_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  term text NOT NULL,
  term_norm text NOT NULL,
  meaning text NOT NULL,
  own_language_meaning text NOT NULL DEFAULT '',
  example text NOT NULL DEFAULT '',
  scope_type text NOT NULL CHECK (scope_type IN ('subject','chapter','topic')),
  scope_key text NOT NULL,
  passage_id uuid REFERENCES passages(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'student' CHECK (source IN ('student','ai','teacher')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, term_norm, scope_type, scope_key)
);
CREATE INDEX IF NOT EXISTS dictionary_user_term_idx ON dictionary_entries (user_id, term_norm);

CREATE TABLE IF NOT EXISTS resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  added_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  tag text,
  url text NOT NULL,
  title text NOT NULL,
  start_sec int,
  end_sec int,
  text_solution text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS resources_passage_idx ON resources (passage_id, status);

CREATE TABLE IF NOT EXISTS question_bank (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('student','ai','teacher')),
  format text NOT NULL,
  bloom_level text NOT NULL DEFAULT 'Understand',
  difficulty smallint NOT NULL DEFAULT 2 CHECK (difficulty BETWEEN 1 AND 5),
  twist text,
  prompt text NOT NULL,
  options jsonb,
  answer jsonb,
  rubric jsonb NOT NULL DEFAULT '[]'::jsonb,
  explanation text NOT NULL DEFAULT '',
  marks smallint NOT NULL DEFAULT 1,
  node_keys text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('draft','approved','retired')),
  parent_id uuid REFERENCES question_bank(id) ON DELETE SET NULL,
  legacy_mutated_id uuid UNIQUE,
  embedding vector(768),
  times_asked int NOT NULL DEFAULT 0,
  score_sum real NOT NULL DEFAULT 0,
  flags int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS question_bank_passage_idx ON question_bank (passage_id, status);
CREATE INDEX IF NOT EXISTS question_bank_owner_idx ON question_bank (owner_id);

CREATE TABLE IF NOT EXISTS quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'custom' CHECK (kind IN ('day4','custom')),
  title text NOT NULL,
  due_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','ready','done')),
  recipe jsonb NOT NULL DEFAULT '{}'::jsonb,
  score real,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS quizzes_user_idx ON quizzes (user_id, status, due_at);

CREATE TABLE IF NOT EXISTS quiz_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  position int NOT NULL,
  question_id uuid NOT NULL REFERENCES question_bank(id) ON DELETE CASCADE,
  response jsonb,
  answer_mode text NOT NULL DEFAULT 'typed',
  score real,
  feedback text NOT NULL DEFAULT '',
  graded boolean NOT NULL DEFAULT false,
  latency_ms int NOT NULL DEFAULT 0,
  self_confidence text NOT NULL DEFAULT 'medium' CHECK (self_confidence IN ('low','medium','high')),
  UNIQUE (quiz_id, position)
);
ALTER TABLE quiz_items ADD COLUMN IF NOT EXISTS self_confidence text CHECK (self_confidence IN ('low','medium','high'));
ALTER TABLE quiz_items ALTER COLUMN self_confidence SET DEFAULT 'medium';
UPDATE quiz_items SET self_confidence = 'medium' WHERE self_confidence IS NULL;
ALTER TABLE quiz_items ALTER COLUMN self_confidence SET NOT NULL;

CREATE TABLE IF NOT EXISTS idea_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  node_a uuid NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
  node_b uuid NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
  link_text text NOT NULL,
  score real NOT NULL,
  feedback text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, node_a, node_b)
);

CREATE TABLE IF NOT EXISTS user_streaks (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_streak int NOT NULL DEFAULT 0,
  best_streak int NOT NULL DEFAULT 0,
  last_goal_date date,
  freezes int NOT NULL DEFAULT 1,
  xp int NOT NULL DEFAULT 0,
  broken_streak int NOT NULL DEFAULT 0,
  broken_on date,
  broken_gap int NOT NULL DEFAULT 0,
  notice jsonb
);

CREATE TABLE IF NOT EXISTS daily_xp (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day date NOT NULL,
  xp int NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE IF NOT EXISTS confidence_penalties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES passages(id) ON DELETE CASCADE,
  pct real NOT NULL,
  reason text NOT NULL DEFAULT 'streak_broken',
  created_at timestamptz NOT NULL DEFAULT now(),
  cleared_at timestamptz
);
CREATE INDEX IF NOT EXISTS confidence_penalties_idx ON confidence_penalties (user_id, passage_id) WHERE cleared_at IS NULL;

-- ---- second batch: coverage weighting, integrity checks, spelling, flashcards, admin ----
ALTER TABLE users ADD COLUMN IF NOT EXISTS disabled boolean NOT NULL DEFAULT false;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('student','teacher','admin'));
ALTER TABLE classes ADD COLUMN IF NOT EXISTS camera_check boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS paragraph_nodes (
  paragraph_id uuid NOT NULL REFERENCES paragraphs(id) ON DELETE CASCADE,
  node_id uuid NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
  PRIMARY KEY (paragraph_id, node_id)
);

CREATE TABLE IF NOT EXISTS quiz_integrity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('tab_away','face_missing','multiple_faces','camera_blocked','camera_declined','camera_unavailable')),
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS quiz_integrity_quiz_idx ON quiz_integrity_events (quiz_id);

CREATE TABLE IF NOT EXISTS spelling_stats (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  term_norm text NOT NULL,
  term text NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  correct int NOT NULL DEFAULT 0,
  last_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, term_norm)
);

CREATE TABLE IF NOT EXISTS flashcard_state (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_key text NOT NULL,
  box smallint NOT NULL DEFAULT 1 CHECK (box BETWEEN 1 AND 5),
  due_at timestamptz NOT NULL DEFAULT now(),
  seen int NOT NULL DEFAULT 0,
  last_result boolean,
  PRIMARY KEY (user_id, card_key)
);

CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target text NOT NULL DEFAULT '',
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE quiz_items ADD COLUMN IF NOT EXISTS missed_ideas jsonb NOT NULL DEFAULT '[]'::jsonb;

-- ============================================================================
-- Books: an administrator uploads a whole book; it is served chapter-wise and
-- page-wise to students and teachers, and assigned to classes.
-- A book's chapters reuse `chapters` (via chapters.book_id) and its pages reuse
-- `passages` (one passage per page), so every study feature already works on it.
-- ============================================================================
CREATE TABLE IF NOT EXISTS books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  subject text NOT NULL,
  author text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  source_filename text NOT NULL DEFAULT '',
  total_chapters int CHECK (total_chapters IS NULL OR total_chapters BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE books ADD COLUMN IF NOT EXISTS total_chapters int CHECK (total_chapters IS NULL OR total_chapters BETWEEN 1 AND 80);
CREATE INDEX IF NOT EXISTS books_subject_idx ON books (subject);
CREATE INDEX IF NOT EXISTS books_owner_idx ON books (owner_id);

-- The original uploaded file(s) kept byte-for-byte on disk (storage_key is relative
-- to the uploads directory). A whole-book upload or a chapter upload each add a row.
CREATE TABLE IF NOT EXISTS book_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  filename text NOT NULL DEFAULT '',
  mime_type text NOT NULL DEFAULT '',
  size_bytes bigint NOT NULL DEFAULT 0,
  storage_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS book_files_book_idx ON book_files (book_id);

ALTER TABLE chapters ADD COLUMN IF NOT EXISTS book_id uuid REFERENCES books(id) ON DELETE CASCADE;
ALTER TABLE chapters ADD COLUMN IF NOT EXISTS book_file_id uuid REFERENCES book_files(id) ON DELETE SET NULL;
WITH numbered AS (
  SELECT id, row_number() OVER (PARTITION BY book_id ORDER BY chapter_order, created_at)::int AS chapter_number
  FROM chapters
  WHERE book_id IS NOT NULL AND chapter_number <= 0
)
UPDATE chapters c SET chapter_number = n.chapter_number
FROM numbered n
WHERE c.id = n.id;
CREATE INDEX IF NOT EXISTS chapters_book_idx ON chapters (book_id, chapter_order);
CREATE INDEX IF NOT EXISTS chapters_book_number_order_idx ON chapters (book_id, chapter_number, chapter_order);

CREATE TABLE IF NOT EXISTS book_classes (
  book_id uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (book_id, class_id)
);
CREATE INDEX IF NOT EXISTS book_classes_class_idx ON book_classes (class_id);
DELETE FROM book_classes bc
USING (SELECT book_id FROM book_classes GROUP BY book_id HAVING count(*) > 1) multi_class_books
WHERE bc.book_id = multi_class_books.book_id;
CREATE UNIQUE INDEX IF NOT EXISTS book_classes_one_class_per_book_idx ON book_classes (book_id);

-- Extend visibility so assigned/published book pages can be read and studied by
-- students in any section of its assigned class, and overseen by that class's teacher and any admin.
CREATE OR REPLACE FUNCTION can_view_passage(uid uuid, pid uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM passages p WHERE p.id = pid AND p.owner_id = uid)
      OR EXISTS (SELECT 1 FROM passage_classes pc JOIN class_members cm ON cm.class_id = pc.class_id
                 WHERE pc.passage_id = pid AND cm.student_id = uid)
      OR EXISTS (
           SELECT 1 FROM passages p
           JOIN chapters c ON c.id = p.chapter_id
           JOIN books b ON b.id = c.book_id AND b.status = 'published'
           JOIN book_classes bc ON bc.book_id = b.id
           JOIN class_members cm ON cm.class_id = bc.class_id
           WHERE p.id = pid AND cm.student_id = uid)
      OR EXISTS (
           SELECT 1 FROM passages p
           JOIN chapters c ON c.id = p.chapter_id
           JOIN books b ON b.id = c.book_id
           JOIN book_classes bc ON bc.book_id = b.id
           JOIN classes cl ON cl.id = bc.class_id
           WHERE p.id = pid AND cl.teacher_id = uid)
      OR EXISTS (
           SELECT 1 FROM passages p
           JOIN chapters c ON c.id = p.chapter_id
           JOIN books b ON b.id = c.book_id
           JOIN users u ON u.id = uid AND u.role = 'admin'
           WHERE p.id = pid)
$$;

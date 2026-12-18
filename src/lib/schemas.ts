import { z } from "zod";

export const BLOOM_LEVELS = ["Remember", "Understand", "Apply", "Analyze", "Evaluate", "Create"] as const;
export const BloomLevel = z.enum(BLOOM_LEVELS);
export type BloomLevel = z.infer<typeof BloomLevel>;

export const Confidence = z.enum(["low", "medium", "high"]);
export type Confidence = z.infer<typeof Confidence>;

export const STUCK_TYPES = ["none", "missing_prerequisite", "surface_recall", "ambiguous_wording", "misconception"] as const;
export type StuckType = (typeof STUCK_TYPES)[number];
export const toStuckType = (s: string): StuckType => (STUCK_TYPES as readonly string[]).includes(s) ? (s as StuckType) : "none";

/*
 * LLM output schemas (sent to Ollama as `format`).
 * They deliberately have NO length limits: real models overshoot them and the whole request would fail.
 * Lengths are trimmed in code after parsing instead.
 */

export const ExtractionSchema = z.object({
  nodes: z
    .array(
      z.object({
        nodeKey: z.string().min(1).describe("short lowercase slug, unique within the passage"),
        title: z.string().min(1),
        summary: z.string().min(1).describe("one or two sentences stating the atomic idea"),
        keywords: z.array(z.string()),
        prerequisiteKeys: z.array(z.string()).describe("nodeKeys from this passage that must be understood first"),
        isCritical: z.boolean().describe("true if the passage cannot be understood without this idea"),
      }),
    )
    .min(1),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

export const EvaluationSchema = z.object({
  evaluations: z.array(
    z.object({
      index: z.number().int(),
      bloomLevel: BloomLevel,
      coveredNodeKeys: z.array(z.string()),
      isFlawed: z.boolean().describe("true if the question is factually wrong, unanswerable, or too vague to answer"),
      stuck: z.object({
        isStuck: z.boolean(),
        type: z.string().describe("one of: none, missing_prerequisite, surface_recall, ambiguous_wording, misconception"),
        explanation: z.string(),
      }),
      microScaffoldNudge: z.string().describe("a nudge that never reveals the answer"),
    }),
  ),
  missingNodePrompts: z.array(z.object({ nodeKey: z.string(), prompt: z.string() })),
});
export type EvaluationOutput = z.infer<typeof EvaluationSchema>;

export const MutationSchema = z.object({
  questions: z
    .array(
      z.object({
        mutationType: z.string(),
        promptText: z.string().min(5),
        answerKey: z.string().min(1),
        checkpoints: z.array(z.string()).min(1),
        refs: z.array(z.string()).describe("internal ids of the ideas this question relies on; never shown to the student"),
      }),
    )
    .min(1),
});
export type MutationOutput = z.infer<typeof MutationSchema>;

export const VerifySchema = z.object({
  items: z.array(z.object({ index: z.number().int(), errorIsReal: z.boolean(), reason: z.string() })),
});

export const AnswerGradeSchema = z.object({
  score: z.number(),
  matchedCheckpoints: z.array(z.string()),
  missedCheckpoints: z.array(z.string()),
  missedIdeas: z.array(z.string()).describe("titles of the expected ideas the answer did not cover, copied from the list provided"),
  feedback: z.string(),
});

export const ReconstructDiffSchema = z.object({
  retainedCoreTruths: z.array(z.string()),
  misconceptions: z.array(z.object({ statement: z.string(), correction: z.string() })),
  omittedTerms: z.array(z.string()),
  fidelityScore: z.number(),
});
export type ReconstructDiff = z.infer<typeof ReconstructDiffSchema>;

export const ChallengeVerdictSchema = z.object({
  verdict: z.enum(["upheld", "overturned", "partial"]),
  revisedScore: z.number(),
  rationale: z.string(),
  evidenceQuote: z.string().describe("an exact quote copied from the SOURCE PASSAGE supporting the verdict"),
});

export const FlowSchema = z.object({
  title: z.string(),
  nodes: z.array(z.object({ id: z.string(), label: z.string() })).min(2),
  edges: z.array(z.object({ from: z.string(), to: z.string() })),
  explanation: z.string(),
});
export type Flow = z.infer<typeof FlowSchema>;

/* ---------- Request bodies ---------- */

const uuid = z.string().uuid();

export const IngestBody = z.object({
  chapterTitle: z.string().min(2).max(120),
  syllabusScope: z.string().min(2).max(120),
  chapterOrder: z.number().int().min(0).max(999).default(0),
  sectionOrder: z.number().int().min(0).max(999).default(0),
  title: z.string().max(120).default(""),
  rawText: z.string().min(80).max(12000),
  imageDataUrl: z
    .string()
    .max(2_000_000)
    .regex(/^data:image\/(png|jpeg|webp|gif);base64,/)
    .optional(),
  /** Teachers can assign the new passage to their classes straight away. */
  classIds: z.array(uuid).max(20).optional(),
});

export const SessionMetrics = z
  .object({
    latencyMs: z.number().int().min(0).max(86_400_000).default(0),
    revisions: z.number().int().min(0).max(200).default(0),
    hintsUsed: z.number().int().min(0).max(50).default(0),
  })
  .default({ latencyMs: 0, revisions: 0, hintsUsed: 0 });

export const EvaluateBody = z.object({
  passageId: uuid,
  questions: z
    .array(
      z.object({
        text: z.string().min(8).max(500),
        confidence: Confidence,
        anchorHook: z.string().max(80).optional(),
        visualSkeleton: z.string().max(120).optional(),
      }),
    )
    .min(1)
    .max(8),
  delayedMode: z.boolean().default(false),
  session: SessionMetrics,
});

export const CycleBody = z.object({ passageId: uuid });

export const AnswerMode = z.enum(["typed", "spoken", "paper"]);

export const AnswerBody = z.object({
  mutatedQuestionId: uuid,
  answerText: z.string().min(1).max(3000),
  answerMode: AnswerMode.default("typed"),
  latencyMs: z.number().int().min(0).max(86_400_000).default(0),
  hintSessionId: uuid.optional(),
});

export const ReconstructBody = z.object({
  passageId: uuid,
  orderKeys: z.array(z.string()).max(30),
  answers: z.array(z.object({ promptId: z.string(), text: z.string().max(2000) })).max(30),
});

export const ChallengeBody = z.object({
  targetType: z.enum(["evaluation", "answer", "reconstruction"]),
  targetId: uuid,
  defense: z.string().min(20).max(1500),
});

export const HintBody = z.object({
  passageId: uuid,
  sessionId: uuid,
  level: z.number().int().min(1).max(4),
  mutatedQuestionId: uuid.optional(),
});

/* ---------- Accounts, classes, penalties ---------- */

export const PenaltyBody = z
  .object({
    cumulativePct: z.array(z.number().min(0).max(95)).length(4),
    floorPct: z.number().min(0).max(60),
  })
  .refine((v) => v.cumulativePct.every((x, i, a) => i === 0 || x >= a[i - 1]), { message: "Each hint must cost at least as much in total as the one before it." });

export const RegisterBody = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, "Use at least 8 characters.").max(128),
  displayName: z.string().trim().min(1).max(60),
  role: z.enum(["student", "teacher", "admin"]).default("student"),
  teacherCode: z.string().max(100).optional(),
  adminCode: z.string().max(100).optional(),
  joinCode: z.string().trim().toUpperCase().max(12).optional(),
});

export const LoginBody = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(128),
});

export const ClassCreateBody = z.object({
  name: z.string().trim().min(1).max(80),
  teacherId: z.string().uuid().optional(),
});
export const JoinClassBody = z.object({ code: z.string().trim().toUpperCase().min(4).max(12) });
export const SectionCreateBody = z.object({ name: z.string().trim().min(1).max(40) });
const RecipeBody = z.object({ title: z.number().int().min(0).max(8), rearrange: z.number().int().min(0).max(8), objective: z.number().int().min(0).max(8), subjective: z.number().int().min(0).max(8) }).refine((r) => r.title + r.rearrange + r.objective + r.subjective >= 1 && r.title + r.rearrange + r.objective + r.subjective <= 16, { message: "A quiz needs between 1 and 16 questions." });
export const ClassPatchBody = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  teacherId: z.string().uuid().nullable().optional(),
  hintPenalties: PenaltyBody.optional(),
  quizDays: z.number().int().min(1).max(14).optional(),
  quizRecipe: RecipeBody.optional(),
  streakPenaltyEnabled: z.boolean().optional(),
  cameraCheck: z.boolean().optional(),
});
export const AssignBody = z.object({ passageId: uuid });


/* ---------- Study features: LLM output schemas ---------- */

export const EnrichSchema = z.object({
  glossary: z.array(z.object({ term: z.string(), meaning: z.string() })),
  paragraphTags: z.array(z.object({ index: z.number().int(), tags: z.array(z.string()) })),
  paragraphNodes: z.array(z.object({ index: z.number().int(), nodeKeys: z.array(z.string()) })),
});
export const DefineSchema = z.object({ meaning: z.string(), example: z.string() });
export const CritiqueSchema = z.object({
  score: z.number(),
  kept: z.array(z.string()),
  missed: z.array(z.string()),
  misconceptions: z.array(z.object({ statement: z.string(), correction: z.string() })),
  feedback: z.string(),
});
export const ConnectSchema = z.object({ score: z.number(), valid: z.boolean(), explanation: z.string(), strongerLink: z.string() });
export const DraftSolutionSchema = z.object({ solution: z.string() });
export const TranscribeSchema = z.object({ text: z.string(), unclear: z.array(z.string()) });

export const QuestionGenSchema = z.object({
  questions: z
    .array(
      z.object({
        format: z.string().describe("one of: mcq, true_false, fill_blank, match_pairs, short_answer, long_answer, error_spot, scenario"),
        prompt: z.string(),
        options: z.array(z.string()),
        correctOption: z.number().int(),
        statementIsTrue: z.boolean(),
        acceptedAnswers: z.array(z.string()),
        pairs: z.array(z.object({ left: z.string(), right: z.string() })),
        rubric: z.array(z.string()),
        modelAnswer: z.string(),
        explanation: z.string(),
        bloomLevel: BloomLevel,
        refs: z.array(z.string()),
      }),
    )
    .min(1),
});
export const VerifyMcqSchema = z.object({ items: z.array(z.object({ index: z.number().int(), singleCorrect: z.boolean(), bestOption: z.number().int() })) });

/* ---------- Study features: request bodies ---------- */

export const ConfusionBody = z.object({ paragraphId: uuid, note: z.string().max(500).default(""), share: z.boolean().default(false) });
export const ConfusionPatchBody = z.object({ note: z.string().max(500).optional(), shared: z.boolean().optional(), resolved: z.boolean().optional() });
export const ReplyBody = z.object({ body: z.string().trim().min(1).max(1000), shareWithClass: z.boolean().default(false) });
export const CommentBody = z.object({ paragraphId: uuid, body: z.string().trim().min(1).max(800) });
export const TagBody = z.object({ tag: z.string().trim().min(2).max(40) });
export const CritiqueBody = z.object({ paragraphId: uuid, text: z.string().trim().min(20).max(1500) });
export const DefineBody = z.object({ passageId: uuid, paragraphId: uuid.optional(), word: z.string().trim().min(1).max(60) });
export const DictAddBody = z.object({
  passageId: uuid,
  term: z.string().trim().min(1).max(60),
  meaning: z.string().trim().min(1).max(500),
  ownLanguageMeaning: z.string().trim().max(500).default(""),
  example: z.string().trim().max(300).default(""),
  scopeType: z.enum(["subject", "chapter", "topic"]).default("chapter"),
  topic: z.string().trim().max(40).optional(),
});
export const DictPatchBody = z.object({ meaning: z.string().trim().min(1).max(500).optional(), ownLanguageMeaning: z.string().trim().max(500).optional(), example: z.string().trim().max(300).optional() });
export const ResourceBody = z.object({
  passageId: uuid,
  tag: z.string().trim().max(40).optional(),
  url: z.string().trim().url().max(500),
  title: z.string().trim().min(2).max(120),
  startSec: z.number().int().min(0).max(86_400).optional(),
  endSec: z.number().int().min(0).max(86_400).optional(),
  textSolution: z.string().trim().min(20).max(4000),
});
export const ResourceDraftBody = z.object({ passageId: uuid, paragraphId: uuid.optional(), topic: z.string().trim().min(2).max(120) });
export const ResourceStatusBody = z.object({ status: z.enum(["approved", "rejected"]) });
export const TranscribeBody = z.object({ imageDataUrl: z.string().max(3_000_000).regex(/^data:image\/(png|jpeg|webp|gif);base64,/) });

export const BankCreateBody = z.object({
  passageId: uuid,
  format: z.string().max(30),
  prompt: z.string().trim().min(5).max(800),
  options: z.array(z.string().max(300)).max(8).optional(),
  correctOption: z.number().int().optional(),
  statementIsTrue: z.boolean().optional(),
  acceptedAnswers: z.array(z.string().max(200)).max(8).optional(),
  items: z.array(z.string().max(300)).max(10).optional(),
  pairs: z.array(z.object({ left: z.string().max(200), right: z.string().max(200) })).max(8).optional(),
  rubric: z.array(z.string().max(300)).max(8).optional(),
  modelAnswer: z.string().max(2000).optional(),
  explanation: z.string().max(600).optional(),
  difficulty: z.number().int().min(1).max(5).default(2),
  bloomLevel: BloomLevel.default("Understand"),
});
export const BankGenerateBody = z.object({
  passageId: uuid,
  mix: z.record(z.string(), z.number().int().min(0).max(5)),
  difficulty: z.number().int().min(1).max(5).default(3),
});
export const SPICE_TWISTS = ["scenario_twist", "reverse_it", "analogy", "real_world", "explain_to_a_child", "spot_the_classmates_error", "cross_chapter"] as const;
export const SpiceBody = z.object({ twist: z.enum(SPICE_TWISTS), format: z.string().max(30).default("short_answer") });
export const BankPatchBody = z.object({ status: z.enum(["approved", "retired"]) });
export const FlagBody = z.object({ reason: z.string().trim().max(200).default("") });
export const QuizCreateBody = z.object({
  passageId: uuid,
  quizId: uuid.optional(),
  recipe: z.object({ title: z.number().int().min(0).max(8), rearrange: z.number().int().min(0).max(8), objective: z.number().int().min(0).max(8), subjective: z.number().int().min(0).max(8) }).optional(),
});
export const QuizAnswerBody = z.object({ itemId: uuid, response: z.unknown(), answerMode: AnswerMode.default("typed"), latencyMs: z.number().int().min(0).max(86_400_000).default(0), confidence: Confidence.default("medium") });
export const DotsBody = z.object({ nodeA: uuid, nodeB: uuid, link: z.string().trim().min(15).max(600) });

export const SpellingBody = z.object({ passageId: uuid.optional(), answers: z.array(z.object({ id: z.string().max(80), typed: z.string().max(80) })).min(1).max(30) });
export const FlashcardReviewBody = z.object({ cardKey: z.string().max(80), knew: z.boolean() });
export const ClozeCheckBody = z.object({ paragraphId: uuid, level: z.number().int().min(1).max(3).default(1), seed: z.string().max(40), answers: z.record(z.string(), z.string().max(80)) });
export const IntegrityBody = z.object({ kind: z.enum(["tab_away", "face_missing", "multiple_faces", "camera_blocked", "camera_declined", "camera_unavailable"]) });
export const AdminUserPatchBody = z.object({
  role: z.enum(["student", "teacher", "admin"]).optional(),
  disabled: z.boolean().optional(),
  classId: z.string().uuid().nullable().optional(),
});
export const AdminSettingsBody = z.object({
  allowCameraCheck: z.boolean().optional(),
  defaultQuizDays: z.number().int().min(1).max(14).optional(),
  defaultHintPenalties: PenaltyBody.optional(),
});

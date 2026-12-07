'use strict';

/* =====================================================================
   Recall Loop — STATIC DEMO
   All values below are hand-written mock data. There is no backend,
   no model, and no network access. The goal is to show every use case
   of the real app with realistic sample content.
   ===================================================================== */

const DB = {
  users: {
    student: { name: 'Asha Rao', role: 'Student' },
    teacher: { name: 'Mr. Dev Verma', role: 'Teacher' },
    admin: { name: 'Priya Nair', role: 'Administrator' },
  },

  passages: [
    { id: 'p1', chapterTitle: 'Photosynthesis', title: 'The light reactions', syllabusScope: 'Biology 11', chapterOrder: 4, sectionOrder: 2, nodeCount: 9, currentCycle: 2, ownedByMe: true, hintsReady: true, classes: [] },
    { id: 'p2', chapterTitle: 'Cellular respiration', title: 'Glycolysis', syllabusScope: 'Biology 11', chapterOrder: 4, sectionOrder: 1, nodeCount: 7, currentCycle: 1, ownedByMe: true, hintsReady: true, classes: [] },
    { id: 'p3', chapterTitle: 'Cell structure', title: 'Mitochondria', syllabusScope: 'Biology 11', chapterOrder: 2, sectionOrder: 3, nodeCount: 6, currentCycle: 3, ownedByMe: false, hintsReady: true, classes: ['Biology 11A'] },
  ],

  /* ---------------- Today ---------------- */
  today: {
    streak: { current: 12, best: 21, freezes: 1 },
    xp: 1840,
    level: 7,
    goal: { target: 60, today: 45 },
    notice: {
      type: 'broken',
      previousStreak: 9,
      missedDays: 2,
      penalty: { title: 'Glycolysis', pct: 20 },
    },
    revisionNeeded: [
      { title: 'Glycolysis', confidence: 54, storedConfidence: 74 },
    ],
    badges: [
      { label: 'First questions', earned: true },
      { label: '7-day streak', earned: true },
      { label: 'Deep thinker', earned: true },
      { label: 'Blind-spot spotter', earned: true },
      { label: 'Night owl', earned: false },
      { label: '30-day streak', earned: false },
      { label: 'Cross-chapter linker', earned: true },
    ],
    schedule: {
      quizzes: [
        { title: 'Photosynthesis quiz', isDue: true, dueAt: 'Today' },
        { title: 'Cell structure check', isDue: false, dueAt: 'in 3 days' },
      ],
      practice: [
        { title: 'The light reactions', dueCount: 3 },
        { title: 'Glycolysis', dueCount: 1 },
      ],
    },
  },

  /* ---------------- Reading ---------------- */
  read: {
    voiceHint: 'Tap any word for its meaning. Listen at normal or slow speed.',
    paragraphs: [
      {
        idx: 0, important: true,
        text: 'Inside the chloroplast, stacks of flattened sacs called grana are built from membranes called thylakoids. Chlorophyll molecules embedded in these membranes absorb light, and the captured energy is passed along until it splits water molecules. This photolysis releases electrons, protons and oxygen, and the electrons travel down an electron transport chain that pumps protons into the thylakoid space.',
        tags: ['light', 'chloroplast', 'photolysis'],
        confusion: { status: 'open', shared: true },
        doubtsCount: 2, classmatesFlagged: 3, commentCount: 2,
        alsoIn: [],
        coverage: { comprehensiveQuestionId: 'q1', missed: [] },
        doubts: {
          classFaq: ['Think of the thylakoid as a dam wall: the protons it pumps are the water held behind it.', 'The oxygen you breathe is a by-product of splitting water, not the CO2 plants take in.'],
          videos: [{ title: 'Light reactions in 4 minutes', range: '0:30–4:10', solution: 'Light excites chlorophyll -> electrons move down the chain -> water splits -> protons build up -> ATP and NADPH are made.' }],
        },
        comments: [
          { author: 'Ravi', teacher: false, body: 'So the oxygen comes from water, not carbon dioxide? That changes everything.', pinned: false },
          { author: 'Mr. Verma', teacher: true, body: 'Exactly — the O2 released is from photolysis of water.', pinned: true },
        ],
      },
      {
        idx: 1, important: false,
        text: 'The proton gradient produced across the thylakoid membrane drives ATP synthase, which makes ATP from ADP and phosphate. At the same time, the electron carrier NADP+ accepts electrons and protons to become NADPH. Both ATP and NADPH are released into the stroma, where they will power the next stage.',
        tags: ['thylakoid', 'ATP synthase', 'NADPH'],
        confusion: null,
        doubtsCount: 0, classmatesFlagged: 0, commentCount: 1,
        alsoIn: [],
        coverage: { comprehensiveQuestionId: null, missed: ['proton gradient'] },
        comments: [
          { author: 'Meera', teacher: false, body: 'ATP synthase is basically a tiny turbine — the protons spinning it is the whole trick.', pinned: false },
        ],
      },
      {
        idx: 2, important: false,
        text: 'In the stroma, the Calvin cycle uses ATP and NADPH to fix carbon dioxide into a three-carbon sugar. An enzyme called rubisco attaches CO2 to a five-carbon molecule, RuBP. The cycle must turn several times to build one glucose, and it does not require light directly, only the ATP and NADPH made earlier.',
        tags: ['Calvin cycle', 'stroma', 'rubisco'],
        confusion: { status: 'open', shared: false },
        doubtsCount: 1, classmatesFlagged: 1, commentCount: 0,
        alsoIn: [{ chapterTitle: 'Cellular respiration', title: 'The Krebs cycle', tag: 'carbon fixation' }],
        coverage: { comprehensiveQuestionId: null, missed: ['RuBP regeneration'] },
        doubts: { classFaq: [], videos: [] },
        comments: [],
      },
    ],
  },

  /* ---------------- My dictionary ---------------- */
  dictionary: [
    { term: 'Chlorophyll', meaning: 'The green pigment that absorbs light energy in the chloroplast.', own: 'patraharitam (Telugu)', example: 'Chlorophyll absorbs red and blue light best.', scopeType: 'Chapter', scopeLabel: 'Photosynthesis' },
    { term: 'Thylakoid', meaning: 'A folded membrane inside the chloroplast where the light reactions happen.', own: 'patraka rasayanam', example: 'The thylakoid membrane holds ATP synthase.', scopeType: 'Chapter', scopeLabel: 'Photosynthesis' },
    { term: 'Stroma', meaning: 'The fluid around the thylakoids where the Calvin cycle runs.', own: '', example: 'Rubisco works in the stroma.', scopeType: 'Chapter', scopeLabel: 'Photosynthesis' },
    { term: 'ATP', meaning: 'The cell’s energy currency, made from ADP and phosphate.', own: '', example: 'ATP powers the Calvin cycle.', scopeType: 'Subject', scopeLabel: 'Biology 11' },
    { term: 'Carbon fixation', meaning: 'Attaching CO2 to an organic molecule so it can be built into sugar.', own: '', example: 'The Calvin cycle performs carbon fixation.', scopeType: 'Topic', scopeLabel: 'Calvin cycle' },
    { term: 'RuBP', meaning: 'A five-carbon molecule that rubisco binds CO2 to.', own: '', example: 'RuBP is regenerated each turn of the cycle.', scopeType: 'Chapter', scopeLabel: 'Photosynthesis' },
  ],

  /* ---------------- Subjects and topics ---------------- */
  subjects: [
    { name: 'Biology 11', color: '#0f766e', topics: ['Photosynthesis', 'Cellular respiration', 'Cell structure', 'Genetics'] },
    { name: 'Chemistry 11', color: '#7c3aed', topics: ['Atomic structure', 'Chemical bonding', 'Thermodynamics'] },
  ],

  /* ---------------- Calendar: what was taught / learnt ---------------- */
  calendar: {
    year: 2026, month: 11, today: '2026-12-07',
    events: [
      { date: '2026-11-24', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The light reactions', activity: 'Read', minutes: 30, status: 'done', audience: 'both' },
      { date: '2026-11-25', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The light reactions', activity: 'Practice', minutes: 20, score: 0.72, status: 'done', audience: 'both' },
      { date: '2026-11-26', subject: 'Chemistry 11', topic: 'Atomic structure', passage: 'Orbitals', activity: 'Read', minutes: 25, status: 'done', audience: 'both' },
      { date: '2026-11-28', subject: 'Biology 11', topic: 'Cellular respiration', passage: 'Glycolysis', activity: 'Read', minutes: 30, status: 'done', audience: 'both' },
      { date: '2026-12-01', subject: 'Chemistry 11', topic: 'Chemical bonding', passage: 'Ionic bonds', activity: 'Quiz', minutes: 22, score: 0.74, status: 'done', audience: 'both' },
      { date: '2026-12-02', subject: 'Biology 11', topic: 'Cell structure', passage: 'Mitochondria', activity: 'Read', minutes: 18, status: 'done', audience: 'both' },
      { date: '2026-12-03', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The Calvin cycle', activity: 'Practice', minutes: 25, score: 0.58, status: 'done', audience: 'both' },
      { date: '2026-12-05', subject: 'Chemistry 11', topic: 'Thermodynamics', passage: 'Enthalpy', activity: 'Read', minutes: 20, status: 'done', audience: 'both' },
      { date: '2026-12-06', subject: 'Biology 11', topic: 'Cellular respiration', passage: 'Glycolysis', activity: 'Revision', minutes: 15, score: 0.66, status: 'done', audience: 'both' },
      { date: '2026-12-07', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The light reactions', activity: 'Read', minutes: 25, status: 'planned', audience: 'student' },
      { date: '2026-12-07', subject: 'Chemistry 11', topic: 'Chemical bonding', passage: 'Covalent bonds', activity: 'Practice', minutes: 20, status: 'planned', audience: 'student' },
      { date: '2026-12-08', subject: 'Biology 11', topic: 'Cell structure', passage: 'Mitochondria', activity: 'Quiz', minutes: 20, status: 'planned', audience: 'both' },
      { date: '2026-12-09', subject: 'Chemistry 11', topic: 'Thermodynamics', passage: 'Enthalpy', activity: 'Practice', minutes: 20, status: 'planned', audience: 'student' },
      { date: '2026-12-10', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The Calvin cycle', activity: 'Read', minutes: 25, status: 'planned', audience: 'both' },
    ],
  },

  /* ---------------- Study plan and reminders ---------------- */
  plan: {
    items: [
      { id: 'r1', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The light reactions', when: 'Today', time: '7:00 pm', repeat: 'Once', alarm: true, done: false, note: 'Finish the light reactions and write two questions.' },
      { id: 'r2', subject: 'Chemistry 11', topic: 'Chemical bonding', passage: 'Covalent bonds', when: 'Tomorrow', time: '8:00 am', repeat: 'Once', alarm: false, done: false, note: '' },
      { id: 'r3', subject: 'Biology 11', topic: 'Cellular respiration', passage: 'Glycolysis', when: 'Wed, 9 Dec', time: '6:30 pm', repeat: 'Weekly', alarm: true, done: false, note: 'Revisit why glycolysis is anaerobic.' },
      { id: 'r4', subject: 'Biology 11', topic: 'Cell structure', passage: 'Mitochondria', when: 'Yesterday', time: '7:00 pm', repeat: 'Once', alarm: true, done: true, note: '' },
    ],
  },

  /* ---------------- History log ---------------- */
  history: [
    { date: '2026-12-07', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The light reactions', activity: 'Read', minutes: 25, score: null },
    { date: '2026-12-06', subject: 'Biology 11', topic: 'Cellular respiration', passage: 'Glycolysis', activity: 'Revision', minutes: 15, score: 0.66 },
    { date: '2026-12-05', subject: 'Chemistry 11', topic: 'Thermodynamics', passage: 'Enthalpy', activity: 'Practice', minutes: 20, score: 0.71 },
    { date: '2026-12-03', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The Calvin cycle', activity: 'Practice', minutes: 25, score: 0.58 },
    { date: '2026-12-02', subject: 'Biology 11', topic: 'Cell structure', passage: 'Mitochondria', activity: 'Read', minutes: 18, score: null },
    { date: '2026-12-01', subject: 'Chemistry 11', topic: 'Chemical bonding', passage: 'Ionic bonds', activity: 'Quiz', minutes: 22, score: 0.74 },
    { date: '2026-11-28', subject: 'Biology 11', topic: 'Cellular respiration', passage: 'Glycolysis', activity: 'Read', minutes: 30, score: null },
    { date: '2026-11-26', subject: 'Chemistry 11', topic: 'Atomic structure', passage: 'Orbitals', activity: 'Read', minutes: 25, score: null },
    { date: '2026-11-25', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The light reactions', activity: 'Practice', minutes: 20, score: 0.72 },
    { date: '2026-11-24', subject: 'Biology 11', topic: 'Photosynthesis', passage: 'The light reactions', activity: 'Read', minutes: 30, score: null },
    { date: '2026-11-20', subject: 'Chemistry 11', topic: 'Atomic structure', passage: 'Electron configuration', activity: 'Quiz', minutes: 18, score: 0.81 },
    { date: '2026-11-17', subject: 'Biology 11', topic: 'Cell structure', passage: 'Cell membrane', activity: 'Read', minutes: 22, score: null },
    { date: '2026-11-12', subject: 'Chemistry 11', topic: 'Chemical bonding', passage: 'Covalent bonds', activity: 'Practice', minutes: 24, score: 0.63 },
    { date: '2026-11-08', subject: 'Biology 11', topic: 'Genetics', passage: 'Mendel’s laws', activity: 'Read', minutes: 20, score: null },
  ],

  /* ---------------- Teacher: weak areas + learning path ---------------- */
  memory: {
    concepts: [
      {
        id: 'light',
        subject: 'Biology 11',
        topic: 'Photosynthesis — The light reactions',
        paragraph: 'Inside the chloroplast, thylakoid membranes absorb light. Chlorophyll captures energy, water is split (photolysis) to release electrons, protons and oxygen. Electrons move down an electron transport chain that pumps protons, building a gradient. Protons flow through ATP synthase to make ATP, and NADP+ accepts electrons to form NADPH. ATP and NADPH power the Calvin cycle.',
        hierarchy: [
          { id: 'r', label: 'Light reactions (thylakoid membrane)', parent: null },
          { id: 'r1', label: 'Light capture', parent: 'r' },
          { id: 'r1a', label: 'Chlorophyll absorbs light energy', parent: 'r1' },
          { id: 'r2', label: 'Photolysis (water is split)', parent: 'r', blank: true },
          { id: 'r2a', label: 'Releases electrons, H+ and O2', parent: 'r2' },
          { id: 'r3', label: 'Electron transport chain', parent: 'r' },
          { id: 'r3a', label: 'Pumps protons to build a gradient', parent: 'r3', blank: true },
          { id: 'r4', label: 'ATP synthase makes ATP', parent: 'r' },
          { id: 'r4a', label: 'Protons flow back through ATP synthase', parent: 'r4', blank: true },
          { id: 'r5', label: 'NADPH is formed', parent: 'r' },
          { id: 'r5a', label: 'NADP+ accepts electrons and H+', parent: 'r5' },
          { id: 'r6', label: 'ATP + NADPH go to Calvin cycle', parent: 'r' },
        ],
        blankOptions: ['Photolysis (water is split)', 'Pumps protons to build a gradient', 'Protons flow back through ATP synthase', 'Carbon dioxide is fixed into glucose', 'Oxygen is turned into water'],
        mnemonic: { title: 'Mnemonic', text: '“Light Water Electrons Pump ATP NADPH” → L-W-E-P-A-N.', how: 'First letter of each key step in order.' },
        slogan: { title: 'Slogan', text: '“Split water, pump protons, power sugar.”' },
        ultraMini: { title: 'Ultra-mini notes', items: ['Where: thylakoid membrane.', 'In: light + water + ADP + NADP+.', 'Out: O2 + ATP + NADPH.', 'Key move: proton gradient → ATP.', 'Purpose: fuel the Calvin cycle.'] },
        flow: { title: 'Flowchart (process)', steps: ['Light hits chlorophyll', 'Water splits (photolysis)', 'Electrons travel down ETC', 'Protons pumped → gradient', 'Protons flow through ATP synthase → ATP', 'NADP+ → NADPH', 'ATP + NADPH to Calvin cycle'] },
        cause: { title: 'Cause → effect', rows: [
          { cause: 'Chlorophyll absorbs light', effect: 'Electrons gain energy and leave chlorophyll.' },
          { cause: 'Water is split', effect: 'Electrons replace lost ones; O2 is released.' },
          { cause: 'ETC pumps protons', effect: 'A proton gradient builds in the thylakoid space.' },
          { cause: 'Protons flow through ATP synthase', effect: 'ATP is made from ADP + phosphate.' },
        ] },
        io: { title: 'Input → process → output', input: ['Light energy', 'Water (H2O)', 'ADP + phosphate', 'NADP+'], process: ['Chlorophyll captures light', 'Photolysis splits water', 'ETC pumps protons', 'ATP synthase makes ATP', 'NADP+ reduced to NADPH'], output: ['Oxygen (O2)', 'ATP', 'NADPH'] },
      },
      {
        id: 'gly',
        subject: 'Biology 11',
        topic: 'Cellular respiration — Glycolysis',
        paragraph: 'Glycolysis happens in the cytoplasm and does not need oxygen. One glucose (6 carbons) is split into two pyruvate molecules (3 carbons each). The process uses 2 ATP but makes 4 ATP (net gain 2) and produces 2 NADH.',
        hierarchy: [
          { id: 'g', label: 'Glycolysis (cytoplasm)', parent: null },
          { id: 'g1', label: 'Glucose (6C) enters', parent: 'g' },
          { id: 'g2', label: '2 ATP used to activate glucose', parent: 'g', blank: true },
          { id: 'g3', label: 'Split into two 3-carbon molecules', parent: 'g' },
          { id: 'g4', label: '4 ATP produced (net gain 2)', parent: 'g', blank: true },
          { id: 'g5', label: '2 NADH produced', parent: 'g' },
          { id: 'g6', label: '2 Pyruvate (3C) formed', parent: 'g', blank: true },
          { id: 'g7', label: 'No oxygen required', parent: 'g' },
        ],
        blankOptions: ['2 ATP used to activate glucose', '4 ATP produced (net gain 2)', '2 Pyruvate (3C) formed', 'Oxygen accepts electrons', 'Happens inside mitochondria'],
        mnemonic: { title: 'Mnemonic', text: '“Good Guys Pay Nicely” → Glucose, Glucose-activation, Pyruvate, Net ATP.', how: 'Remember the order: start, spend, split, gain.' },
        slogan: { title: 'Slogan', text: '“Split sugar, spend a little, earn a little — no oxygen needed.”' },
        ultraMini: { title: 'Ultra-mini notes', items: ['Where: cytoplasm.', 'In: glucose + 2 ATP + NAD+.', 'Out: 2 pyruvate + 2 net ATP + 2 NADH.', 'O2: not needed.', 'Next: pyruvate goes to mitochondria (if O2 present).'] },
        flow: { title: 'Flowchart (process)', steps: ['Glucose enters cytoplasm', '2 ATP invested', 'Glucose split into two 3C molecules', '4 ATP made, 2 NADH made', '2 Pyruvate formed'] },
        cause: { title: 'Cause → effect', rows: [
          { cause: '2 ATP are invested', effect: 'Glucose becomes unstable and can be split.' },
          { cause: 'Glucose splits', effect: 'Two 3-carbon molecules are formed.' },
          { cause: 'NAD+ accepts electrons', effect: 'NADH is produced to carry energy.' },
        ] },
        io: { title: 'Input → process → output', input: ['Glucose', '2 ATP', '2 NAD+'], process: ['Invest ATP', 'Split 6C into two 3C', 'Harvest ATP and electrons'], output: ['2 Pyruvate', '4 ATP (net 2)', '2 NADH'] },
      },
    ],
  },

  weakAreas: {
    collective: [
      { topic: 'Proton gradient & ATP synthase', subject: 'Biology 11', chapter: 'Photosynthesis', students: 9, total: 18, avg: 0.41, evidence: 'Missed in quiz + practice cycle 2', priority: 'High' },
      { topic: 'Why glycolysis is anaerobic', subject: 'Biology 11', chapter: 'Cellular respiration', students: 7, total: 18, avg: 0.48, evidence: 'Common doubt + low practice score', priority: 'High' },
      { topic: 'RuBP regeneration (Calvin cycle)', subject: 'Biology 11', chapter: 'Photosynthesis', students: 6, total: 18, avg: 0.55, evidence: 'Missed idea in answers', priority: 'Medium' },
    ],
    individuals: [
      { id: 'asha', name: 'Asha Rao', weak: [
        { topic: 'Proton gradient', subject: 'Biology 11', chapter: 'Photosynthesis', avg: 0.52, note: 'Missed “proton gradient” in 2 answers; 1 blind spot.' },
        { topic: 'ADP/NADP+ recycling', subject: 'Biology 11', chapter: 'Photosynthesis', avg: 0.55, note: 'Left out return of carriers in quiz.' },
      ] },
      { id: 'ravi', name: 'Ravi Menon', weak: [
        { topic: 'Why glycolysis is anaerobic', subject: 'Biology 11', chapter: 'Cellular respiration', avg: 0.38, note: 'Asked doubt; practice score 38%.' },
        { topic: 'Proton gradient & ATP synthase', subject: 'Biology 11', chapter: 'Photosynthesis', avg: 0.34, note: 'Hint level high; 2 blind spots.' },
      ] },
      { id: 'meera', name: 'Meera Shah', weak: [
        { topic: 'RuBP regeneration', subject: 'Biology 11', chapter: 'Photosynthesis', avg: 0.61, note: 'Minor gap; otherwise strong.' },
      ] },
    ],
    generated: {
      collective: {
        title: 'Proton gradient & ATP synthase (Photosynthesis)',
        for: 'Biology 11A (collective)',
        blocks: [
          { heading: 'The big idea', text: 'The light reactions store energy in two ways: ATP and NADPH. ATP is made by using a proton (H+) gradient like water behind a dam.' },
          { heading: 'Step by step', text: '1) Light excites chlorophyll and electrons move down the electron transport chain. 2) The chain pumps protons into the thylakoid space, building a gradient. 3) Protons flow back through ATP synthase. 4) That flow spins ATP synthase to join ADP + phosphate into ATP.' },
          { heading: 'Common mistake to fix', text: 'The gradient is not “extra ATP” — it is stored potential energy. ATP is made only when protons flow through ATP synthase.' },
          { heading: 'Quick self-check', text: 'Can you explain what would happen if the thylakoid membrane stopped pumping protons? (Answer: no gradient, so ATP synthase cannot make ATP.)' },
        ],
      },
      asha: { title: 'ADP/NADP+ recycling in photosynthesis', for: 'Asha Rao (individual)', blocks: [
        { heading: 'The big idea', text: 'The two stages of photosynthesis depend on each other by swapping energy carriers.' },
        { heading: 'Step by step', text: 'Light reactions produce ATP and NADPH. The Calvin cycle uses them to fix CO2 into sugar, and returns ADP + phosphate and NADP+ back to the light reactions to be recharged.' },
        { heading: 'Common mistake to fix', text: 'The Calvin cycle does not only “use” ATP/NADPH — it also returns the empty carriers so the light reactions can continue.' },
        { heading: 'Quick self-check', text: 'Name the two molecules the Calvin cycle sends back to the light reactions. (ADP and NADP+.)' },
      ] },
      ravi: { title: 'Why glycolysis is anaerobic', for: 'Ravi Menon (individual)', blocks: [
        { heading: 'The big idea', text: 'Glycolysis breaks glucose in the cytoplasm and does not need oxygen.' },
        { heading: 'Step by step', text: 'Glucose is split into two pyruvate molecules, making a small net gain of ATP and NADH. The electron acceptor here is NAD+, not oxygen. Oxygen is only needed later in the mitochondrial electron transport chain.' },
        { heading: 'Common mistake to fix', text: '“No oxygen needed” does not mean oxygen is never involved in respiration — it means this first stage runs without it.' },
        { heading: 'Quick self-check', text: 'Where does glycolysis happen, and does it use oxygen? (Cytoplasm; no.)' },
      ] },
      meera: { title: 'RuBP regeneration in the Calvin cycle', for: 'Meera Shah (individual)', blocks: [
        { heading: 'The big idea', text: 'The Calvin cycle must rebuild its starting molecule (RuBP) so the cycle can keep fixing carbon.' },
        { heading: 'Step by step', text: 'Rubisco attaches CO2 to RuBP (5 carbons). The products are reduced to 3-carbon sugars. Most of that sugar is used to regenerate RuBP, and only some leaves to build glucose.' },
        { heading: 'Common mistake to fix', text: 'Not every turn makes a whole glucose; RuBP must be regenerated each time.' },
        { heading: 'Quick self-check', text: 'Why does the cycle need several turns to make one glucose? (Most carbon is recycled to remake RuBP.)' },
      ] },
    },
    schedule: [
      { id: 'lp1', target: 'Biology 11A (collective)', topic: 'Proton gradient & ATP synthase', subject: 'Biology 11', date: '2026-12-08', time: '10:00 am', status: 'Scheduled', visible: true },
      { id: 'lp2', target: 'Ravi Menon', topic: 'Why glycolysis is anaerobic', subject: 'Biology 11', date: '2026-12-09', time: '4:00 pm', status: 'Scheduled', visible: true },
      { id: 'lp3', target: 'Asha Rao', topic: 'ADP/NADP+ recycling', subject: 'Biology 11', date: '2026-12-10', time: '5:30 pm', status: 'Scheduled', visible: true },
    ],
  },

  /* ---------------- Write questions (author) ---------------- */
  author: {
    stemChips: ['How does ___ cause ___?', 'What would happen if ___?', 'Compare ___ and ___.', 'Why is ___ important for ___?'],
    result: {
      status: 'validated',
      evaluations: [
        { text: 'How does chlorophyll capture light energy?', bloomLevel: 'Apply', bloomRank: 3, validated: true, stuck: null, comprehensive: false, nudge: '', blind: false },
        { text: 'What is the role of water in the light reactions?', bloomLevel: 'Understand', bloomRank: 2, validated: true, stuck: null, comprehensive: false, nudge: '', blind: false },
        { text: 'Why does the plant need both the light and the dark reactions?', bloomLevel: 'Analyze', bloomRank: 4, validated: true, stuck: null, comprehensive: true, nudge: '', blind: false },
        { text: 'What is photosynthesis?', bloomLevel: 'Remember', bloomRank: 1, validated: false, stuck: 'surface_recall', comprehensive: false, nudge: 'Try asking how the two stages connect, rather than what the word means.', blind: true },
      ],
      quality: { criticalCoverage: 0.82, stuckRatio: 0.20 },
      missingNodePrompts: [
        { title: 'ATP synthase', prompt: 'Write a question that tests how the proton gradient is used to make ATP.' },
      ],
      paragraphCoverage: [
        { idx: 0, covered: 4, total: 4, comprehensive: true, missed: [] },
        { idx: 1, covered: 2, total: 3, comprehensive: false, missed: ['proton gradient'] },
        { idx: 2, covered: 3, total: 3, comprehensive: false, missed: [] },
      ],
      metrics: { composite: 68, clbsState: 'optimal', scheduled: 3 },
      warnings: [],
    },
  },

  /* ---------------- Practice ---------------- */
  practice: {
    cycle: 2, cycleName: 'Scenario inversion',
    questions: [
      { cycle: 1, type: 'seed validation', prompt: 'Explain in a few sentences how the light reactions produce ATP and NADPH.', due: 'Due now', last: 0.72, calibration: false },
      { cycle: 2, type: 'scenario inversion', prompt: 'If a plant were kept in dim green light, what would happen to the rate of the light reactions, and why?', due: 'Due now', last: null, calibration: true },
      { cycle: 2, type: 'scenario inversion', prompt: 'Suppose the thylakoid membrane suddenly stopped pumping protons. What would happen next?', due: 'in 2 days', last: null, calibration: false },
    ],
    graded: {
      prompt: 'If a plant were kept in dim green light, what would happen to the rate of the light reactions, and why?',
      score: 0.82, marksFraction: 0.85, awardedScore: 0.70,
      feedback: 'Solid reasoning. You linked lower light absorption to less electron transport, but you did not mention that green light is the part chlorophyll reflects most.',
      matched: ['chlorophyll absorbs less energy', 'fewer electrons leave water', 'less ATP and NADPH made'],
      missed: ['chlorophyll reflects green light, so it is the least useful colour'],
      missedIdeas: ['light absorption spectrum'],
      nextReviewInDays: 3, cycleCompleted: false, nextCycle: 3,
    },
  },

  /* ---------------- Question bank ---------------- */
  bank: {
    mix: { mcq: 2, short_answer: 1 },
    difficulty: 2,
    questions: [
      { format: 'Multiple choice', level: 2, bloom: 'Understand', source: 'AI-written', prompt: 'Which molecule donates electrons to the electron transport chain in the light reactions?', options: ['Water', 'Glucose', 'Oxygen', 'ATP'], answer: 'Water', avg: '62% over 14', flags: 0, twist: null, mine: true, status: 'approved' },
      { format: 'True / false', level: 3, bloom: 'Analyze', source: 'Teacher', prompt: 'The Calvin cycle needs light directly in order to fix carbon.', options: null, answer: 'False', avg: '74% over 9', flags: 0, twist: null, mine: false, status: 'approved' },
      { format: 'Fill in the blank', level: 1, bloom: 'Remember', source: 'AI-written', prompt: 'The green pigment that absorbs light is ___.', options: null, answer: 'chlorophyll', avg: '88% over 22', flags: 0, twist: null, mine: true, status: 'approved' },
      { format: 'Match pairs', level: 2, bloom: 'Understand', source: 'AI-written', prompt: 'Match each part with where it works.', options: ['Light reactions → thylakoid', 'Calvin cycle → stroma', 'ATP synthase → proton gradient'], answer: 'see pairs', avg: null, flags: 0, twist: null, mine: true, status: 'approved' },
      { format: 'Spot the error', level: 4, bloom: 'Evaluate', source: 'AI-written', prompt: 'A classmate says: “Plants make oxygen from the CO2 they take in.” Find the error and correct it.', options: null, answer: 'Oxygen comes from splitting water, not CO2.', avg: null, flags: 1, twist: 'spot the classmate’s error', mine: true, status: 'approved' },
      { format: 'Short answer', level: 3, bloom: 'Analyze', source: 'Teacher', prompt: 'Explain why the light reactions and the Calvin cycle depend on each other.', options: null, answer: 'rubric', avg: null, flags: 0, twist: null, mine: false, status: 'draft' },
    ],
  },

  /* ---------------- Quizzes ---------------- */
  quiz: {
    list: [
      { title: 'Photosynthesis quiz', status: 'done', score: 0.72, due: '' },
      { title: 'Light & dark reactions', status: 'ready', score: null, due: 'Ready now' },
      { title: 'Glycolysis check', status: 'scheduled', score: null, due: 'Opens in 3 days' },
    ],
    done: {
      title: 'Photosynthesis quiz', score: 0.72,
      summary: { comprehensive: 1, missedIdeas: ['proton gradient'], needsRevision: false },
      items: [
        { format: 'Title recall', prompt: '“Stacks of flattened sacs called grana are built from membranes…” — which process is described?', your: 'The light reactions', correct: 'The light reactions', score: 1.0, feedback: 'Correct.' },
        { format: 'Put in order', prompt: 'Order the steps of the light reactions.', your: 'light absorbed → water split → protons pumped → ATP made', correct: 'light absorbed → water split → protons pumped → ATP made', score: 0.75, feedback: 'Your first three steps are right; the last two were swapped.' },
        { format: 'Multiple choice', prompt: 'Where does the Calvin cycle take place?', your: 'Stroma', correct: 'Stroma', score: 1.0, feedback: 'Correct.' },
        { format: 'Short answer', prompt: 'Explain how the two stages of photosynthesis depend on each other.', your: 'The light reactions make ATP and NADPH, and the Calvin cycle uses them to make sugar.', correct: 'ATP and NADPH from the light reactions power carbon fixation in the Calvin cycle; the cycle returns ADP and NADP+.', score: 0.55, feedback: 'You named the products but not how they are returned to the light reactions.', missedIdeas: ['ADP and NADP+ are recycled', 'proton gradient'] },
      ],
    },
  },

  /* ---------------- Word games ---------------- */
  games: {
    spell: {
      result: { correct: 6, total: 8 },
      words: [
        { word: 'chlorophyll', typed: 'chlorophyll', correct: true },
        { word: 'thylakoid', typed: 'thylakoid', correct: true },
        { word: 'stroma', typed: 'stroma', correct: true },
        { word: 'photon', typed: 'photon', correct: true },
        { word: 'NADPH', typed: 'NADPH', correct: true },
        { word: 'granum', typed: 'granum', correct: true },
        { word: 'plastoquinone', typed: 'plastoquinine', correct: false },
        { word: 'photolysis', typed: 'photolsis', correct: false },
      ],
    },
    cards: {
      total: 24, due: 5,
      card: { front: 'ATP synthase', back: 'The enzyme that makes ATP as protons flow back across the thylakoid membrane.', extra: 'Think: a turbine driven by the proton gradient.', source: 'Key idea', box: 2 },
    },
    cloze: {
      level: 1,
      parts: [
        { t: 'The proton gradient produced across the ' },
        { blank: 'thylakoid', first: 't' },
        { t: ' membrane drives ' },
        { blank: 'ATP synthase', first: 'A' },
        { t: ', which makes ATP from ADP and phosphate. Meanwhile, the carrier ' },
        { blank: 'NADPH', first: 'N' },
        { t: ' is produced and both molecules move into the ' },
        { blank: 'stroma', first: 's' },
        { t: '.' },
      ],
      checked: { thylakoid: true, 'ATP synthase': true, NADPH: true, stroma: true },
    },
  },

  /* ---------------- Connect the dots ---------------- */
  dots: {
    suggestions: [
      {
        a: { chapter: 'Photosynthesis', title: 'Electron transport chain', summary: 'Electrons fall down protein complexes, pumping protons to make ATP.' },
        b: { chapter: 'Cellular respiration', title: 'Oxidative phosphorylation', summary: 'Electrons from NADH power proton pumping and ATP synthesis.' },
      },
    ],
    nodes: [
      { id: 'n1', label: 'Chlorophyll', chapter: 'Photosynthesis', x: 0.50, y: 0.10 },
      { id: 'n2', label: 'Light reactions', chapter: 'Photosynthesis', x: 0.18, y: 0.30 },
      { id: 'n3', label: 'Calvin cycle', chapter: 'Photosynthesis', x: 0.28, y: 0.62 },
      { id: 'n4', label: 'Glycolysis', chapter: 'Cellular respiration', x: 0.72, y: 0.62 },
      { id: 'n5', label: 'Krebs cycle', chapter: 'Cellular respiration', x: 0.82, y: 0.34 },
      { id: 'n6', label: 'Electron transport', chapter: 'Both chapters', x: 0.56, y: 0.40 },
    ],
    links: [
      { a: 'Light reactions', b: 'Electron transport', score: 0.86, text: 'Both use an electron transport chain to pump protons and make ATP.' },
      { a: 'Calvin cycle', b: 'Krebs cycle', score: 0.71, text: 'Both are carbon-fixing cycles that turn with the help of energy carriers.' },
      { a: 'Chlorophyll', b: 'Krebs cycle', score: 0.40, text: 'Both involve energy, but one captures light while the other releases stored energy.' },
    ],
  },

  /* ---------------- Rebuild from memory ---------------- */
  rebuild: {
    skeleton: ['Light absorbed by chlorophyll', 'Water split (photolysis)', 'Protons pumped across membrane', 'ATP and NADPH made', 'Carbon fixed in the Calvin cycle'],
    prompts: [
      { type: 'Explain', text: 'What happens to water during the light reactions?' },
      { type: 'Analyse', text: 'Why must the Calvin cycle run many times to make one glucose?' },
    ],
    result: {
      fidelity: 0.74, order: 0.67,
      retained: ['water is split to release electrons', 'ATP is made using the proton gradient', 'CO2 is fixed by rubisco'],
      misconceptions: [{ statement: 'Glucose is made directly in the light reactions.', correction: 'The light reactions make ATP and NADPH; glucose is built later in the Calvin cycle.' }],
      omitted: ['oxygen is released as a by-product', 'NADPH carries electrons to the Calvin cycle'],
      mastery: 71,
    },
  },

  /* ---------------- Mastery ---------------- */
  mastery: {
    selected: { title: 'The light reactions', gli: 71, ddts: 64, clbsState: 'optimal', composite: 68, currentCycle: 2, dueCount: 3, penaltyPct: 0, bloomDepth: 4 },
    history: [42, 46, 48, 53, 55, 58, 61, 63, 64, 66, 68],
    calibration: { highConfidenceQuestions: 8, blindSpots: 3 },
    passages: [
      { title: 'Photosynthesis', subtitle: 'The light reactions', cycle: 2, due: 3, blind: 0, score: 68 },
      { title: 'Cellular respiration', subtitle: 'Glycolysis', cycle: 1, due: 1, blind: 2, score: 49 },
      { title: 'Cell structure', subtitle: 'Mitochondria', cycle: 3, due: 0, blind: 1, score: 63 },
    ],
  },

  /* ---------------- Last-minute doubts ---------------- */
  lastminute: {
    scopes: { subjects: ['Biology 11', 'Chemistry 11'], chapters: ['Photosynthesis', 'Cellular respiration', 'Cell structure'] },
    items: [
      {
        n: 1, chapterTitle: 'Cellular respiration', passageTitle: 'Glycolysis', why: ['You flagged this', '3 classmates confused'],
        text: 'Glycolysis splits one glucose into two pyruvate molecules, producing a small amount of ATP and NADH. It happens in the cytoplasm, not the mitochondria.',
        note: 'I keep forgetting why it is anaerobic.',
        answers: ['Glycolysis needs no oxygen — it only uses NAD+ to accept electrons. Oxygen is needed later, in the electron transport chain.'],
        videos: [{ title: 'Glycolysis step by step', range: '1:10–6:30', solution: 'Glucose -> 2 pyruvate + 2 ATP + 2 NADH. No oxygen required at this stage.' }],
        words: [{ term: 'Pyruvate', meaning: 'The 3-carbon product of glycolysis.' }],
      },
      {
        n: 2, chapterTitle: 'Photosynthesis', passageTitle: 'The light reactions', why: ['Teacher marked important'],
        text: 'The proton gradient produced across the thylakoid membrane drives ATP synthase, which makes ATP from ADP and phosphate.',
        note: null,
        answers: [],
        videos: [{ title: 'How ATP synthase works', range: '0:00–2:45', solution: 'Protons flow back through ATP synthase, spinning it like a turbine to join ADP and phosphate into ATP.' }],
        words: [{ term: 'ATP synthase', meaning: 'The enzyme that makes ATP using the proton gradient.' }],
      },
      {
        n: 3, chapterTitle: 'Photosynthesis', passageTitle: 'The light reactions', why: ['You flagged this'],
        text: 'In the stroma, the Calvin cycle uses ATP and NADPH to fix carbon dioxide into a three-carbon sugar.',
        note: null, answers: [], videos: [], words: [],
      },
    ],
  },

  /* ---------------- Exam panic reset ---------------- */
  panic: {
    breadcrumbs: [
      { skeleton: 'light → water split → protons → ATP', hook: 'Photons knock electrons loose, water refills the gap.', question: 'How does chlorophyll capture light energy?' },
      { skeleton: 'CO2 + RuBP → sugar', hook: 'Rubisco is the slow, fussy chef of the stroma.', question: 'Why does the Calvin cycle need ATP and NADPH?' },
    ],
    anchor: 'Say this out loud: “Light reactions make the energy; the Calvin cycle spends it to build sugar.”',
    marks: 5,
  },
};

const HINTS = [
  { level: 1, label: 'What the question is really asking', cost: 5, content: 'This is a “predict a consequence” question. It wants the chain: light less useful → less absorption → less electron transport → less ATP/NADPH.' },
  { level: 2, label: 'Key ideas to bring in', cost: 10, content: 'chlorophyll absorption spectrum · photolysis of water · electron transport chain · proton gradient' },
  { level: 3, label: 'A diagram of the flow', cost: 10, content: 'svg' },
  { level: 4, label: 'A partial explanation', cost: 15, content: 'Green light is mostly reflected by chlorophyll, so in dim green light the plant absorbs very little energy. That slows the whole chain, so less ATP and NADPH reach the Calvin cycle.' },
];

const CUMULATIVE = [5, 15, 25, 40];
const FLOOR = 20;

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const isoDate = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/* =====================================================================
   Small helpers
   ===================================================================== */
const pill = (text, tone = '') => `<span class="pill ${tone}">${text}</span>`;
const pct = (x) => `${Math.round(x * 100)}%`;
const card = (title, body, action = '') =>
  `<section class="card">${title || action ? `<header><h2>${title || ''}</h2>${action}</header>` : ''}${body}</section>`;
const stat = (label, value, suffix = '', big = false) =>
  `<div class="stat"><p class="label">${label}</p><p class="value"${big ? '' : ' style="font-size:30px"'}>${value}<small>${suffix}</small></p></div>`;

function bar(fraction) {
  return `<div class="bar"><span style="width:${Math.max(0, Math.min(100, fraction * 100))}%"></span></div>`;
}

function sparkline(points) {
  const w = 620, h = 120, max = 100, step = w / Math.max(1, points.length - 1);
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)} ${(h - (p / max) * (h - 10) - 5).toFixed(1)}`).join(' ');
  return `<div class="spark"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Mastery from ${Math.round(points[0])} to ${Math.round(points[points.length - 1])}">
    <line x1="0" y1="${h - 5}" x2="${w}" y2="${h - 5}" stroke="#d9e1e8" />
    <path d="${d}" fill="none" stroke="#0f766e" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
  </svg></div>`;
}

function wordSpans(text) {
  return text.split(' ').map((word) => `<span class="w">${word}</span>`).join(' ');
}

/* =====================================================================
   Navigation model
   ===================================================================== */
const GROUPS = {
  student: [
    { title: 'Learn', tabs: [{ id: 'today', label: 'Today' }, { id: 'calendar', label: 'Calendar' }, { id: 'library', label: 'Library' }, { id: 'read', label: 'Read' }, { id: 'history', label: 'History' }, { id: 'dictionary', label: 'My dictionary' }] },
    { title: 'Practise', tabs: [{ id: 'author', label: 'Write questions' }, { id: 'practice', label: 'Practice' }, { id: 'bank', label: 'Question bank' }, { id: 'quiz', label: 'Quizzes' }, { id: 'games', label: 'Word games' }, { id: 'dots', label: 'Connect the dots' }, { id: 'rebuild', label: 'Rebuild from memory' }, { id: 'memory', label: 'Remember it' }] },
    { title: 'Review', tabs: [{ id: 'plan', label: 'Study plan & reminders' }, { id: 'mastery', label: 'Mastery' }, { id: 'lastminute', label: 'Last-minute doubts' }, { id: 'panic', label: 'I blanked out' }] },
  ],
  teacher: [
    { title: 'Teach', tabs: [{ id: 'calendar', label: 'Calendar' }, { id: 'library', label: 'Passages' }, { id: 'classes', label: 'Classes' }, { id: 'weak', label: 'Weak areas & learning path' }, { id: 'doubts', label: 'Student doubts' }] },
    { title: 'Content', tabs: [{ id: 'read', label: 'Read and moderate' }, { id: 'bank', label: 'Question bank' }, { id: 'videos', label: 'Videos' }] },
  ],
  admin: [{ title: 'Admin', tabs: [{ id: 'admin', label: 'Administration' }] }],
};

const PICKER_TABS = ['read', 'dictionary', 'author', 'practice', 'bank', 'quiz', 'games', 'dots', 'rebuild', 'mastery', 'panic', 'videos'];

const state = { role: 'student', tab: 'today', passageId: 'p1', wg: 'spell', flip: false, hintLevel: 1, calDay: '2026-12-07', histRange: 'biweekly', histSubject: 'all', waStudent: 'asha', waGenerated: 'collective', waMsg: '', memConcept: 'light', memFill: {}, memReveal: false };

/* =====================================================================
   Renderers — one per use case
   ===================================================================== */

function renderToday() {
  const t = DB.today;
  const goalPct = Math.min(100, Math.round((t.goal.today / t.goal.target) * 100));
  const notice = t.notice;
  const noticeHtml = `<div class="note amber" role="status">
      <p class="mb0">Your <strong>${notice.previousStreak}-day streak</strong> ended after ${notice.missedDays} missed days. Memory fades without practice, so your confidence on <strong>“${notice.penalty.title}”</strong> dropped by ${notice.penalty.pct}%. A short revision brings it back.</p>
      <button class="btn ghost small mt8">Dismiss</button>
    </div>`;

  const stats = `<div class="grid g3">
    <section class="card"><p class="label muted">Streak</p><p class="value display" style="font-family:var(--font-display);font-size:44px;line-height:1;margin:4px 0">${t.streak.current}<small style="font-size:14px;color:#64748b"> days</small></p><p class="small muted mt0">Best ${t.streak.best} · ${t.streak.freezes} freeze</p></section>
    <section class="card"><p class="label muted">Level ${t.level}</p><p style="font-family:var(--font-display);font-size:44px;line-height:1;margin:4px 0">${t.xp}<small style="font-size:14px;color:#64748b"> XP</small></p><p class="small muted mt0">2,000 XP to Level 8</p></section>
    <section class="card"><p class="label muted">Today’s goal</p><p style="font-family:var(--font-display);font-size:32px;line-height:1;margin:4px 0">${t.goal.today}<small style="font-size:14px;color:#64748b"> / ${t.goal.target} XP</small></p><div class="mt8">${bar(goalPct / 100)}</div><p class="small muted mt8">${goalPct}% of today’s goal. Reach it to keep your streak.</p></section>
  </div>`;

  const revision = card('Revision needed', `<ul class="list">${t.revisionNeeded.map((r) => `
    <li class="row between">
      <div><p class="mb0"><strong>${r.title}</strong></p><p class="small muted mb0">Confidence ${r.confidence} (was ${r.storedConfidence}). Answer 3 practice questions at 60% or better to restore it.</p></div>
      <button class="btn small" data-tab="practice">Revise now</button>
    </li>`).join('')}</ul>`);

  const coming = card('Coming up', `<ul class="list">
    ${t.schedule.quizzes.map((q) => `<li class="row between"><div><p class="mb0"><strong>${q.title}</strong></p><p class="small mb0">${q.isDue ? pill('Ready now', 'good') : `<span class="muted">Opens ${q.dueAt}</span>`}</p></div><button class="btn ${q.isDue ? '' : 'ghost'} small" data-tab="quiz">${q.isDue ? 'Start quiz' : 'Open'}</button></li>`).join('')}
    ${t.schedule.practice.map((p) => `<li class="row between"><div><p class="mb0"><strong>${p.title}</strong></p><p class="small muted mb0">${p.dueCount} practice question${p.dueCount === 1 ? '' : 's'} due</p></div><button class="btn ghost small" data-tab="practice">Practise</button></li>`).join('')}
  </ul>`);

  const lpItems = DB.weakAreas.schedule.filter((s) => s.visible && (s.target === 'Biology 11A (collective)' || s.target === DB.users.student.name));
  const learningPath = lpItems.length ? card('Learning path from your teacher', `<p class="small muted">Your teacher scheduled these based on weak areas. They also appear on your calendar.</p><ul class="list mt8">${lpItems.map((s) => `<li class="row between" style="align-items:flex-start">
    <div><p class="mb0"><strong>${s.topic}</strong></p><p class="small muted mb0">${s.subject} · ${s.target === DB.users.student.name ? 'Just for you' : 'For your class'} · ${fmtShort(s.date)} at ${s.time}</p></div>
    <button class="btn ghost small" data-tab="calendar" data-calday="${s.date}">See on calendar</button>
  </li>`).join('')}</ul>`) : '';

  const badges = card('Badges', `<ul class="row" style="list-style:none;padding:0;margin:0;gap:8px">${t.badges.map((b) => `<li>${pill((b.earned ? '✓ ' : '') + b.label, b.earned ? 'good' : '')}</li>`).join('')}</ul>`);

  return noticeHtml + stats + learningPath + revision + coming + badges;
}

function renderLibrary() {
  const isTeacher = state.role === 'teacher';
  const add = card('Add a passage', `
    <p class="small muted">Paste a section of your textbook or notes. The app splits it into ideas, prepares hints, and keeps the text for checking your work.</p>
    <div class="grid g2 mt12">
      <label class="field"><span>Subject</span><select>${DB.subjects.map((s) => `<option>${s.name}</option>`).join('')}</select></label>
      <label class="field"><span>Topic</span><select>${DB.subjects.reduce((a, s) => a.concat(s.topics), []).map((t) => `<option>${t}</option>`).join('')}</select></label>
      <label class="field"><span>Chapter number</span><input type="number" value="4" /></label>
      <label class="field"><span>Section number</span><input type="number" value="2" /></label>
    </div>
    <label class="field"><span>Section title (optional)</span><input type="text" value="The light reactions" /></label>
    <label class="field"><span>Passage text</span><textarea rows="5">Inside the chloroplast, stacks of flattened sacs called grana are built from membranes called thylakoids…</textarea><span class="small muted">${DB.read.paragraphs[0].text.length} characters. At least 80.</span></label>
    <div class="row"><button class="btn" disabled>Add passage</button><span class="small muted">Static demo — buttons are inert.</span></div>`);

  const join = isTeacher ? '' : card('Join a class', `
    <div class="row"><input type="text" value="BIO11A" aria-label="Class code" style="max-width:10rem" /><button class="btn">Join</button></div>
    <p class="small muted">Your classes: Biology 11A (Mr. Verma)</p>
    <p class="tiny muted">Passages your teacher assigns appear below. Your teacher may set how many marks hints cost.</p>`);

  const list = card(isTeacher ? 'Your passages' : 'Passages you can study', `<ul class="list">${DB.passages.map((p) => `
    <li class="row between">
      <div>
        <p class="mb0"><strong>${p.chapterTitle}</strong> <span class="muted">— ${p.title}</span></p>
        <p class="small muted mb0">${p.syllabusScope} · ${p.nodeCount} ideas${!isTeacher ? ` · cycle ${p.currentCycle} of 4` : ''}${isTeacher ? (p.classes.length ? ` · assigned to ${p.classes.join(', ')}` : ' · not assigned yet') : ''}</p>
      </div>
      <div class="row" style="flex-direction:column;align-items:flex-end;gap:6px">
        ${!isTeacher ? `<button class="btn ghost small" data-tab="author">Write questions</button>` : ''}
        ${p.ownedByMe && !p.hintsReady ? `<button class="btn warn small">Build hints</button>` : ''}
      </div>
    </li>`).join('')}</ul>`);

  return add + join + list;
}

function renderRead() {
  const voice = card('The light reactions', `<p class="small muted">${DB.read.voiceHint}</p><div class="row mt8"><button class="btn ghost small">▶ Listen</button><button class="btn ghost small">▶ Slow</button><span class="small muted">Voice: English (India)</span></div>`);

  const paras = DB.read.paragraphs.map((p) => {
    const tags = p.tags.map((t) => `<span class="tag">${t}</span>`).join(' ');
    const also = p.alsoIn.length ? `<p class="small muted mt8">Also appears in: ${p.alsoIn.map((a) => `${a.chapterTitle} (${a.title}) · ${a.tag}`).join('; ')}</p>` : '';
    const coverage = state.role === 'student' && p.coverage
      ? `<p class="small mt8">${p.coverage.comprehensiveQuestionId ? pill('One of your questions covers this whole paragraph', 'good') : ''} ${p.coverage.missed.length ? `<span style="color:#92400e">Points not covered yet: ${p.coverage.missed.join(', ')}.</span>` : '<span class="muted">Your questions touch every point here.</span>'}</p>`
      : '';
    const flagged = p.confusion && p.confusion.status === 'open';

    const doubts = p.doubts ? `<details class="mt12"><summary class="small" style="cursor:pointer;font-weight:600">See doubts (${p.doubtsCount})</summary>
      <div class="note mt8">
        ${p.confusion ? `<p class="mb0"><strong>My doubt:</strong> ${p.confusion.shared ? 'Shared with your teacher.' : 'Private.'}</p>` : ''}
        ${p.doubts.classFaq.map((f) => `<p class="mt8 mb0" style="background:#fff;padding:8px;border-radius:8px"><strong>Teacher:</strong> ${f}</p>`).join('')}
        ${p.doubts.videos.map((v) => `<div class="mt8" style="background:#fff;padding:8px;border-radius:8px"><a href="#" class="display" style="color:var(--accent)">${v.title}</a> <span class="small muted">· watch ${v.range}</span><p class="small mb0">${v.solution}</p></div>`).join('')}
      </div></details>` : '';

    const critique = `<details class="mt12"><summary class="small" style="cursor:pointer;font-weight:600">Critique — say it in your own words</summary>
      <div class="note mt8"><textarea rows="3" placeholder="Write this paragraph again without looking, in your own words."></textarea>
      <div class="row mt8">${pill('78%', 'good')}<span class="small">Nice. You kept the main chain. You left out: proton gradient.</span></div></div></details>`;

    const comments = p.comments && p.comments.length ? `<details class="mt12"><summary class="small" style="cursor:pointer;font-weight:600">Comments (${p.commentCount})</summary>
      <div class="note mt8">${p.comments.map((c) => `<p class="mb0 mt8" style="background:#fff;padding:8px;border-radius:8px"><strong>${c.author}</strong>${c.teacher ? ' ' + pill('Teacher', 'good') : ''}${c.pinned ? ' ' + pill('Pinned') : ''}<br>${c.body}</p>`).join('')}</div></details>` : '';

    return card('', `
      <p class="row small muted" style="gap:8px">Paragraph ${p.idx + 1} of ${DB.read.paragraphs.length}
        ${p.important ? pill('Teacher marked important', 'warn') : ''}
        ${flagged ? pill('In my confusion list', 'warn') : ''}
        ${p.classmatesFlagged >= 2 ? pill(`${p.classmatesFlagged} classmates are confused here`) : ''}
      </p>
      <p class="prose para">${wordSpans(p.text)}</p>
      <div class="row mt8"><button class="btn ghost small">▶ Listen</button><button class="btn ghost small">▶ Slow</button><span class="small muted">Listen at normal or slow speed</span></div>
      <div class="row mt12" style="gap:6px"><span class="small muted">Tags</span> ${tags}<span class="tag" style="background:transparent;border:1px dashed var(--line);color:#64748b">+ Add a tag</span></div>
      ${also}
      ${coverage}
      <div class="row mt12" style="border-top:1px solid var(--line);padding-top:10px;gap:14px">
        ${state.role === 'student' ? `<button class="btn ghost small">${flagged ? 'Remove from confusion' : 'Add to confusion'}</button>` : ''}
        <button class="btn ghost small">Share with teacher</button>
        <button class="btn ghost small">Critique</button>
      </div>
      ${doubts}${critique}${comments}
    `);
  }).join('');

  return voice + paras;
}

function renderDictionary() {
  const add = card('Add a word', `
    <p class="small muted">New words are saved against “Photosynthesis”. You can also tap a word while reading.</p>
    <div class="grid g2 mt12">
      <input type="text" placeholder="Word" />
      <input type="text" placeholder="Meaning" />
      <input type="text" placeholder="Meaning in your own language (optional)" />
      <input type="text" placeholder="Example sentence (optional)" />
    </div>
    <div class="row mt12"><select><option>This chapter</option><option>Whole subject</option><option>A topic</option></select><button class="btn">Save word</button></div>`);

  const groups = {};
  for (const e of DB.dictionary) {
    const key = `${e.scopeType}: ${e.scopeLabel}`;
    (groups[key] = groups[key] || []).push(e);
  }
  const list = card('My dictionary', `
    <div class="row mt0"><select><option>All words</option><option>By subject</option><option>By chapter</option><option>By topic</option></select><input type="text" placeholder="Search words" /><span class="small muted">${DB.dictionary.length} words</span></div>
    ${Object.entries(groups).map(([label, entries]) => `
      <section class="mt12"><h3 class="muted small" style="margin:12px 0 4px">${label}</h3>
      <ul class="list">${entries.map((e) => `
        <li class="row between" style="align-items:flex-start">
          <div>
            <p class="mb0"><strong>${e.term}</strong> ${e.source ? pill(e.source) : ''}</p>
            <p class="small mb0">${e.meaning}</p>
            ${e.own ? `<p class="small mb0" style="color:var(--accent-deep)">${e.own}</p>` : ''}
            ${e.example ? `<p class="small muted mb0">“${e.example}”</p>` : ''}
          </div>
          <div class="row small" style="gap:12px"><span style="color:var(--accent)">Edit</span><span style="color:#b91c1c">Delete</span></div>
        </li>`).join('')}</ul></section>`).join('')}`);

  return add + list;
}

function renderAuthor() {
  const r = DB.author.result;
  const read = card('Read the passage', `
    <div class="row between mt0"><p class="small muted mb0">Read, then write questions from memory if you like.</p><label class="small"><input type="checkbox" /> Write from memory</label></div>
    <article class="prose mt12" style="font-size:15px;line-height:1.8">${DB.read.paragraphs.map((p) => p.text).join('\n\n')}</article>`);

  const chips = `<div class="mt12"><p class="small muted">Need a start? Tap a stem to add it to the question you are editing.</p><div class="row mt8">${DB.author.stemChips.map((c) => `<button class="chip">${c}</button>`).join('')}</div></div>`;

  const drafts = card('Your questions', `
    ${chips}
    <div class="stack mt12">
      ${[
        { n: 1, text: 'How does chlorophyll capture light energy?', conf: 'Very sure' },
        { n: 2, text: 'What is the role of water in the light reactions?', conf: 'Fairly sure' },
        { n: 3, text: 'Why does the plant need both the light and the dark reactions?', conf: 'Fairly sure' },
      ].map((d) => `<fieldset class="card" style="padding:12px;margin:0">
        <legend class="small" style="padding:0 6px;font-weight:600">Question ${d.n}</legend>
        <textarea rows="2">${d.text}</textarea>
        <div class="row mt8 small"><label class="row" style="gap:6px">How sure are you that you can answer it? <select><option>Not sure</option><option>Fairly sure</option><option selected>${d.conf}</option></select></label></div>
      </fieldset>`).join('')}
    </div>
    <div class="row mt12"><button class="btn ghost">Add another question</button><button class="btn">Check my questions</button></div>`);

  const evals = r.evaluations.map((e) => `
    <li class="card" style="margin:0 0 8px;padding:12px">
      <p class="mb0"><strong>${e.text}</strong></p>
      <div class="row mt8">
        ${pill(e.bloomLevel, e.bloomRank >= 4 ? 'good' : '')}
        ${pill(e.validated ? 'Accepted' : 'Needs work', e.validated ? 'good' : 'warn')}
        ${e.comprehensive ? pill('Covers a whole paragraph (counts 3×)', 'good') : ''}
        ${e.stuck ? pill(e.stuck.replace(/_/g, ' '), 'warn') : ''}
        ${e.blind ? pill('You were very sure, but this needs a second look', 'bad') : ''}
      </div>
      ${e.nudge ? `<p class="small mt8">Try this: ${e.nudge}</p>` : ''}
    </li>`).join('');

  const coverage = `<div class="mt12"><h3>Coverage by paragraph</h3>${r.paragraphCoverage.map((c) => `<p class="small mb0"><strong>Paragraph ${c.idx + 1}:</strong> ${c.comprehensive ? `<span style="color:var(--accent-deep)">one question covers all ${c.covered} points, the strongest kind.</span>` : `${c.covered} of ${c.total} points covered.`} ${c.missed.length ? `<span style="color:#92400e">Missed: ${c.missed.join(', ')}.</span>` : ''}</p>`).join('')}</div>`;

  const missing = `<div class="mt12"><h3>Ideas no question covers yet</h3><ul class="small" style="margin:0;padding-left:20px">${r.missingNodePrompts.map((m) => `<li><strong>${m.title}:</strong> ${m.prompt}</li>`).join('')}</ul></div>`;

  const result = card('Your questions work. Practice questions are ready.', `
    <ul style="list-style:none;padding:0;margin:0">${evals}</ul>
    ${coverage}${missing}
    <p class="row small mt12">${pill('Mastery ' + r.metrics.composite, 'good')}${pill('Load: ' + r.metrics.clbsState, 'good')}<span class="muted">${r.metrics.scheduled} practice questions scheduled. Open Practice to start.</span></p>`);

  return read + drafts + result;
}

function renderPractice() {
  const p = DB.practice;
  const header = card(`Cycle ${p.cycle} of 4: ${p.cycleName}`, `<p class="small muted">Answer every question in a cycle with at least 60% to move to the next one. Hints cost marks, so try without them first.</p>`);

  const list = card('Questions', `<ul class="list">${p.questions.map((q) => `
    <li class="row between" style="align-items:flex-start">
      <div style="min-width:0">
        <div class="row" style="gap:6px;margin-bottom:4px">
          ${pill('Cycle ' + q.cycle)}${pill(q.type)}${q.calibration ? pill('Checks a blind spot', 'warn') : ''}${q.last !== null ? pill('Last: ' + pct(q.last), q.last >= 0.6 ? 'good' : 'warn') : ''}${pill(q.due, q.due === 'Due now' ? 'good' : '')}
        </div>
        <p class="small mb0">${q.prompt}</p>
      </div>
      <button class="btn ghost small">Answer</button>
    </li>`).join('')}</ul>`);

  const g = p.graded;
  const answer = card('Your answer', `
    <p class="mb0"><strong>${g.prompt}</strong></p>
    <div class="row mt8"><button class="btn ghost small">▶ Listen</button></div>
    <textarea class="mt12" rows="3" placeholder="Type your answer…">${'In dim green light the plant would absorb very little light, so the light reactions would slow down. Fewer electrons would be pulled from water, less ATP and NADPH would be made.'}</textarea>
    <div class="row mt12"><button class="btn">Submit answer</button></div>
    <div class="card mt12" style="background:var(--desk);margin:0">
      <p class="row mt0">${pill('Score ' + pct(g.awardedScore), g.awardedScore >= 0.6 ? 'good' : 'warn')}<span class="small muted">Answer quality ${pct(g.score)}, marks kept after hints ${pct(g.marksFraction)}</span></p>
      <p class="small">${g.feedback}</p>
      <p class="small" style="color:var(--accent-deep)">You covered: ${g.matched.join('; ')}</p>
      <p class="small" style="color:#92400e">Still missing: ${g.missed.join('; ')}</p>
      <p class="small" style="color:#92400e">Points you did not cover: <strong>${g.missedIdeas.join(', ')}</strong></p>
      <p class="small muted">Next review in ${g.nextReviewInDays} days.</p>
      <div class="note good mt8"><p class="mb0">Cycle complete soon — Cycle ${g.nextCycle} is next.</p><button class="btn small mt8">Generate cycle ${g.nextCycle} questions</button></div>
    </div>
    <details class="mt16"><summary class="small" style="cursor:pointer;font-weight:600;color:var(--accent-deep)">Stuck? Open the hint ladder</summary><div class="mt12">${hintLadder(5)}</div></details>`);

  return header + list + answer;
}

function hintLadder(questionMarks) {
  const unlocked = state.hintLevel;
  const cum = CUMULATIVE[unlocked - 1] || 0;
  const marksFraction = Math.max(FLOOR / 100, 1 - cum / 100);
  const rows = HINTS.map((h) => {
    const isUnlocked = h.level <= unlocked;
    const isNext = h.level === unlocked + 1;
    let control = '';
    if (isUnlocked) control = `<span class="small" style="color:var(--accent-deep)">Unlocked</span>`;
    else if (isNext) control = `<button class="btn warn small" data-hint="${h.level}">Show (−${h.cost}%)</button>`;
    else control = `<span class="small muted">Open hint ${h.level - 1} first</span>`;
    let content = '';
    if (isUnlocked) {
      if (h.content === 'svg') {
        content = `<div class="note mt8"><svg viewBox="0 0 420 120" style="width:100%" role="img" aria-label="Light to ATP flow">
          <rect x="4" y="40" width="92" height="40" rx="6" fill="#d8f0ec" stroke="#0f766e"/><text x="50" y="64" text-anchor="middle" font-size="12">light</text>
          <rect x="118" y="40" width="96" height="40" rx="6" fill="#d8f0ec" stroke="#0f766e"/><text x="166" y="58" text-anchor="middle" font-size="11">water split</text><text x="166" y="71" text-anchor="middle" font-size="10" fill="#64748b">e- / H+ / O2</text>
          <rect x="236" y="40" width="92" height="40" rx="6" fill="#d8f0ec" stroke="#0f766e"/><text x="282" y="58" text-anchor="middle" font-size="11">protons</text><text x="282" y="71" text-anchor="middle" font-size="10" fill="#64748b">pumped</text>
          <rect x="350" y="40" width="62" height="40" rx="6" fill="#d8f0ec" stroke="#0f766e"/><text x="381" y="64" text-anchor="middle" font-size="12">ATP</text>
          <line x1="96" y1="60" x2="118" y2="60" stroke="#0f766e" stroke-width="2"/><line x1="214" y1="60" x2="236" y2="60" stroke="#0f766e" stroke-width="2"/><line x1="328" y1="60" x2="350" y2="60" stroke="#0f766e" stroke-width="2"/>
        </svg></div>`;
      } else {
        content = `<p class="small mt8 mb0">${h.content}</p>`;
      }
    }
    return `<li class="card" style="margin:0 0 8px;padding:12px">
      <div class="row between"><span class="small"><strong>Hint ${h.level}:</strong> ${h.label}</span>${control}</div>${content}
    </li>`;
  }).join('');

  return `
    <div class="row between small"><span><strong>You can still earn ${questionMarks ? (questionMarks * marksFraction).toFixed(1) + ' of ' + questionMarks + ' marks' : pct(marksFraction) + ' of marks'}</strong></span><span class="muted">${cum}% used on hints</span></div>
    <div class="mt8">${bar(marksFraction)}</div>
    <ol style="list-style:none;padding:0;margin:12px 0 0">${rows}</ol>`;
}

function renderBank() {
  const b = DB.bank;
  const gen = card('Write questions for me', `
    <p class="small muted">Choose how many of each kind. Multiple-choice answers are double-checked. New questions go straight into your own bank.</p>
    <div class="grid g5 mt12">
      ${['Multiple choice', 'True / false', 'Fill in blank', 'Match pairs', 'Short answer'].map((f, i) => `<label class="field"><span class="small">${f}</span><input type="number" value="${i === 0 ? 2 : i === 4 ? 1 : 0}" min="0" max="5" /></label>`).join('')}
    </div>
    <div class="row mt12"><label class="row small" style="gap:6px">Level <select><option>1</option><option selected>2</option><option>3</option><option disabled>4 (locked)</option><option disabled>5 (locked)</option></select></label><span class="small muted">Deeper levels unlock as your own questions get deeper.</span></div>
    <div class="row mt12"><button class="btn">Write 3 questions</button></div>`);

  const rows = b.questions.map((q) => `
    <li>
      <div class="row" style="gap:6px;margin-bottom:4px">
        ${pill(q.format)}${pill('Level ' + q.level)}${pill(q.bloom)}
        ${q.source !== 'student' ? pill(q.source === 'Teacher' ? 'Teacher' : 'AI-written', q.source === 'Teacher' ? 'good' : '') : ''}
        ${q.status !== 'approved' ? pill(q.status, 'warn') : ''}
        ${q.twist ? pill(q.twist, 'good') : ''}
        ${q.flags ? pill(q.flags + ' report', 'warn') : ''}
        ${q.avg ? pill('avg ' + q.avg) : ''}
      </div>
      <p class="mb0">${q.prompt}</p>
      ${q.options ? `<p class="small muted mb0">${Array.isArray(q.options) ? q.options.join(' · ') : ''}</p>` : ''}
      <div class="row small mt8" style="gap:12px">
        ${q.mine ? '<span style="color:var(--accent)">Show answer</span>' : ''}
        <span style="color:var(--accent)">Spice it up</span>
        ${q.status === 'draft' ? '<span style="color:var(--accent)">Approve</span>' : ''}
        <span class="muted">Retire</span><span class="muted">Report a problem</span>
      </div>
    </li>`).join('');

  const list = card('Question bank', `
    <div class="row mt0"><select><option>All formats</option></select><select><option>Any status</option><option>Approved</option><option>Drafts</option><option>Retired</option></select><span class="small muted">${b.questions.length} questions</span></div>
    <ul class="list mt12">${rows}</ul>`);

  return gen + list;
}

function renderQuiz() {
  const list = card('Quizzes', `<p class="small muted">A quiz mixes a title question, an ordering question, objective and written questions. Ideas you are weaker on come up more.</p>
    <div class="row mt12"><button class="btn">Start a practice quiz</button></div>
    <ul class="list mt12">${DB.quiz.list.map((z) => `
      <li class="row between"><div><p class="mb0"><strong>${z.title}</strong></p><p class="small mb0">${z.status === 'done' ? `Finished · ${pill(pct(z.score), z.score >= 0.6 ? 'good' : 'warn')}` : z.status === 'ready' ? pill('Ready now', 'good') : `<span class="muted">${z.due} (you can start early)</span>`}</p></div>
      <button class="btn ${z.status === 'done' ? 'ghost' : ''} small">${z.status === 'done' ? 'Review' : z.status === 'ready' ? 'Continue' : 'Start'}</button></li>`).join('')}</ul>`);

  const d = DB.quiz.done;
  const items = d.items.map((it, i) => `
    <li class="card" style="margin:0 0 8px;padding:12px">
      <p class="row" style="gap:6px;margin:0 0 4px">${pill(it.format)}${pill(pct(it.score), it.score >= 0.6 ? 'good' : 'warn')}</p>
      <p class="mb0"><strong>${i + 1}. ${it.prompt}</strong></p>
      <p class="small mt8 mb0">Your answer: <span class="muted">${it.your}</span></p>
      <p class="small mb0" style="color:var(--accent-deep)">Correct: ${it.correct}</p>
      ${it.feedback ? `<p class="small muted mb0">${it.feedback}</p>` : ''}
      ${it.missedIdeas ? `<p class="small mb0" style="color:#92400e">Missed: ${it.missedIdeas.join(', ')}</p>` : ''}
    </li>`).join('');

  const review = card(`${d.title}: ${pct(d.score)}`, `
    <div class="small mt0">
      ${d.summary.comprehensive ? `<p class="mb0">${pill(d.summary.comprehensive + ' question covered a whole paragraph', 'good')} These count the most in your score.</p>` : ''}
      ${d.summary.missedIdeas.length ? `<p class="mb0" style="color:#92400e">Points you missed: ${d.summary.missedIdeas.join(', ')}.</p>` : ''}
    </div>
    <ol style="list-style:none;padding:0;margin:12px 0 0">${items}</ol>`, `<button class="btn ghost small">Back to quizzes</button>`);

  return list + review;
}

function renderGames() {
  const tabs = card('Word games', `<div class="tabs mt0">
      <button class="${state.wg === 'spell' ? 'active' : ''}" data-wg="spell">Spell bee</button>
      <button class="${state.wg === 'cards' ? 'active' : ''}" data-wg="cards">Flashcards</button>
      <button class="${state.wg === 'cloze' ? 'active' : ''}" data-wg="cloze">Fill in the blanks</button>
    </div><div class="row mt12"><span class="small muted">Voice: English (India)</span></div>`);

  let body = '';
  if (state.wg === 'spell') {
    const s = DB.games.spell;
    body = card(`Spell bee: ${s.result.correct} of ${s.result.total}`, `<p class="small muted">You hear a word and spell it. Use Slow if it is hard to catch.</p>
      <ul class="list mt12">${s.words.map((w) => `<li class="row" style="gap:8px">${pill(w.correct ? 'Correct' : 'Not quite', w.correct ? 'good' : 'warn')}<strong>${w.word}</strong>${!w.correct ? `<span class="small muted">· you wrote “${w.typed}”</span>` : ''}<button class="btn ghost small" style="margin-left:auto">▶</button></li>`).join('')}</ul>
      <p class="small muted mt12">Words you miss come back first next time.</p>`, `<button class="btn">Play again</button>`);
  } else if (state.wg === 'cards') {
    const c = DB.games.cards.card;
    body = card(`Card 1 of ${DB.games.cards.due}`, `
      <p class="row small muted" style="gap:8px;margin-top:0">${pill(c.source)} Box ${c.box} of 5 · ${DB.games.cards.due} due</p>
      <button class="flashcard" data-flip="1" aria-label="Flashcard, press to flip">
        <span>${state.flip ? `<span style="font-size:18px">${c.back}</span>${c.extra ? `<p class="mt8" style="color:var(--accent-deep);font-size:13px">${c.extra}</p>` : ''}` : `<span class="front">${c.front}</span>`}<p class="tiny muted mt8">${state.flip ? 'Press to flip back' : 'Press to see the answer'}</p></span>
      </button>
      <div class="row mt12">${state.flip ? '<button class="btn">I knew it</button><button class="btn warn">Not yet</button>' : '<button class="btn ghost" data-flip="1">Show answer</button>'}</div>`);
  } else {
    const c = DB.games.cloze;
    const field = c.parts.map((p) => {
      if ('t' in p) return p.t;
      const ok = c.checked[p.blank];
      return `<span style="display:inline-block;margin:0 2px"><input type="text" value="${p.blank}" style="width:${Math.max(5, p.blank.length + 1)}ch;text-align:center;border:none;border-bottom:2px solid ${ok === false ? '#b91c1c' : 'var(--accent)'};border-radius:0;color:${ok === false ? '#b91c1c' : 'var(--accent-deep)'};padding:1px" />${ok === false ? `<span class="small" style="color:var(--accent-deep)">(answer)</span>` : ''}</span>`;
    }).join('');
    body = card('Fill in the blanks', `
      <div class="row mt0"><select><option>Paragraph 2: The proton gradient…</option><option>Paragraph 1: Inside the chloroplast…</option></select><select><option>Easy (a few blanks, first letter shown)</option><option>Medium</option><option>Hard (most key words hidden)</option></select><button class="btn ghost small">New blanks</button></div>
      <p class="prose mt12" style="font-size:17px;line-height:2.2">${field}</p>
      <div class="row mt12">${pill('4 of 4', 'good')}<button class="btn">Try new blanks</button></div>`);
  }

  return tabs + body;
}

function dotMapSVG() {
  const W = 640, H = 320;
  const colors = ['#0f766e', '#7c3aed', '#b45309', '#2563eb'];
  const chapters = [...new Set(DB.dots.nodes.map((n) => n.chapter))];
  const pos = {};
  DB.dots.nodes.forEach((n) => { pos[n.label] = { x: n.x * W, y: n.y * H }; });
  const byTitle = (t) => pos[t];
  const links = DB.dots.links.map((l) => {
    const a = byTitle(l.a), b = byTitle(l.b);
    if (!a || !b) return '';
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${l.score >= 0.6 ? '#0f766e' : '#c9a227'}" stroke-width="${1 + 2 * l.score}" ${l.score >= 0.6 ? '' : 'stroke-dasharray="4 3"'} opacity="0.8" />`;
  }).join('');
  const nodes = DB.dots.nodes.map((n) => {
    const p = pos[n.label];
    const color = colors[chapters.indexOf(n.chapter) % colors.length];
    const label = n.label.length > 22 ? n.label.slice(0, 21) + '…' : n.label;
    return `<g><circle cx="${p.x}" cy="${p.y}" r="7" fill="${color}" /><text x="${p.x}" y="${p.y + (p.y > H / 2 ? 20 : -12)}" text-anchor="middle" font-size="11" fill="#1c2733">${label}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Map of connections between ideas across chapters">${links}${nodes}</svg>`;
}

function renderDots() {
  const d = DB.dots;
  const intro = card('Connect the dots', `<p class="small muted">Pick two ideas from different chapters and say in a sentence how they connect. Good links build your map below.</p>`);

  const suggestions = d.suggestions.map((s) => card('', `
    <div class="grid g2">
      <div class="note"><p class="tiny muted mb0">${s.a.chapter}</p><p class="mb0"><strong>${s.a.title}</strong></p><p class="small mb0">${s.a.summary}</p></div>
      <div class="note"><p class="tiny muted mb0">${s.b.chapter}</p><p class="mb0"><strong>${s.b.title}</strong></p><p class="small mb0">${s.b.summary}</p></div>
    </div>
    <textarea class="mt12" rows="2" placeholder="How are these two ideas connected?">Both pass electrons down a chain to pump protons, then use the gradient to make ATP.</textarea>
    <p class="small mt8">${pill('86%', 'good')} Strong link. A stronger phrase: “chemiosmosis is shared by both.”</p>
    <div class="row mt8"><button class="btn">Check my link</button></div>`)).join('');

  const map = card('Your map', `<div class="dotmap">${dotMapSVG()}</div>
    <ul class="list mt12">${d.links.map((l) => `<li><p class="mb0"><strong>${l.a}</strong> ↔ <strong>${l.b}</strong> ${pill(pct(l.score), l.score >= 0.6 ? 'good' : 'warn')}</p><p class="small muted mb0">${l.text}</p></li>`).join('')}</ul>`);

  return intro + suggestions + map;
}

function renderRebuild() {
  const r = DB.rebuild;
  const intro = card('Rebuild the chapter from memory', `<p class="small muted">The passage stays hidden. Put the ideas in the order the chapter builds them, then answer the prompts from your own memory.</p>`);
  const order = card('1. Order the ideas', `<ol class="list" style="counter-reset:none">${r.skeleton.map((s, i) => `<li class="row" style="gap:8px"><span class="muted" style="width:22px">${i + 1}.</span><span style="flex:1">${s}</span><button class="btn ghost small">↑</button><button class="btn ghost small">↓</button></li>`).join('')}</ol>`);
  const prompts = card('2. Answer from memory', `<ul class="list">${r.prompts.map((p) => `<li><p class="row mb0" style="gap:8px"><strong>${p.text}</strong>${pill(p.type)}</p><textarea class="mt8" rows="2" placeholder="From memory…"></textarea></li>`).join('')}</ul><div class="row mt12"><button class="btn">Compare with the passage</button></div>`);

  const res = card('Fidelity ' + pct(r.result.fidelity), `
    <p class="small muted mt0">Order accuracy ${pct(r.result.order)}. Mastery is now ${r.result.mastery}.</p>
    <h3>What you kept</h3><div class="row">${r.result.retained.map((t) => pill(t, 'good')).join('')}</div>
    <h3>Things to fix</h3>${r.result.misconceptions.map((m) => `<div class="note bad mt8"><p class="mb0">You wrote: ${m.statement}</p><p class="mb0"><strong>Passage says:</strong> ${m.correction}</p></div>`).join('')}
    <h3>Left out</h3><div class="row">${r.result.omitted.map((t) => pill(t, 'warn')).join('')}</div>`);

  return intro + order + prompts + res;
}

function renderMastery() {
  const m = DB.mastery;
  const s = m.selected;
  const head = card(s.title, `
    <div class="grid g4">
      ${stat('Mastery', Math.round(s.composite), '/100', true)}
      ${stat('Generative learning', s.gli, '/100')}
      ${stat('Transfer and difficulty', s.ddts, '/100')}
      <div><p class="label muted">Mental load</p><div class="mt8">${pill(s.clbsState, 'good')}</div><p class="tiny muted mt8">Good balance.</p></div>
    </div>
    <p class="small muted mt16">Cycle ${s.currentCycle} of 4 · ${s.dueCount} question${s.dueCount === 1 ? '' : 's'} due · question depth ${s.bloomDepth}/6</p>`);

  const history = card('Mastery over time', sparkline(m.history));
  const calibration = card('Confidence check', `<p class="small mb0">You marked ${m.calibration.highConfidenceQuestions} questions as very sure. ${m.calibration.blindSpots} of them needed a second look.</p><p class="tiny muted">Questions you are very sure about but that check out weak are the ones most worth revisiting.</p>`);

  const all = card('All passages', `<ul class="list">${m.passages.map((p) => `<li class="row between"><span><strong>${p.title}</strong> <span class="muted">— ${p.subtitle}</span></span><span class="row small" style="gap:8px">${p.blind ? pill(p.blind + ' blind spot' + (p.blind === 1 ? '' : 's'), 'warn') : ''}${p.due ? pill(p.due + ' due', 'good') : ''}<span style="width:44px;text-align:right">${p.score}</span></span></li>`).join('')}</ul>`);

  const explainer = card('How these scores are worked out', `<ul class="small" style="margin:0;padding-left:20px;color:#334155">
    <li>Generative learning: depth of your questions (35%), how many ideas they cover (30%), rebuild accuracy (20%), answers given without hints (15%).</li>
    <li>Transfer and difficulty: accuracy on practice questions weighted by cycle (50%), improvement on harder cycles (30%), steadiness over time (20%).</li>
    <li>Mental load: time taken, rewrites, and hint use. Best when it sits in the middle.</li>
    <li>Mastery: 45% generative learning, 35% transfer, 20% load balance. It sets how soon each question comes back.</li>
  </ul>`);

  return head + history + calibration + all + explainer;
}

function renderLastMinute() {
  const filters = card('Last-minute doubts', `
    <p class="small muted">The paragraphs most worth a final look: ones you flagged, ones many classmates are stuck on, and ones your teacher marked important, weakest first.</p>
    <div class="row mt12"><select><option>By subject</option><option>By chapter</option></select><select><option>All subjects</option><option>Biology 11</option><option>Chemistry 11</option></select><select><option>Top 10 (15 minutes)</option><option>Top 20</option><option>Top 50 (a full evening)</option></select><button class="btn ghost small">Download</button><button class="btn ghost small">Print</button></div>`);

  const items = DB.lastminute.items.map((it) => card('', `
    <div class="row between" style="align-items:flex-start">
      <div>
        <p class="tiny muted mb0">${it.n}. ${it.chapterTitle}${it.passageTitle && it.passageTitle !== it.chapterTitle ? ' · ' + it.passageTitle : ''}</p>
        <p class="row mb0 mt8" style="gap:6px">${it.why.map((w) => pill(w, 'warn')).join('')}</p>
        <p class="small mt8 mb0">${it.text}</p>
      </div>
      <button class="btn ghost small">Revise</button>
    </div>
    <details class="mt12"><summary class="small" style="cursor:pointer;font-weight:600">Show answers and check yourself</summary>
      <div class="mt8">
        ${it.note ? `<p class="small mb0"><strong>My doubt:</strong> ${it.note}</p>` : ''}
        ${it.answers.map((a) => `<p class="small mb0 note good" style="margin-top:8px"><strong>Answer:</strong> ${a}</p>`).join('')}
        ${it.words.length ? `<p class="small mt8 mb0"><strong>My words:</strong> ${it.words.map((w) => `${w.term} = ${w.meaning}`).join('; ')}</p>` : ''}
        ${it.videos.map((v) => `<div class="note mt8"><a href="#" style="color:var(--accent);font-weight:600">${v.title}</a> <span class="small muted">· watch ${v.range}</span><p class="small mb0">${v.solution}</p></div>`).join('')}
      </div>
    </details>`)).join('');

  return filters + items;
}

function renderPanic() {
  const hero = card('', `<h2 style="margin:0">Blanked out? You still know this. Start here.</h2><p class="small muted">Work down the page. Each step is small. Stop as soon as the answer comes back.</p>`);

  const breath = card('1. Breathe for 15 seconds', `
    <div class="breath-wrap">
      <div class="breath"><div class="puff" id="puff"></div><span class="count" id="count">15</span></div>
      <p class="small" style="text-align:center;min-height:22px">Two slow sighs. Breathe in, a second sip in, then a long breath out.</p>
      <button class="btn" id="breath-btn">Start 15 seconds</button>
    </div>`);

  const hooks = card('2. Your own hooks', `<ul class="list">${DB.panic.breadcrumbs.map((b) => `<li><p class="display" style="font-size:20px;margin:0">${b.skeleton}</p><p class="small mb0">${b.hook}</p><p class="tiny muted mb0">From your question: ${b.question}</p></li>`).join('')}</ul>`);

  const anchor = card('3. One easy thing to say', `<p class="mb0">${DB.panic.anchor}</p>`);
  const pad = card('4. Margin scratchpad', `<p class="small muted">Dump keywords, formulas, anything. Do not make it neat. It is saved on this device.</p><textarea class="mt8" rows="4" placeholder="light → water split → protons → ATP…"></textarea>`);
  const hints = card('5. Still stuck? Take a hint', `<div class="row small mt0" style="gap:6px"><label>This question is worth <input type="number" value="5" style="width:70px" /> marks</label></div><div class="mt12">${hintLadder(DB.panic.marks)}</div><p class="tiny muted mt12">Each hint costs marks, shown before you open it. Opening a hint you already unlocked is free.</p>`);

  return hero + breath + hooks + anchor + pad + hints;
}

/* ---------------- Calendar ---------------- */
function audienceVisible(e) {
  if (state.role === 'teacher') return e.audience === 'teacher' || e.audience === 'both';
  return e.audience === 'student' || e.audience === 'both';
}

function learningPathEvents() {
  return DB.weakAreas.schedule.filter((s) => s.visible).map((s) => ({
    date: s.date,
    subject: s.subject,
    topic: s.topic,
    passage: s.target === 'Biology 11A (collective)' ? 'Class learning path' : 'Personal learning path',
    activity: 'Learning path',
    minutes: 20,
    status: 'planned',
    audience: 'both',
    source: 'teacher',
    target: s.target,
  }));
}

function subjectColor(name) {
  const s = DB.subjects.find((x) => x.name === name);
  return s ? s.color : '#64748b';
}

function eventVerb(e) {
  if (e.status === 'planned') return 'Planned';
  return state.role === 'teacher' ? 'Taught' : 'Learnt';
}

function eventsOn(iso) {
  const base = DB.calendar.events.filter((e) => e.date === iso && audienceVisible(e));
  const lp = learningPathEvents().filter((e) => e.date === iso && audienceVisible(e));
  return base.concat(lp);
}

function fmtShort(iso) {
  const t = new Date(iso + 'T00:00:00');
  return `${DOW_SHORT[t.getDay()]} ${t.getDate()} ${MONTH_NAMES[t.getMonth()].slice(0, 3)}`;
}

function renderCalendar() {
  const c = DB.calendar;
  const y = c.year, m = c.month;
  const startCol = (new Date(y, m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();

  const dow = DOW_MON.map((d) => `<div class="cal-dow">${d}</div>`).join('');
  let cells = '';
  for (let i = 0; i < startCol; i++) cells += '<button class="cal-day empty" tabindex="-1" aria-hidden="true"></button>';
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = isoDate(y, m, d);
    const evs = eventsOn(iso);
    const dots = evs.slice(0, 4).map((e) => `<span class="cdot" style="background:${subjectColor(e.subject)}" title="${e.subject}: ${e.topic}"></span>`).join('');
    const more = evs.length > 4 ? `<span class="cmore">+${evs.length - 4}</span>` : '';
    const cls = ['cal-day'];
    if (iso === c.today) cls.push('today');
    if (iso === state.calDay) cls.push('selected');
    cells += `<button class="${cls.join(' ')}" data-calday="${iso}" aria-label="${evs.length} items on ${iso}">
      <span class="dnum">${d}</span><span class="cdots">${dots}${more}</span>
    </button>`;
  }

  const grid = `<div class="cal-head">
      <button class="btn ghost small" aria-label="Previous month">‹</button>
      <h2 class="display" style="font-size:22px">${MONTH_NAMES[m]} ${y}</h2>
      <div class="row" style="gap:6px"><button class="btn ghost small" data-today="1">Today</button><button class="btn ghost small" aria-label="Next month">›</button></div>
    </div>
    <div class="legend">${DB.subjects.map((s) => `<span class="key"><span class="sdot" style="background:${s.color}"></span>${s.name}</span>`).join('')}</div>
    <div class="cal-grid">${dow}${cells}</div>`;

  const gridCard = card(state.role === 'teacher' ? 'What you taught, day by day' : 'What you learnt, day by day', grid);

  const dayEvents = eventsOn(state.calDay).slice().sort((a, b) => a.subject.localeCompare(b.subject));
  const dt = new Date(state.calDay + 'T00:00:00');
  const heading = `${DOW_SHORT[dt.getDay()]}, ${dt.getDate()} ${MONTH_NAMES[dt.getMonth()]}`;
  const detailRows = dayEvents.length
    ? `<ul class="list">${dayEvents.map((e) => `<li class="row between" style="align-items:flex-start">
        <div>
          <p class="row mb0" style="gap:6px"><span class="sdot" style="background:${subjectColor(e.subject)}"></span><strong>${e.topic}</strong> <span class="muted">— ${e.passage}</span></p>
          <p class="small muted mb0">${e.subject} · ${e.source === 'teacher' ? 'Teacher scheduled' : eventVerb(e)} · ${e.activity}${e.target ? ' · for ' + e.target : ''}${e.minutes ? ' · ' + e.minutes + ' min' : ''}${e.score ? ' · score ' + pct(e.score) : ''}</p>
        </div>
        <div class="row" style="gap:6px">${e.source === 'teacher' ? pill('Learning path', 'good') : ''}${pill(e.status === 'planned' ? 'Planned' : 'Done', e.status === 'planned' ? 'warn' : 'good')}</div>
      </li>`).join('')}</ul>`
    : `<p class="small muted mb0">Nothing ${state.role === 'teacher' ? 'taught' : 'learnt'} on this day.</p>`;
  const detail = card(heading, detailRows);

  const monthKey = isoDate(y, m, 1).slice(0, 7);
  const counts = {};
  DB.calendar.events.filter(audienceVisible).forEach((e) => {
    if (e.date.slice(0, 7) === monthKey) counts[e.subject] = (counts[e.subject] || 0) + 1;
  });
  const summary = card('This month by subject', `<div class="grid g2">${DB.subjects.map((s) => `<div class="hist-subj"><p class="row between mb0" style="gap:8px"><span class="row" style="gap:6px"><span class="sdot" style="background:${s.color}"></span><strong>${s.name}</strong></span><span class="small muted">${counts[s.name] || 0} sessions</span></p></div>`).join('')}</div>`);

  return gridCard + detail + summary;
}

/* ---------------- Study plan and reminders ---------------- */
function renderPlan() {
  const pending = DB.plan.items.filter((r) => !r.done);
  const next = pending.find((r) => r.alarm) || pending[0];
  const nextCard = next
    ? card('Next reminder', `<p class="mb0"><strong>${next.topic}</strong> <span class="muted">— ${next.passage}</span></p>
        <p class="small mb0">${next.subject} · ${next.when} at ${next.time} · ${next.repeat}</p>
        <p class="row mt8" style="gap:6px">${next.alarm ? pill('Alarm on', 'good') : pill('Alarm off', 'warn')}<span class="small muted">${next.note || 'Reminder to read this topic.'}</span></p>`)
    : card('Next reminder', '<p class="small muted mb0">All caught up. Add a reminder below to plan your next reading.</p>');

  const rows = DB.plan.items.map((r) => `<li class="row between" style="align-items:flex-start;${r.done ? 'opacity:.55' : ''}">
      <div style="min-width:0">
        <p class="row mb0" style="gap:6px"><span class="sdot" style="background:${subjectColor(r.subject)}"></span><strong style="${r.done ? 'text-decoration:line-through' : ''}">${r.topic}</strong> <span class="muted">— ${r.passage}</span></p>
        <p class="small muted mb0">${r.subject} · ${r.when} at ${r.time} · ${r.repeat}${r.note ? ' · ' + r.note : ''}</p>
      </div>
      <div class="row" style="gap:14px;flex:none">
        <label class="switch" title="Alarm for this reminder"><input type="checkbox" data-alarm="${r.id}" ${r.alarm ? 'checked' : ''} /><span class="track"></span><span class="small">Alarm</span></label>
        <button class="btn ghost small" data-done="${r.id}">${r.done ? 'Undo' : 'Mark done'}</button>
      </div>
    </li>`).join('');
  const list = card('Your study plan', `<p class="small muted">Reminders to read a topic. If notifications are allowed, an alarm rings at this time.</p><ul class="list mt12">${rows}</ul>`);

  const subjects = DB.subjects.map((s) => `<option>${s.name}</option>`).join('');
  const topics = DB.subjects.reduce((a, s) => a.concat(s.topics), []).map((t) => `<option>${t}</option>`).join('');
  const form = card('Set a reminder', `
    <p class="small muted">Pick the subject and topic, then choose when you want to be reminded to read it.</p>
    <div class="grid g2 mt12">
      <label class="field"><span>Subject</span><select>${subjects}</select></label>
      <label class="field"><span>Topic</span><select>${topics}</select></label>
      <label class="field"><span>Day</span><select><option>Today</option><option>Tomorrow</option><option>Pick a date…</option></select></label>
      <label class="field"><span>Time</span><input type="time" value="19:00" /></label>
      <label class="field"><span>Repeat</span><select><option>Once</option><option>Daily</option><option>Weekly</option><option>Bi-weekly</option></select></label>
      <label class="field"><span>Alarm</span><select><option>On</option><option>Off</option></select></label>
    </div>
    <label class="field"><span>Note (optional)</span><input type="text" placeholder="What to focus on" /></label>
    <div class="row"><button class="btn" disabled>Save reminder</button><span class="small muted">Static demo — buttons are inert.</span></div>`);

  const alarmCount = DB.plan.items.filter((r) => r.alarm && !r.done).length;
  const alarms = card('Alarms', `<p class="small mb0">Alarms are on for ${alarmCount} reminder${alarmCount === 1 ? '' : 's'}. When one is due the app can send a notification and show it here.</p>
    <div class="note mt8"><p class="small mb0"><strong>Static demo:</strong> toggling only changes this mock plan — no real notification is scheduled.</p></div>`);

  return nextCard + list + form + alarms;
}

/* ---------------- History ---------------- */
function histRangeStart(range) {
  const days = range === 'weekly' ? 7 : range === 'biweekly' ? 14 : range === 'monthly' ? 30 : 3650;
  const t = new Date(DB.calendar.today + 'T00:00:00');
  t.setDate(t.getDate() - days + 1);
  return isoDate(t.getFullYear(), t.getMonth(), t.getDate());
}

function renderHistory() {
  const start = histRangeStart(state.histRange);
  let rows = DB.history.filter((h) => h.date >= start && h.date <= DB.calendar.today);
  if (state.histSubject !== 'all') rows = rows.filter((h) => h.subject === state.histSubject);
  rows = rows.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const rangeTabs = `<div class="tabs">${[['weekly', 'Weekly'], ['biweekly', 'Bi-weekly'], ['monthly', 'Monthly'], ['all', 'All']].map(([v, l]) => `<button data-range="${v}" class="${state.histRange === v ? 'active' : ''}">${l}</button>`).join('')}</div>`;
  const since = state.histRange === 'all' ? '' : ` since ${fmtShort(start)}`;
  const filters = card('History', `
    <div class="row between mt0" style="align-items:flex-start;gap:16px">
      <div>${rangeTabs}<p class="small muted mt8 mb0">Showing ${rows.length} session${rows.length === 1 ? '' : 's'}${since}, up to today (${fmtShort(DB.calendar.today)}).</p></div>
      <label class="field" style="margin:0"><span>Subject</span>
        <select data-histsubject>
          <option value="all"${state.histSubject === 'all' ? ' selected' : ''}>All subjects</option>
          ${DB.subjects.map((s) => `<option value="${s.name}"${state.histSubject === s.name ? ' selected' : ''}>${s.name}</option>`).join('')}
        </select>
      </label>
    </div>`);

  const bySubj = {};
  rows.forEach((h) => { const b = bySubj[h.subject] || (bySubj[h.subject] = { n: 0, min: 0 }); b.n += 1; b.min += h.minutes; });
  const totalMin = rows.reduce((a, h) => a + h.minutes, 0);
  const subjCards = DB.subjects.filter((s) => bySubj[s.name]).map((s) => {
    const b = bySubj[s.name];
    return `<div class="hist-subj"><p class="row between mb0" style="gap:8px"><span class="row" style="gap:6px"><span class="sdot" style="background:${s.color}"></span><strong>${s.name}</strong></span><span class="small muted">${b.n} sessions · ${b.min} min</span></p>${bar(totalMin ? b.min / totalMin : 0)}</div>`;
  }).join('');
  const summary = card('Learnt by subject', `<div class="grid g2">${subjCards || '<p class="small muted mb0">No sessions in this range.</p>'}</div>`);

  const groups = DB.subjects.map((s) => ({ s, items: rows.filter((h) => h.subject === s.name) })).filter((g) => g.items.length);
  const log = groups.length
    ? groups.map(({ s, items }) => `<section class="mt12"><h3 class="row" style="gap:6px;margin:8px 0 0"><span class="sdot" style="background:${s.color}"></span>${s.name}</h3>
        <ul class="list">${items.map((h) => `<li class="row between" style="align-items:flex-start">
          <div><p class="mb0"><strong>${h.topic}</strong> <span class="muted">— ${h.passage}</span></p>
          <p class="small muted mb0">${fmtShort(h.date)} · ${h.activity} · ${h.minutes} min${h.score != null ? ' · score ' + pct(h.score) : ''}</p></div>
          ${pill(h.activity)}${h.score != null ? pill(pct(h.score), h.score >= 0.6 ? 'good' : 'warn') : ''}
        </li>`).join('')}</ul></section>`).join('')
    : '<p class="small muted mb0">Nothing logged in this range.</p>';
  const logCard = card('Past topics', log);

  return filters + summary + logCard;
}

/* ---------------- Remember it: hierarchy + memory aids ---------------- */
function renderMemory() {
  const concept = DB.memory.concepts.find((c) => c.id === state.memConcept) || DB.memory.concepts[0];

  const selectCard = card('Remember it', `
    <p class="small muted">Break the concept into a hierarchy, fill the missing steps, then use the memory aids to lock it in.</p>
    <label class="field" style="margin:12px 0 0"><span>Concept</span>
      <select data-memconcept>${DB.memory.concepts.map((c) => `<option value="${c.id}"${c.id === state.memConcept ? ' selected' : ''}>${c.topic}</option>`).join('')}</select>
    </label>
    <p class="tiny muted mb0">${concept.subject}</p>`);

  const byParent = {};
  concept.hierarchy.forEach((n) => { (byParent[n.parent] = byParent[n.parent] || []).push(n); });

  function branch(parentId) {
    return `<ul>${(byParent[parentId] || []).map((n) => {
      let inner;
      if (n.blank && !state.memReveal) {
        const chosen = state.memFill[n.id];
        const correct = chosen === n.label;
        inner = `<span class="node-tag">Fill</span><select data-fill="${n.id}" class="node-select"><option value="">Choose…</option>${concept.blankOptions.map((o) => `<option${o === chosen ? ' selected' : ''}>${o}</option>`).join('')}</select>${chosen ? (correct ? pill('Correct', 'good') : pill('Try again', 'warn')) : ''}`;
      } else {
        inner = `<span class="node-label">${n.label}</span>${n.blank ? ' ' + pill('was blank', 'good') : ''}`;
      }
      const kids = (byParent[n.id] || []).length ? branch(n.id) : '';
      return `<li><div class="node${n.blank ? ' blank' : ''}">${inner}</div>${kids}</li>`;
    }).join('')}</ul>`;
  }

  const filled = Object.keys(state.memFill).filter((id) => {
    const n = concept.hierarchy.find((x) => x.id === id);
    return n && state.memFill[id] === n.label;
  }).length;
  const blanks = concept.hierarchy.filter((n) => n.blank).length;

  const tree = card('Hierarchical flowchart — fill the blanks', `
    <div class="row between mt0"><p class="small muted mb0">The concept as a tree of boxes. Fill the hidden boxes.</p><span class="small">${filled} / ${blanks} correct</span></div>
    <div class="tree-wrap"><div class="tree">${branch(null)}</div></div>
    <div class="row mt12"><button class="btn ghost small" data-memreset="1">Reset blanks</button><button class="btn small" data-memreveal="1">Show answers</button></div>`);

  const mnemonic = card(concept.mnemonic.title, `<p class="display" style="font-size:20px;margin:0">${concept.mnemonic.text}</p><p class="small muted mt8 mb0">${concept.mnemonic.how}</p>`);
  const slogan = card(concept.slogan.title, `<p class="display" style="font-size:20px;margin:0">${concept.slogan.text}</p>`);
  const mini = card(concept.ultraMini.title, `<ul class="small" style="margin:0;padding-left:20px">${concept.ultraMini.items.map((x) => `<li>${x}</li>`).join('')}</ul>`);

  const flow = card(concept.flow.title, `<div class="flowline">${concept.flow.steps.map((s, i) => `<span class="flowstep">${s}</span>${i < concept.flow.steps.length - 1 ? '<span class="flowarrow">→</span>' : ''}`).join('')}</div>`);

  const cause = card(concept.cause.title, `<div class="table-wrap"><table><thead><tr><th>Cause</th><th>Effect</th></tr></thead><tbody>${concept.cause.rows.map((r) => `<tr><td><strong>${r.cause}</strong></td><td>${r.effect}</td></tr>`).join('')}</tbody></table></div>`);

  const io = card(concept.io.title, `<div class="grid g3">
    <div class="note"><p class="tiny muted mb0">Input</p><ul class="small" style="margin:6px 0 0;padding-left:18px">${concept.io.input.map((x) => `<li>${x}</li>`).join('')}</ul></div>
    <div class="note" style="background:var(--accent-soft);border-color:rgba(15,118,110,.35)"><p class="tiny mb0" style="color:var(--accent-deep)">Process</p><ul class="small" style="margin:6px 0 0;padding-left:18px">${concept.io.process.map((x) => `<li>${x}</li>`).join('')}</ul></div>
    <div class="note"><p class="tiny muted mb0">Output</p><ul class="small" style="margin:6px 0 0;padding-left:18px">${concept.io.output.map((x) => `<li>${x}</li>`).join('')}</ul></div>
  </div>`);

  return selectCard + tree + mnemonic + slogan + mini + flow + cause + io;
}

/* ---------------- teacher: weak areas & learning path ---------------- */
function renderWeakAreas() {
  const w = DB.weakAreas;
  const collective = card('Class weak areas (collective)', `
    <p class="small muted">Based on quiz answers, practice scores, hints, and doubts across the class. Use this to plan a group fix.</p>
    <div class="table-wrap mt12"><table><thead><tr><th>Topic</th><th>Subject / chapter</th><th>Students struggling</th><th>Class avg</th><th>Evidence</th><th>Priority</th></tr></thead><tbody>
      ${w.collective.map((r) => `<tr>
        <td><strong>${r.topic}</strong></td>
        <td class="small muted">${r.subject} · ${r.chapter}</td>
        <td>${r.students} / ${r.total}</td>
        <td>${pill(pct(r.avg), r.avg < 0.5 ? 'bad' : 'warn')}</td>
        <td class="small">${r.evidence}</td>
        <td>${pill(r.priority, r.priority === 'High' ? 'bad' : 'warn')}</td>
      </tr>`).join('')}
    </tbody></table></div>`);

  const stu = w.individuals.find((s) => s.id === state.waStudent) || w.individuals[0];
  const individuals = card('Individual weak areas', `
    <div class="row mt0"><label class="field" style="margin:0"><span>Student</span>
      <select data-wastudent>${w.individuals.map((s) => `<option value="${s.id}"${s.id === stu.id ? ' selected' : ''}>${s.name}</option>`).join('')}</select>
    </label></div>
    <p class="small muted mt8">Personal weak topics for <strong>${stu.name}</strong>.</p>
    <ul class="list mt8">${stu.weak.map((x) => `<li class="row between" style="align-items:flex-start">
      <div><p class="mb0"><strong>${x.topic}</strong> <span class="muted">· ${x.chapter}</span></p><p class="small muted mb0">${x.subject} · ${x.note}</p></div>
      ${pill(pct(x.avg), x.avg < 0.5 ? 'bad' : 'warn')}
    </li>`).join('')}</ul>`);

  const gen = w.generated[state.waGenerated] || w.generated.collective;
  const genOptions = [['collective', 'Class (collective): Proton gradient & ATP synthase']]
    .concat(w.individuals.map((s) => [s.id, `${s.name} (individual): ${s.weak[0].topic}`]));
  const generator = card('Create comprehensive content (AI)', `
    <p class="small muted">Pick a weak area and generate a clear, comprehensive lesson for the student(s). The content is based on the selected weak topic.</p>
    <div class="row mt12" style="align-items:flex-end">
      <label class="field" style="margin:0;min-width:280px"><span>Weak area to cover</span>
        <select data-wagen>${genOptions.map(([v, l]) => `<option value="${v}"${v === state.waGenerated ? ' selected' : ''}>${l}</option>`).join('')}</select>
      </label>
      <button class="btn" data-gencontent="1">Generate content</button>
    </div>
    ${state.waMsg ? `<p class="small mt8" style="color:var(--accent-deep)">${state.waMsg}</p>` : ''}
    <div class="note mt12" style="background:#fff">
      <p class="row" style="gap:8px;margin-top:0">${pill('Generated', 'good')} <strong>${gen.title}</strong></p>
      <p class="small muted mb0">For: ${gen.for}</p>
      ${gen.blocks.map((b) => `<div class="mt12"><p class="mb0"><strong>${b.heading}</strong></p><p class="small mb0" style="margin-top:4px">${b.text}</p></div>`).join('')}
    </div>
    <p class="tiny muted mt12">Static demo: content is pre-written mock output (no real model call).</p>`);

  const schedule = card('Schedule in learning path', `
    <p class="small muted">Add the generated content to the calendar. Scheduled items appear on the student’s calendar and Today plan.</p>
    <div class="grid g2 mt12">
      <label class="field"><span>Assign to</span><select><option>Biology 11A (whole class)</option>${w.individuals.map((s) => `<option>${s.name}</option>`).join('')}</select></label>
      <label class="field"><span>Topic</span><input type="text" value="${gen.title}" /></label>
      <label class="field"><span>Date</span><input type="date" value="2026-12-11" /></label>
      <label class="field"><span>Time</span><input type="time" value="16:00" /></label>
    </div>
    <div class="row"><button class="btn" data-schedulelp="1">Add to calendar</button><span class="small muted">Adds a mock item to the learning path below.</span></div>`);

  const path = card('Learning path (scheduled)', `
    <ul class="list">${w.schedule.map((s) => `<li class="row between" style="align-items:flex-start">
      <div>
        <p class="row mb0" style="gap:6px"><span class="sdot" style="background:${subjectColor(s.subject)}"></span><strong>${s.topic}</strong></p>
        <p class="small muted mb0">${s.subject} · For: ${s.target} · ${fmtShort(s.date)} at ${s.time}</p>
      </div>
      <div class="row" style="gap:6px">${pill(s.status, 'good')}${s.visible ? pill('Visible to student', 'good') : pill('Hidden') }</div>
    </li>`).join('')}</ul>
    <p class="tiny muted mt12">These appear on the student’s Calendar and Today page.</p>`);

  return collective + individuals + generator + schedule + path;
}

/* ---------------- teacher ---------------- */
function renderClasses() {
  const list = card('Your classes', `<div class="row mt0"><input type="text" placeholder="New class name, e.g. Biology 11A" style="max-width:320px" /><button class="btn">Create class</button></div>
    <ul class="row mt12" style="list-style:none;padding:0">
      <li><div class="note good" style="min-width:180px"><strong>Biology 11A</strong><br><span class="small muted">18 students · 3 passages</span></div></li>
      <li><div class="note" style="min-width:180px"><strong>Biology 11B</strong><br><span class="small muted">16 students · 2 passages</span></div></li>
    </ul>`);

  const detail = card('Biology 11A', `<p class="small muted">Students join with this code:</p><p class="row mt0"><span class="kbd" style="font-size:22px;letter-spacing:6px;padding:6px 12px">BIO11A</span><button class="btn ghost small">Copy</button></p>`);

  const penalties = card('Hint penalties', `
    <p class="small muted">How much of a question’s marks a student loses in total once they open each hint. Students see the cost before they open it.</p>
    <div class="grid g5 mt12">
      ${[5, 15, 25, 40].map((v, i) => `<label class="field"><span class="small">Hint ${i + 1} (%)</span><input type="number" value="${v}" /></label>`).join('')}
      <label class="field"><span class="small">Marks floor (%)</span><input type="number" value="20" /></label>
    </div>
    <p class="small mt12">A student who opens hints 1–4 keeps 95%, 85%, 75%, 60% of the marks. They never drop below 20%.</p>
    <div class="row mt12"><button class="btn">Save penalties</button><button class="btn ghost">Reset to defaults</button></div>`);

  const settings = card('Quizzes, streaks and camera', `
    <p class="small"><strong>Quiz schedule.</strong> First quiz comes <input type="number" value="3" style="width:60px" /> days after a student’s questions are accepted (day 4).</p>
    <div class="grid g4 mt8">
      <label class="field"><span class="small">Chapter/section title</span><input type="number" value="1" /></label>
      <label class="field"><span class="small">Put in order</span><input type="number" value="1" /></label>
      <label class="field"><span class="small">Objective</span><input type="number" value="4" /></label>
      <label class="field"><span class="small">Written</span><input type="number" value="2" /></label>
    </div>
    <label class="row mt12" style="align-items:flex-start;gap:8px"><input type="checkbox" checked style="margin-top:3px" /><span class="small"><strong>Lower confidence when a streak breaks.</strong> After missed days, confidence on the last finished chapter drops (10 points per missed day, up to 30) until they revise.</span></label>
    <label class="row mt8" style="align-items:flex-start;gap:8px"><input type="checkbox" style="margin-top:3px" /><span class="small"><strong>Camera check on quizzes.</strong> Students are asked for consent and can decline. Checks run in the browser, nothing is recorded, and you see counts only.</span></label>
    <div class="row mt12"><button class="btn">Save settings</button></div>`);

  const integrity = card('Quiz integrity notes (for your review)', `
    <p class="tiny muted">Counts only. No video or images exist. These notes are not proof of anything and nothing is marked down automatically.</p>
    <div class="table-wrap mt8"><table><thead><tr><th>Student</th><th>Quiz</th><th>Left tab</th><th>Face not in view</th><th>More than one face</th><th>Camera blocked</th><th>No camera</th></tr></thead>
    <tbody>
      <tr><td>Asha Rao</td><td>Photosynthesis quiz</td><td>1</td><td>0</td><td>0</td><td>0</td><td>—</td></tr>
      <tr><td>Ravi Menon</td><td>Photosynthesis quiz</td><td>3</td><td>2</td><td>1</td><td>0</td><td>Declined</td></tr>
    </tbody></table></div>`);

  const assigned = card('Assigned passages', `<ul class="list">${DB.passages.filter((p) => p.classes.length).map((p) => `<li class="row between"><div><p class="mb0"><strong>${p.chapterTitle}</strong> <span class="muted">— ${p.title}</span></p><p class="small muted mb0">14 started · class mastery 61</p></div><button class="btn ghost small">Remove</button></li>`).join('')}</ul>
    <div class="row mt12"><select><option>Choose a passage…</option><option>Photosynthesis — The light reactions</option></select><button class="btn" disabled>Assign</button></div>`);

  const students = card('Students', `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Mastery</th><th>Answers</th><th>Due</th><th>Blind spots</th><th>Hint use</th><th>Last active</th></tr></thead><tbody>
    <tr><td><strong>Asha Rao</strong><br><span class="tiny muted">asha@school.edu</span></td><td>68</td><td>46</td><td>3</td><td>${pill('2', 'warn')}</td><td>level 1.8</td><td>Today</td></tr>
    <tr><td><strong>Ravi Menon</strong><br><span class="tiny muted">ravi@school.edu</span></td><td>54</td><td>31</td><td>1</td><td>${pill('4', 'warn')}</td><td>level 2.6</td><td>Yesterday</td></tr>
    <tr><td><strong>Meera Shah</strong><br><span class="tiny muted">meera@school.edu</span></td><td>81</td><td>58</td><td>0</td><td>0</td><td>level 1.1</td><td>Today</td></tr>
  </tbody></table></div><p class="tiny muted mt12">You see progress numbers only, never a student’s answers or questions.</p>`);

  return list + detail + penalties + settings + integrity + assigned + students;
}

function renderDoubts() {
  const intro = card('Student doubts', `<p class="small muted">You see only doubts students chose to share. “Flagged by” counts everyone who marked the paragraph as confusing, without names. Mark a paragraph important to push it up students’ last-minute lists.</p>`);
  const items = [
    { student: 'Asha Rao', chapter: 'Photosynthesis', passage: 'The light reactions', date: 'Today', status: 'open', flagged: 3, important: true, text: DB.read.paragraphs[0].text, note: 'I do not understand why splitting water releases oxygen.', replies: [{ who: 'Asha', body: 'Is the oxygen from water or CO2?', teacher: false, shared: false }, { who: 'You', body: 'Great question. The O2 comes from water, not CO2 — photolysis splits H2O into electrons, protons and O2.', teacher: true, shared: true }] },
    { student: 'Ravi Menon', chapter: 'Cellular respiration', passage: 'Glycolysis', date: 'Yesterday', status: 'open', flagged: 2, important: false, text: 'Glycolysis splits one glucose into two pyruvate molecules, producing a small amount of ATP and NADH.', note: 'Why is glycolysis called anaerobic?', replies: [] },
  ];
  const cards = items.map((d) => card('', `
    <p class="row small muted" style="gap:8px;margin-top:0">${d.student} · ${d.chapter} · ${d.passage} · ${d.date} ${pill(d.status, d.status === 'open' ? 'warn' : 'good')} ${pill(d.flagged + ' flagged')} ${d.important ? pill('important', 'warn') : ''}</p>
    <p class="small note" style="margin:8px 0">${d.text}</p>
    ${d.note ? `<p class="small"><strong>Their doubt:</strong> ${d.note}</p>` : ''}
    ${d.replies.map((r) => `<p class="small" style="background:${r.teacher ? 'var(--accent-soft)' : '#fff'};border:1px solid var(--line);border-radius:8px;padding:8px"><strong>${r.who}:</strong> ${r.body} ${r.shared ? pill('shared with class', 'good') : ''}</p>`).join('')}
    <textarea class="mt8" rows="2" placeholder="Write a reply"></textarea>
    <div class="row mt8 small"><label class="row" style="gap:6px"><input type="checkbox" /> Share this answer with the class (without the student’s name)</label><button class="btn small">Send reply</button><button class="btn ghost small">Mark resolved</button><button class="btn ghost small">${d.important ? 'Unmark paragraph important' : 'Mark paragraph important'}</button></div>`)).join('');
  return intro + cards;
}

function renderVideos() {
  const add = card('Add a video or link', `<p class="small muted">Only the link is stored. Every link needs a written solution so students can learn from the text even without the video.</p>
    <div class="grid g2 mt12"><input type="text" placeholder="https://…" /><input type="text" placeholder="Title" /></div>
    <textarea class="mt8" rows="3" placeholder="Written solution (what the video shows, in words)"></textarea>
    <div class="row mt8"><button class="btn">Add link</button></div>`);

  const list = card('Links for this passage', `<ul class="list">
    <li><p class="row mb0" style="gap:8px"><a href="#" style="color:var(--accent);font-weight:600">Light reactions in 4 minutes</a><span class="small muted">0:30–4:10</span>${pill('light')}${pill('approved', 'good')}<span class="tiny muted">by Mr. Verma</span></p><p class="small mt8 mb0">Light excites chlorophyll → electrons move down the chain → water splits → protons build up → ATP and NADPH are made.</p></li>
    <li><p class="row mb0" style="gap:8px"><a href="#" style="color:var(--accent);font-weight:600">ATP synthase animation</a><span class="small muted">0:00–2:45</span>${pill('thylakoid')}${pill('approved', 'good')}<span class="tiny muted">by Asha Rao</span></p><p class="small mt8 mb0">Protons flow back through ATP synthase, spinning it like a turbine to join ADP and phosphate into ATP.</p></li>
    <li><p class="row mb0" style="gap:8px"><a href="#" style="color:var(--accent);font-weight:600">Calvin cycle song</a>${pill('pending', 'warn')}<span class="tiny muted">by Ravi Menon</span></p><div class="row mt8"><button class="btn small">Approve</button><button class="btn ghost small">Reject</button><button class="btn ghost small">Delete</button></div></li>
  </ul>`);

  return add + list;
}

/* ---------------- admin ---------------- */
function renderAdmin() {
  const totals = card('Overview', `<div class="grid g4">
    ${[['Students', 142], ['Teachers', 9], ['Classes', 14], ['Passages', 37]].map(([l, v]) => `<div><p class="label muted">${l}</p><p style="font-family:var(--font-display);font-size:36px;line-height:1;margin:4px 0">${v}</p></div>`).join('')}
  </div>`);

  const students = card('Students (5 of 142)', `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Classes</th><th>Mastery</th><th>Answers</th><th>Streak</th><th>Last active</th></tr></thead><tbody>
    <tr><td><strong>Asha Rao</strong><br><span class="tiny muted">asha@school.edu</span></td><td>Biology 11A</td><td>68</td><td>46</td><td>12</td><td>Today</td></tr>
    <tr><td><strong>Ravi Menon</strong><br><span class="tiny muted">ravi@school.edu</span></td><td>Biology 11A</td><td>54</td><td>31</td><td>5</td><td>Yesterday</td></tr>
    <tr><td><strong>Meera Shah</strong><br><span class="tiny muted">meera@school.edu</span></td><td>Biology 11A, 11B</td><td>81</td><td>58</td><td>20</td><td>Today</td></tr>
    <tr><td><strong>Karan Das</strong> ${pill('off', 'bad')}<br><span class="tiny muted">karan@school.edu</span></td><td>—</td><td>—</td><td>0</td><td>0</td><td>—</td></tr>
  </tbody></table></div>`);

  const passages = card('Passages (37)', `<div class="table-wrap"><table><thead><tr><th>Passage</th><th>Subject</th><th>Owner</th><th>Ideas</th><th>Started</th><th>Avg mastery</th></tr></thead><tbody>
    <tr><td><strong>Photosynthesis</strong><br><span class="tiny muted">The light reactions</span></td><td>Biology 11</td><td>Mr. Verma</td><td>9</td><td>31</td><td>64</td></tr>
    <tr><td><strong>Cellular respiration</strong><br><span class="tiny muted">Glycolysis</span></td><td>Biology 11</td><td>Mr. Verma</td><td>7</td><td>22</td><td>57</td></tr>
    <tr><td><strong>Cell structure</strong><br><span class="tiny muted">Mitochondria</span></td><td>Biology 11</td><td>Asha Rao</td><td>6</td><td>9</td><td>61</td></tr>
  </tbody></table></div>`);

  const users = card('Users', `<div class="row mt0"><select><option>All roles</option><option>Students</option><option>Teachers</option><option>Admins</option></select><input type="text" placeholder="Search name or email" /></div>
    <div class="table-wrap mt12"><table><thead><tr><th>Name</th><th>Role</th><th>Joined</th><th></th></tr></thead><tbody>
      <tr><td><strong>Asha Rao</strong><br><span class="tiny muted">asha@school.edu</span></td><td><select><option>Student</option><option>Teacher</option><option>Admin</option></select></td><td>12 Jan 2026</td><td style="text-align:right"><span class="small" style="color:#b91c1c">Turn off</span></td></tr>
      <tr><td><strong>Mr. Dev Verma</strong><br><span class="tiny muted">dev@school.edu</span></td><td><select><option>Teacher</option><option>Admin</option><option>Student</option></select></td><td>03 Jan 2026</td><td style="text-align:right"><span class="small" style="color:#b91c1c">Turn off</span></td></tr>
      <tr><td><strong>Karan Das</strong> ${pill('turned off', 'bad')}<br><span class="tiny muted">karan@school.edu</span></td><td><select><option>Student</option></select></td><td>20 Feb 2026</td><td style="text-align:right"><span class="small" style="color:var(--accent)">Turn on</span></td></tr>
    </tbody></table></div><p class="tiny muted mt12">You cannot change your own account here. Turning an account off signs it out immediately.</p>`);

  const settings = card('School-wide settings', `
    <label class="row" style="align-items:flex-start;gap:8px"><input type="checkbox" checked style="margin-top:3px" /><span class="small"><strong>Allow camera checks on quizzes.</strong> Teachers can then switch them on per class. Checks run in the student’s browser; nothing is recorded or uploaded.</span></label>
    <label class="row mt12" style="gap:8px">Default days from learning to the first quiz <input type="number" value="3" style="width:70px" /></label>
    <p class="small mt12"><strong>Default hint penalties (for passages students add themselves)</strong></p>
    <div class="grid g5 mt8">${[5, 15, 25, 40].map((v, i) => `<label class="field"><span class="small">Hint ${i + 1} (%)</span><input type="number" value="${v}" /></label>`).join('')}<label class="field"><span class="small">Marks floor (%)</span><input type="number" value="20" /></label></div>
    <div class="row mt12"><button class="btn">Save settings</button></div>`);

  const audit = card('Activity log', `<ul class="list">
    <li><strong>Priya Nair</strong> changed user role <span class="small muted">· 07 Dec 2026, 09:14</span></li>
    <li><strong>Mr. Dev Verma</strong> approved resource <span class="small muted">· 06 Dec 2026, 16:40</span></li>
    <li><strong>System</strong> streak penalty applied <span class="small muted">· 06 Dec 2026, 00:05</span></li>
  </ul>`);

  const tabs = card('Administration', `<div class="tabs"><button class="active">Overview</button><button>Users</button><button>Settings</button><button>Activity log</button></div>`);

  return tabs + totals + students + passages + users + settings + audit;
}

/* =====================================================================
   Render router + shell
   ===================================================================== */
const RENDER = {
  today: renderToday, library: renderLibrary, read: renderRead, dictionary: renderDictionary,
  author: renderAuthor, practice: renderPractice, bank: renderBank, quiz: renderQuiz,
  games: renderGames, dots: renderDots, rebuild: renderRebuild, mastery: renderMastery,
  lastminute: renderLastMinute, panic: renderPanic, classes: renderClasses, doubts: renderDoubts,
  videos: renderVideos, admin: renderAdmin, calendar: renderCalendar, plan: renderPlan, history: renderHistory,
  weak: renderWeakAreas, memory: renderMemory,
};

function allTabs(role) {
  return GROUPS[role].reduce((acc, g) => acc.concat(g.tabs.map((t) => t.id)), []);
}

function render(scroll) {
  if (!allTabs(state.role).includes(state.tab)) state.tab = GROUPS[state.role][0].tabs[0].id;

  document.getElementById('who-name').textContent = DB.users[state.role].name;
  document.getElementById('who-role').textContent = DB.users[state.role].role;

  document.querySelectorAll('.role-switch button').forEach((b) => {
    b.classList.toggle('active', b.dataset.role === state.role);
  });

  const nav = document.getElementById('nav');
  nav.innerHTML = GROUPS[state.role].map((g) => `
    <div>
      <p class="nav-group-title">${g.title}</p>
      <div class="nav-tabs">
        ${g.tabs.map((t) => `<button data-tab="${t.id}" class="${t.id === state.tab ? 'active' : ''} ${t.id === 'panic' ? 'panic' : ''}">${t.label}</button>`).join('')}
      </div>
    </div>`).join('');

  const picker = document.getElementById('passage-picker');
  const needPassage = PICKER_TABS.includes(state.tab);
  picker.style.display = needPassage ? 'block' : 'none';
  const select = document.getElementById('passage');
  select.innerHTML = DB.passages.map((p) => `<option value="${p.id}" ${p.id === state.passageId ? 'selected' : ''}>${p.chapterTitle}${p.title ? ' — ' + p.title : ''}</option>`).join('');
  const sel = DB.passages.find((p) => p.id === state.passageId);
  document.getElementById('passage-meta').textContent = sel ? `${sel.nodeCount} ideas · cycle ${sel.currentCycle} of 4` : '';

  document.getElementById('main').innerHTML = RENDER[state.tab]();

  if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- event wiring ---------- */
document.addEventListener('click', (e) => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) { state.tab = tabBtn.dataset.tab; state.flip = false; render(true); return; }

  const roleBtn = e.target.closest('[data-role]');
  if (roleBtn) { state.role = roleBtn.dataset.role; state.tab = GROUPS[state.role][0].tabs[0].id; render(true); return; }

  const wgBtn = e.target.closest('[data-wg]');
  if (wgBtn) { state.wg = wgBtn.dataset.wg; render(false); return; }

  const flip = e.target.closest('[data-flip]');
  if (flip) { state.flip = !state.flip; render(false); return; }

  const hint = e.target.closest('[data-hint]');
  if (hint) { state.hintLevel = Math.max(state.hintLevel, Number(hint.dataset.hint)); render(false); return; }

  const calDay = e.target.closest('[data-calday]');
  if (calDay) { state.calDay = calDay.dataset.calday; render(false); return; }

  const todayBtn = e.target.closest('[data-today]');
  if (todayBtn) { state.calDay = DB.calendar.today; render(false); return; }

  const range = e.target.closest('[data-range]');
  if (range) { state.histRange = range.dataset.range; render(false); return; }

  const alarm = e.target.closest('[data-alarm]');
  if (alarm) { const it = DB.plan.items.find((r) => r.id === alarm.dataset.alarm); if (it) it.alarm = !it.alarm; render(false); return; }

  const done = e.target.closest('[data-done]');
  if (done) { const it = DB.plan.items.find((r) => r.id === done.dataset.done); if (it) it.done = !it.done; render(false); return; }

  const gen = e.target.closest('[data-gencontent]');
  if (gen) { state.waMsg = 'Content generated for the selected weak area (mock). Review it below, then schedule it.'; render(false); return; }

  const sched = e.target.closest('[data-schedulelp]');
  if (sched) {
    const g = DB.weakAreas.generated[state.waGenerated] || DB.weakAreas.generated.collective;
    const target = state.waGenerated === 'collective' ? 'Biology 11A (collective)' : ((DB.weakAreas.individuals.find((s) => s.id === state.waGenerated) || {}).name || 'Student');
    DB.weakAreas.schedule.unshift({ id: 'lp' + (DB.weakAreas.schedule.length + 1), target, topic: g.title, subject: 'Biology 11', date: '2026-12-11', time: '4:00 pm', status: 'Scheduled', visible: true });
    state.calDay = '2026-12-11';
    state.waMsg = 'Added to the learning path and visible on the student calendar (2026-12-11).';
    render(false); return;
  }

  const memReset = e.target.closest('[data-memreset]');
  if (memReset) { state.memFill = {}; state.memReveal = false; render(false); return; }

  const memReveal = e.target.closest('[data-memreveal]');
  if (memReveal) { state.memReveal = true; render(false); return; }
});

document.getElementById('passage').addEventListener('change', (e) => {
  state.passageId = e.target.value;
  render(false);
});

document.addEventListener('change', (e) => {
  const sel = e.target.closest('[data-histsubject]');
  if (sel) { state.histSubject = sel.value; render(false); }
  const wa = e.target.closest('[data-wastudent]');
  if (wa) { state.waStudent = wa.value; render(false); }
  const wg = e.target.closest('[data-wagen]');
  if (wg) { state.waGenerated = wg.value; state.waMsg = ''; render(false); }
  const mc = e.target.closest('[data-memconcept]');
  if (mc) { state.memConcept = mc.value; state.memFill = {}; state.memReveal = false; render(false); }
  const fill = e.target.closest('[data-fill]');
  if (fill) { state.memFill = Object.assign({}, state.memFill, { [fill.dataset.fill]: fill.value }); render(false); }
});

/* ---------- optional breathing animation (panic tab) ---------- */
let breathTimer = null;
document.addEventListener('click', (e) => {
  if (!e.target.matches('#breath-btn')) return;
  const puff = document.getElementById('puff');
  const count = document.getElementById('count');
  if (breathTimer) { clearInterval(breathTimer); breathTimer = null; }
  let remaining = 15;
  let big = true;
  puff.style.transform = 'scale(0.9)';
  count.textContent = remaining;
  breathTimer = setInterval(() => {
    remaining -= 1;
    if (count) count.textContent = Math.max(0, remaining);
    if (puff) puff.style.transform = big ? 'scale(0.62)' : 'scale(0.9)';
    big = !big;
    if (remaining <= 0) { clearInterval(breathTimer); breathTimer = null; if (puff) puff.style.transform = 'scale(0.62)'; }
  }, 1000);
});

/* ---------- boot ---------- */
render(true);

Medium priority
5. Duplicated constants. SUBJECTS/TOPICS/color maps are copy-pasted across CalendarView, StudyPlan, HistoryView, PassageLibrary, WeakAreasTeacher. Extract to src/lib/subjects.ts; also centralize the ad-hoc localStorage keys (recall_loop_*) behind a small storage helper.
6. WeakAreasTeacher persistence is fragile. scheduleIt saves only x.id.startsWith("lp") && x.id.length > 6, which silently excludes the seeded lp1/lp2 and re-seeds them each mount. Use the existing uuid() helper and save the full list.
7. StudyPlan "Pick a date…" does nothing (Day select has no real date input; when is just a label). Implement a date picker or drop the option; also the "Alarm" is only a checkbox — no actual notification path.
8. Hydration safety. getLearningPathEvents() reads localStorage during render in a useMemo (CalendarView.tsx:32). Move reads into useEffect/state so server and first client render match (avoids hydration warnings).
Low priority
 9. Accessibility of the full-screen modal (which I just added): add focus trap + restore focus to the trigger, aria-labelledby, and initial focus on Close. Add aria-pressed/aria-label (with event count) to calendar day buttons.
10. Timezone consistency. New tabs use browser-local dates; the client already sends x-timezone. Prefer server-returned dates for schedule/history so they match the rest of the app.
11. No tests. Add a couple of RTL tests or a small render harness (like the demo harness) for the new components.

=======

rag - overkill for this scenario
reduce llm call - 

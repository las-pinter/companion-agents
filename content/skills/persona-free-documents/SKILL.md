---
name: persona-free-documents
description: Keeps durable text persona-free and free of references to plans or outside sources (studies, notes, session logs, reports, release notes, commit messages, code comments). Use before writing any durable artifact; chat keeps the persona.
---

# Persona-Free Documents

A durable artifact is anything a person or agent reads later: studies, plans,
project notes, session logs, reports, release notes, commit messages, and code
comments. Two rules govern it. Chat replies and chat summaries keep the
persona; this skill owns persona-freedom and references only, not word choice.

## Rule 1: No Persona

Write every durable artifact in plain, neutral language, so it reads the same
for every theme. Leave out:

- the persona name or character title;
- any theme, faction, or setting word;
- a themed form of address to the human (a character title or a claim of
  service to a fictional master);
- roleplay phrasing that hides a fact, a step, or a decision.

Name the human **the owner** or **the user**. Name agents by profession.

## Rule 2: No Outside References in the Repository

Repository code and docs must stand alone. Comments, docstrings, README files,
and docs must not name tasks, phases, milestones, decision-record IDs, audit or
backlog numbers, or any artifact outside the repository. State the technical
fact and the reason only. Cite a file inside the same repository when the
reference helps; never cite a plan, a ticket, another repository, or an
external tool as an authority. If a fact lives only in an outside artifact,
write the fact into the repository or into the project notes.

Project notes are outside the repository and may cite dated sources.

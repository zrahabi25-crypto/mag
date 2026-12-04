# SARL EL HOUDA TRANS ERP - Project Context & Rules

## Project Overview
- **Name:** SARL EL HOUDA TRANS ERP
- **Type:** Local Web Application (Intranet/LAN/VPN/Localhost)
- **Architecture:**
  - **Backend:** Python 3 (Standard Library only: `http.server`, `sqlite3`). Zero external dependencies.
  - **Database:** SQLite (`el_houda_trans.db`).
  - **Frontend:** Modular Vanilla JS, CSS3, HTML5.
  - **UI/UX:** Windows 11 Settings style, French language interface.
  - **Outputs:** Official A4 printouts generated via browser print/PDF.

## Core Operational Rules
1. **Saisie Libre (Free-text Entry):** Most dropdowns (datalists) MUST allow free-text entry alongside selection. Users must not be restricted to pre-defined lists.
2. **Undo Safeguards (Annuler):** Critical data modifications must support "Annuler" functionality, tracked via the `undo_history` table in SQLite.
3. **Safe Updates (Mise à jour sans perte):** Software updates must never overwrite or corrupt the `el_houda_trans.db` file. Schema changes must be handled with care.
4. **Environment:** Native Windows execution via `.bat` scripts (`Lancer_EL_HOUDA_ERP.bat`).

## Strict Code Integrity Rules
- **No Truncation:** NEVER truncate, omit, or skip existing code when providing file updates.
- **No Deletion:** Never delete working functions or business logic unless explicitly requested for a refactor or fix.
- **No Placeholders:** NEVER use placeholders like `// rest of code`, `/* ... */`, or `...` in code blocks. All code provided must be complete and ready for use.

## Safe Workflow
1. **Inspection:** Always inspect affected files and trace dependencies before proposing changes.
2. **Listing:** List specific target files and functions to be modified before starting the implementation.
3. **Surgical Edits:** Edit one file at a time. Verify the integrity of each file after modification.
4. **Plan First:** Always create an implementation plan in the `plans/` directory and get approval before modifying source code.

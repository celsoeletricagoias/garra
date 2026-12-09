# Project notes (cache for Omni-Engineer)

## Company
- Name: PENDING (Google link share.google not reachable from the cloud session)
- Segment: PENDING
- Location: PENDING

## Stack (decided)
- Supabase: Postgres + Auth + Storage + RLS
- Cloudflare: Pages (web) + Workers (API) + DNS/SSL
- Cron: Cloudflare Cron Triggers and/or Supabase pg_cron
- Uptime / link activator pinger -> GET /health

## Infra status
- 2026-12-09 Supabase: project created by user (URL/ref not shared yet). First Auth user (email provider) created in the
  dashboard, UID 1327c3ae-b843-4001-9576-839f4051e630 -> seed as admin in the first migration. Never logged in yet.
  TODO user: disable public sign-ups (Authentication -> Sign In / Providers -> "Allow new users to sign up" off).
  Needed: Project URL + publishable/anon key (public). Secret/service_role key never in chat: Cloudflare secret only.

## Requirements
- PENDING: user will list the desired features/solutions

## Decisions log
- 2026-12-09: Omni-Engineer skill created at .claude/skills/omni-engineer/SKILL.md

## Installed tooling (2026-12-09)
| Tool | Version | Scope | License | Rollback |
|---|---|---|---|---|
| omni-engineer skill | 3.0 | project (.claude/skills) | - | delete folder |
| claude-code-setup@anthropic-plugin-directory | latest | project | Anthropic | claude plugin uninstall claude-code-setup@anthropic-plugin-directory -s project |
| ponytail@ponytail | 5.3.3 | project | MIT | claude plugin uninstall ponytail@ponytail -s project |
| egm@egm | 0.2.0 | project | Apache-2.0 | claude plugin uninstall egm@egm -s project |
| unslop@heydamir | 8091f22 | project | CC-BY-4.0 | claude plugin uninstall unslop@heydamir -s project |
| agent-reach (CLI, uv) | 1.6.1 | user (container only) | MIT | uv tool uninstall agent-reach |
Notes: ponytail webhook left empty (no data leaves machine). Agent Reach: no logins configured.

## Feature references (from user screenshots, 2026-12-09) — features only, original design
Ref A (SPDA calculation software module):
1. Risk analysis report per ABNT NBR 5419-2 (loss types, risk components R1..R4, input wizard, printable PDF report)
2. SPDA sizing: lightning flash density (Ng) by location (Brazil map/city lookup), protection level (I–IV), mesh/rolling sphere/protection angle, down conductors count/spacing
3. SPDA installation detailing (captors, down conductors, grounding ring, per-building drawings)
4. Library of typical SPDA details (drawings: captor fixing, mast, cable clamps, grounding)
5. DPS (surge protectors) and QDC (distribution board) sizing/diagram
6. Bill of materials list generated from the SPDA design
Ref B (manufacturer site):
7. CAD/PDF detail library download gated by lead form (name, email, company, area) with LGPD consent
8. Quote request (orçamento) flow + contact/tech support CTA

## Owner requirements — Celso (company owner), audio, 2026-12-09
Interpretation; items marked (?) await confirmation.
Core flow (SPDA for sheds / "barracões"):
1. Input: photos of the shed (+ field measurements — photos alone give no reliable scale).
2. Sizing per ABNT NBR 5419 ("updated 2025" edition, per owner (?)): risk/"demanda" (?), protection class,
   air-termination method (mesh/Faraday cage or Franklin/protection angle), number and sizing of down conductors,
   cable cross-sections, grounding (ring electrode in trench ~0.5 m deep around the building + ground rods).
   Today this sizing is done in Multiplus (PRO-Elétrica). Open: does our system calculate it, or import Multiplus results? (?)
3. Output drawings from one model: 3D model + floor plan, roof view, front elevation, side elevation,
   with cage/mesh, down conductors, ring electrode and rods drawn and dimensioned.
4. Fittings placed at their exact positions -> bill of materials (BOM).
5. For each BOM item, the manufacturer mounting/detail block (DEHN) goes on the sheet beside the floor plan,
   specifying fixing method, model, thickness.
6. External AI ("Humanos 2.0" (?)) connects by API to pull reports during the day.
Constraints:
- Multiplus / DEHN / Termotécnica are functional references and result-checking oracles only:
  no decompiling, no copying code/files, no scraping without permission. Calculations come from the standard;
  DEHN blocks only from official downloads, used within their terms.
- Strategic shift (?): MVP = SPDA shed design. Spec v0.1 (generic schematic CAD: wires, terminals, relays)
  saved at docs/spec/especificacao_sistema_cad_eletrico_v0.1.pdf; becomes a later phase if confirmed.

## IA Garra chat panel (built 2026-12-09)
- Owner's split: the IA Garra (Manus) is the company manager agent, in a panel under the header on every page;
  Claude only reads the photos and pre-fills the project (worker/analise.ts).
- Flow: src/Garra.tsx -> POST /api/garra {mensagem, tarefa?} -> worker/garra.ts checks the member (user JWT + RLS),
  builds a snapshot (team, health, newest 100 obras with measures, SPDA counts and material, saved facts) and creates
  a task in Manus project 725Ui4Q9wUbt2kSFWdb6XB (POST /v2/task.create {project_id, message:{content}}), or continues
  it (POST /v2/task.sendMessage {task_id, message:{content}}). The panel polls GET /api/garra?tarefa=&desde= every 5 s;
  the Worker reads GET /v2/task.listMessages and keeps what came after the question (src/conversa.ts, tested).
- Reports: Dia / Semana / Mês buttons start a new conversation; the report layout lives in the instruction.
- "Gets smarter": answers end with "PARA ACRESCENTAR AO CONHECIMENTO DA GARRA"; the admin saves those facts with one
  click into public.conhecimento (admin insert/delete, members read), and every new conversation carries them.
- Secret MANUS_API_KEY on the Worker (missing = 503 "IA Garra ainda não foi ligada"). Manus auth header: x-manus-api-key.
- Manus API notes: task.create ignores unknown fields (a probe with a bogus field CREATES a task: never probe it);
  default agent profile for API tasks is lite (~1 credit for a short reply); task.delete {task_id} exists.

## AI "manager" chat (requested 2026-12-09) — history
- Provider: Manus API ("Humanos 2.0" in the owner's audio is probably Manus (?)). Check official API docs before integrating.
- A Manus key was pasted in chat on 2026-12-09: treat it as exposed; user told to revoke it. Never store keys in code/docs;
  production key = Cloudflare Worker secret, server-side only.
- "Gets smarter" = a growing company knowledge base (projects, decisions, notes in Supabase) sent as context; the model itself does not learn.
- 2026-12-09: Manus project created (renamed "IA Garra" via POST /v2/project.update {project_id, name, instruction}) (id 725Ui4Q9wUbt2kSFWdb6XB) via POST https://api.manus.ai/v2/project.create
  {name, instruction}; key injected by the environment proxy (header x-manus-api-key), never stored in files.
  Instruction source of truth: docs/ai/garra-instruction.md (edit there, then sync to Manus). Check: GET /v2/project.detail?project_id=...

## Deliverable format — model sheet sent by user (2026-12-09)
File: docs/spec/reference/modelo_prancha_spda_terceiros.pdf (third-party project, 2017: format reference only;
do not copy its notes/details/title block verbatim; contains third-party personal data — keep private).
One sheet (01/01), scale 1:50:
- 01 Roof plan with SPDA: Faraday cage (perimeter + transverse conductors, ridge), air terminals 300 mm, down conductors
  at corners, ground rods 5/8" x 3.0 m with inspection boxes, buried grounding ring (dashed), detail callouts DET 1-10.
- 02 Floor plan with equipotential bonding box (BEP) and QDG link; room names/areas from the architectural plan.
- Legend (symbols + materials: bare Cu 35 mm2 air-termination/down conductors, bare Cu 50 mm2 grounding, brass clips,
  exothermic welds, PVC conduit), ~23 general notes, exothermic weld types table, 10 standard details (no scale),
  title block (owner, address + lat/long, author + CREA, ART, date, sheet number).
- No 3D and no front/side elevations in this model (owner's audio asks for them -> confirm).
- Dimensions came from the architectural plan ("conforme projeto arquitetônico"), not from photos.
- 2026-12-09: Doc for the owner "Sistema SPDA — Funções e Sugestões para o Celso" (Claude Docs): 21 functions (Fase column),
  suggestions S1–S12 (Prioridade column), 6 owner decisions. Owner's picks there drive spec v0.2.

## DECISION (user, 2026-12-09): the system computes NBR 5419 itself — supersedes "Multiplus calculates"
- In scope: NBR 5419-2 risk analysis (needs/class) + NBR 5419-3 sizing (method, mesh, down conductors, sections, grounding),
  photo-driven input. Later: NBR 5419-4 (SPDs/DPS, distribution board).
- Multiplus = black-box test oracle only: same buildings run in both, results must match. NO decompiling, NO copying its
  code, tables, lightning-density map or detail library (third-party IP; legal risk for the company).
- Inputs a photo cannot give: dimensions (length, width, eave/ridge height) and occupancy/use answers for the risk analysis
  (defaults per building type, user confirms). Engineer reviews and signs the ART.
- Blocking inputs: the company's NBR 5419 copy (parts 1-4, 2025 edition) + 5-10 finished jobs with Multiplus reports (golden set).
- Open: lightning ground flash density (Ng) source — the standard's own map/table or public INPE data (check license).
- Proposed order: 5419-3 sizing + drawings first (class entered by engineer meanwhile), then 5419-2 risk analysis, then 5419-4.

## Golden cases (reference jobs for tests)
- #1 barracão 51 x 15 x 9 m, class III: docs/spec/reference/exemplo-01-barracao-51x15/ (2 input photos + 3 output sheets
  + README with parameters and review findings). The 3 sheets contradict each other: format reference, not ground truth.

## Repository and access (2026-12-09)
- GitHub: celsoeletricagoias/garra, branch main. App at the repo root, docs in docs/, Claude config in .claude/.
- Repo still PUBLIC: the user asked for private on 2026-12-09, but the session's GitHub proxy refuses settings writes,
  so the owner switches it (GitHub > Settings > Danger Zone). Client photos and the third-party PDF stay out of git.
- CI (.github/workflows/ci.yml): npm test + build on every push to main. Weekly backup (backup.yml): Supabase CLI dump
  of schema and data as a 90-day artifact, off until the repo secret SUPABASE_DB_URL (session pooler URI) exists.
- Claude GitHub App installed; v1 pushed to main on 2026-12-09.
- Cloudflare: live at https://www.garrabrasil.workers.dev (Worker "www", account subdomain garrabrasil, chosen by
  the user: "só garra brasil"; "brasil" alone was taken). Daily cron 17 9 * * * UTC. Deployed from the cloud session with `npm run deploy`; the account API token is a
  network secret of the environment for api.cloudflare.com (run wrangler with CLOUDFLARE_API_TOKEN=proxy-injected).
- The session proxy rewrites every Authorization header to api.cloudflare.com, which breaks the static-assets
  upload (it uses its own JWT). So scripts/embed.mjs inlines dist/ into the Worker (worker/arquivos.ts, generated).
  Revert to the assets binding if deploys move to Workers Builds.
- User declined pasting API tokens. Chosen path: Supabase through the claude.ai connector (OAuth); deploy through
  Cloudflare Workers Builds connected to the repo (push to main = deploy). Connectors load at session start.

## Photo reading (v2, 2026-12-09)
- Upload shrinks photos to 2048 px JPEG in the browser, then POST /api/analisar {obra} runs automatically
  (button "Ler fotos" re-runs it). The Worker checks the user's Supabase token through RLS (obra select, storage
  list/sign with the user's JWT), sends up to 8 photos <= 5 MB as signed URLs to claude-opus-5-5 (effort high,
  JSON schema output, server-side fallbacks "default"), cleans the result with src/spda/leitura.ts limpar() and
  returns it. The editor fills only the non-null fields; the user reviews and saves. Class is never read from photos.
- Needs the Worker secret ANTHROPIC_API_KEY (Cloudflare dashboard > Workers > www > Settings > Variables and
  Secrets). Without it the endpoint answers 503 with a plain message. Cost is roughly US$ 0.05-0.15 per reading.
- Look: blue and white chosen by the user after muse.ai (blue #0040dc from a third-party brand extraction, muse.ai
  itself is blocked in the cloud session). Logo is vector now (src/assets/logo-garra.svg): letters traced from the
  original, the six orbits refit as ellipses and completed past the original crop, all in that blue; yellow underline,
  pulse and nucleus kept. Favicon (inline PNG in index.html) comes from the same symbol. Drawings keep copper and
  earth colours on purpose.

## MVP v1 plan (agreed: generator first, photo reading and risk analysis in v2)
- Screens: login (Supabase Auth, email + password, sign-ups off) -> obras list -> obra editor (form + results) ->
  prancha print view (A3 landscape, 3 sheets, browser "save as PDF"). Hash routing, no router dependency.
- Input: comprimento, largura, altura (2-20 m), vaos (0 = unknown), frente (N/S/L/O, front = top long side),
  frenteAberta, telhado (duas_aguas/uma_agua/plano), classe (I-IV, typed until NBR 5419-2 is in the system).
- Rules (src/spda/calc.ts, pure, unit-tested with node --test):
  - class -> mesh / down-conductor spacing: I 5/10, II 10/10, III 15/15, IV 20/20 m; gap tolerance +20 %
    (NBR 5419-3:2015 note to table 4 - confirm in 2025).
  - corners always; long sides: ceil(L/s) gaps, positions snapped to columns (ties toward the nearer end), add gaps
    until every gap <= 1.2 s; short sides evenly spaced; numbering D1.. from the back-left corner, counterclockwise.
  - mesh: transversals every L/ceil(L/m); duas_aguas: 2*ceil(W/2/m) cells across (ridge included).
  - air terminals 600 mm (rule to confirm): corners + every mesh conductor end + ridge crossings.
  - ring 1 m from the walls, 0.5 m deep; 1 rod per down conductor on the ring; cables in the BOM +5 %; supports TBD.
- Golden case #1 expected: perimeter 132, minimum 9, 10 down conductors at x = 0/10.2/25.5/40.8/51 on both long
  sides, transversals 12.75/25.5/38.25, ridge 7.5, cells 12.75 x 7.5, air termination 228 m, down conductors 90 m,
  ring 140 m, 15 air terminals, 21 connectors, BOM cables 240/95/160 m, no warnings.
- DB (supabase/migrations): membros (allowlist + papel admin/engenheiro/tecnico, seed admin UID), obras (dados jsonb,
  status rascunho/aprovado, revisao, origem_id; RLS members only; update only while rascunho; approval by
  admin/engenheiro stamped by trigger; no delete), private storage bucket fotos, public.ping() for the keep-alive.
- Worker: static assets + /api/health (calls Supabase rpc/ping) + daily cron keep-alive.
- Out of v1: password reset and member management screens, roof overhang, job_runs table, mounting details,
  front/side views, 3D.


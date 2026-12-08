# Implementation plan

**Superseded notice:** this plan was written before any frontend code existed. Milestones F00–F11 are complete; [EXECUTION_STATE.md](EXECUTION_STATE.md) is the authoritative current state. What follows is the short list of remaining work.

## Completed

F00–F11 shipped: Angular foundation, public discovery, seat selection, bookings, admin workspace, AI assistant, integration QA, visual redesign (V2, later migrated to V3), artwork storage, admin artwork UI, and draft management. See [EXECUTION_STATE.md](EXECUTION_STATE.md) for the milestone list and [GAPS.md](GAPS.md) for the limitation set behind the original dependency gates (all gates resolved).

## Remaining work

| Item | Notes |
|---|---|
| Backend test run across all services in the current pass | Only the Catalog artwork suite has been run recently; re-run `mvn test` per service and record results |
| Re-capture AI assistant reply containing a Markdown table | Verify the safe renderer's table output against a live reply and update `VISUAL_QA.md` |
| AI conversation persistence / streaming | Currently stateless per request (GAPS.md L-04); requires backend design before frontend work |
| Currency display policy | Data model has no currency (GAPS.md L-01); keep amounts bare unless a product decision adds one |

No other frontend work is planned. Do not add features beyond these items without a tracked task.

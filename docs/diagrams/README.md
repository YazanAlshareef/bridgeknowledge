# Diagrams

Diagrams of Bridge Knowledge, written as Mermaid code so they live next to the code and show up as pictures on GitHub.

**The code is the source of truth.** Each diagram is drawn from the source files it lists, not from the other documents. If a diagram and the code disagree, the diagram is wrong: fix the diagram.

| Diagram                                                          | What it shows                                                                                | Drawn at  |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------- |
| [C4 container](c4-container.md)                                  | The deployable parts, who uses them, and the outside systems they call                       | `e4b9b8e` |
| [Sequence: start an application](sequence-submit-application.md) | The core money path, from the apply card to the stored quote, with its main refusals         | `e4b9b8e` |
| [Components: server modules](component-server-modules.md)        | How `src/app`, `src/components`, `src/lib` and the `src/server` modules depend on each other | `8fc2357` |
| [Deployment](deployment.md)                                      | What runs where: Vercel, the database, CI, the worker schedulers and the build-time setup    | `8fc2357` |
| [Database (ER)](er-database.md)                                  | All 68 tables in 10 domain diagrams, with what the database itself enforces                  | `8fc2357` |
| [Classes: domain types](class-domain.md)                         | The Actor, error and quote types, application types and the main services                    | `8fc2357` |
| [States: lifecycles](state-application.md)                       | Application status, journey stages and steps, and the price-change proposal                  | `8fc2357` |

## Keeping them true

- Every box and step names the file it came from. When you change one of those files in a way that moves a boundary or a step, change the diagram in the same pull request.
- A named class, function, route or table must exist in the code. A reviewer can check each name with `grep`.
- To check a diagram renders, paste its `mermaid` block into <https://mermaid.live>, or open the file on GitHub.

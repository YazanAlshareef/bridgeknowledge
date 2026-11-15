# Diagrams

Diagrams of Bridge Knowledge, written as Mermaid code so they live next to the code and show up as pictures on GitHub.

**The code is the source of truth.** Each diagram is drawn from the source files it lists, not from the other documents. If a diagram and the code disagree, the diagram is wrong: fix the diagram.

| Diagram                                                          | What it shows                                                                        | Drawn at  |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------- |
| [C4 container](c4-container.md)                                  | The deployable parts, who uses them, and the outside systems they call               | `e4b9b8e` |
| [Sequence: start an application](sequence-submit-application.md) | The core money path, from the apply card to the stored quote, with its main refusals | `e4b9b8e` |

## Keeping them true

- Every box and step names the file it came from. When you change one of those files in a way that moves a boundary or a step, change the diagram in the same pull request.
- A named class, function, route or table must exist in the code. A reviewer can check each name with `grep`.
- To check a diagram renders, paste its `mermaid` block into <https://mermaid.live>, or open the file on GitHub.

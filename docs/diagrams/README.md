# Diagrams

PlantUML sources for the diagrams the course asks for. They are drawn from the code; when the code changes, update them in the same pull request.

| File                       | Diagram  | Shows                                                                                                                      |
| -------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| `use-cases.puml`           | Use case | Actors (one per contract role, plus anyone) and what each can do                                                           |
| `sequence-submission.puml` | Sequence | A garage submits a record through the web app; the contract applies the rules; the checker evaluates the record afterwards |
| `sequence-review.puml`     | Sequence | The review desk reads an open flag with its evidence and resolves it                                                       |
| `class-contract.puml`      | Class    | `VehicleHistory`, its interface, OpenZeppelin bases, structs and enums                                                     |
| `class-offchain.puml`      | Class    | The TypeScript domain types, reader, store, checker, baseline service and scenario backends                                |

[architecture.md](../architecture.md) has Mermaid versions of the component and sequence diagrams, which GitHub renders inline.

## Rendering

With Java installed, download `plantuml.jar` from https://plantuml.com/download and run:

```bash
java -jar plantuml.jar -tsvg docs/diagrams/*.puml
```

Alternatively, use the PlantUML extension of your editor, or paste a file into https://www.plantuml.com/plantuml. The rendered images are not committed.

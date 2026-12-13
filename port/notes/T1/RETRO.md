# RETRO T1 (new lessons only)

- A checker that parses a format fails closed on a canonical subset: refuse every line outside it, instead of listing bad shapes (ban lists leaked three rounds in a row).
- Every refusal in a checker is one marked line (`// cond:name`) planted in its control and run under the mutation sweep; unmarked conditions were what reviews kept finding.
- Gate text must say what the check proves and what it does not (text-only guards, mistakes versus deliberate evasion), or each review finds an overclaim.
- Rate findings on R23 from the start: crafted input in an internal tool is Info; only a realistic mistake is Medium. Early rounds chased crafted shapes for hours.
- Ask the coordinator for the Gradle claim before the full reverify, and sample java.exe memory during it so the peak is measured, not remembered.
- A review note that lists a Critical, High or Medium line cannot be LOW-ONLY; plan the final note's verdict and reviewed commit before the last polish commit.
- Messages between chats cross: before acting on a "fix this now" message, check the current state (here the ledger was already redacted).

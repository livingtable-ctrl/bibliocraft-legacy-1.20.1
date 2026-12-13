# T3 retro (new lessons only)

- Derive a legal-name allow-list from the Forge-patched class, not only the vanilla mapped jar (Forge 47 adds `EnchantmentHelper.getTagEnchantmentLevel` through a patch); a deny-list of 1.21-only names needs no such check.
- A per-upstream-file coverage control (every file with a measured match must have a scan hit or a listed reason) found real misses that per-regex samples did not.
- A narrowed regex needs a control line that the original wide regex matches and the narrowed one does not; otherwise the narrowing is never tested.
- Argument-aware scanning (balanced-call parsing in a raw-text scanner) cost three review rounds for forms javac already rejects; check first whether the compiler is loud on the form.
- Reviewer briefs must forbid printing the temp root: os.tmpdir() lies under the user folder, so a printed path leaks the username.
- Check every wording of "legal only" in comments and notes whenever an exception list gains a non-legal entry.

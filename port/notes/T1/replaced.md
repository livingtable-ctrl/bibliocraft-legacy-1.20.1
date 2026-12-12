# Upstream files the toolchain replaces (G2)

Every other upstream `src/**` file of 52b2346 sits unchanged at `forge/src/**`. Each replaced file has one line:
`- <upstream path>: <reason>`.

- src/main/resources/META-INF/accesstransformer.cfg: Forge 47 applies access transformers against SRG names at runtime, so the 8 upstream lines (Mojang names) are renamed to SRG names and the port's own 9th line (DispenserBlock.DISPENSER_REGISTRY, coordinator ruling M4) is added; the 8 entries are the same, checked against upstream by tools/infra/check-at.mjs.

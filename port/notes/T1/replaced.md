# Upstream files the toolchain replaces (G2)

Every other upstream `src/**` file of 52b2346 sits unchanged at `forge/src/**`. Each replaced file has one line:
`- <upstream path>: <reason>`.

- src/main/resources/META-INF/accesstransformer.cfg: Forge 47 applies access transformers against SRG names at runtime, so the 8 upstream lines (Mojang names) are renamed to SRG names and the port's own 9th line (DispenserBlock.DISPENSER_REGISTRY, coordinator ruling M4) is added; the 8 entries are the same, checked against upstream by tools/infra/check-at.mjs.

## Upstream files outside src/ that the port does not carry (not part of G2)

- build.gradle.kts, settings.gradle.kts, gradle.properties, gradlew, gradlew.bat, gradle/wrapper/*: replaced by the 1.20.1 build (ModDevGradle legacyforge, Java 17).
- .github/workflows/*.yml (build, build-testing-jars, pr, release) and .github/ISSUE_TEMPLATE/bug-report.yml: upstream's workflows publish to upstream's Maven and CurseForge and call upstream's shared workflow; the port's own CI is .github/workflows/build.yml. release.yml is gone on purpose: releases need the owner's yes (R4) and belong to stage D.
- summary.txt: upstream's 1.21 build summary, not used by the port.

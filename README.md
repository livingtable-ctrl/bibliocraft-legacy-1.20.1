# Bibliocraft Legacy (Unofficial 1.20.1 port)

**This is an unofficial port of Bibliocraft Legacy to Minecraft 1.20.1 on Forge 47.4. It is not made, endorsed or supported by the authors of Bibliocraft Legacy or by Nuchaz.**

It is built from [Bibliocraft Legacy](https://github.com/MinecraftschurliMods/Bibliocraft-Legacy) version 1.6.6 for Minecraft 1.21.1 (MIT licence), whose history this repository keeps up to commit `52b2346`. The port work sits on top of that history, so every change is a plain diff against the original.

## Credits

- **Nuchaz** wrote the original [BiblioCraft](https://github.com/Nuchaz/BiblioCraft-Source/tree/1.18.x) mod.
- **IchHabeHunger54** and **Minecraftschurli** (MinecraftschurliMods) wrote Bibliocraft Legacy, the mod this port is based on. XFactHD helped with models, and the NeoForge Discord team and community helped overall.
- The port is by **livingtable-ctrl**. It uses [Seam Kit](https://github.com/livingtable-ctrl/seamkit) 0.1.0+1.20.1 to provide the 1.21 APIs on 1.20.1; the kit is bundled in the mod jar and is required on both sides.

Mod id `bibliocraft`, version `1.20.1-1.6.6-port.1`, licence MIT (see `LICENSE`).

## Worlds and the official 1.21.1 mod

Carrying a 1.20.1 world into the official Bibliocraft Legacy for 1.21.1 is out of scope for this port. The contents of books, clipboards and catalogs are stored in the port's own format (under `seamkit:components`) and **do not carry over to the official 1.21.1 mod**.

## Building

Java 17 is required. Every Gradle run of this repository goes through `tools/run-gradle.mjs` (it checks the Gradle claim and the free RAM, runs a watchdog and writes the log to `build/logs/`):

```
node tools/run-gradle.mjs --task T1 :forge:build
```

The plan, the task ledgers and the infrastructure checks are in `port/` and `tools/`.

## Addons

The upstream API (`forge/src/api`) is kept at upstream's paths. Its documentation for the 1.21.1 mod is in the upstream repository; this port does not publish an API artifact.

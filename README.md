# LinguaMind

> Offline-first Android conversation assistant with on-device speech and translation.

`Expo SDK` · `React Native` · `TypeScript` · `SQLite` · `Kotlin native module` · `LiteRT-LM`

---

## Overview

LinguaMind runs entirely on the phone: offline speech recognition, a small local language model for
interpretation, local storage and offline text-to-speech. Model downloads are content-addressed and
verified with SHA-256 so a corrupted artifact can never be loaded.

## Features

- Offline speech recognition via a native Kotlin module
- Local LLM inference (Qwen3 0.6B, dynamic INT4, LiteRT-LM)
- SHA-256 verified model downloads with resumable transfers
- Bounded conversation context with automatic summarisation
- Offline Android TTS when voice data is present
- Persistent local history in SQLite

## Tech Stack

- Expo SDK
- React Native
- TypeScript
- SQLite
- Kotlin native module
- LiteRT-LM

## Project Structure

```
LinguaMind/
├── `app/` — screens and navigation
├── `modules/` — native Kotlin speech module
├── `scripts/` — model fetch and verification
├── `docs/` — design notes and phase status
```

## Getting Started

```bash
git clone https://github.com/codebyhweb/LinguaMind
```

```
npm install
```

```
npm run typecheck
```

```
npx expo run:android
```

## Configuration

Secrets are never committed. Copy `.env.example` to `.env` and supply your own values.

See `docs/` for the current phase status and model licensing (Apache-2.0).

## License

MIT — see [LICENSE](LICENSE).

---

Built by [CodeByHWeb](https://github.com/codebyhweb).

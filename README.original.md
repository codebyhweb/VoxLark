# LinguaMind

LinguaMind is an offline-first Android conversation assistant built with Expo, React Native, TypeScript, SQLite, and local native modules.

## Current Status

Phase 1 provides offline speech recognition, model downloads with SHA-256 verification, local conversation storage, and history. Phase 2 now has an experimental local interpretation path: finalized transcripts can be interpreted while listening is paused, results and replies are stored locally, recent context is bounded and summarized, and Android offline text-to-speech is available when the required voice data is installed.

Phase 2 is **not yet accepted or device-verified**. The language model has not been run on the Redmi Note 13, Arabic quality has not been measured, and the Kotlin native module has not been compiled. No app build was run locally.

## Local Understanding Model

The current experimental candidate is Qwen3 0.6B, dynamic INT4, packaged for LiteRT-LM. The artifact is pinned to model revision `a3c5d805ae362dff7f580bc25f2dfb9a5a7eaa76`, is 344,671,744 bytes, and uses the artifact SHA-256 published by its Hugging Face model tree. The model and runtime are Apache-2.0 licensed.

- Model card: https://huggingface.co/litert-community/Qwen3-0.6B
- Runtime guide: https://developers.google.com/edge/litert-lm/android
- Android runtime dependency: `com.google.ai.edge.litertlm:litertlm-android:0.19.0`

The model card's artifact metadata declares English; the Qwen base model describes broader multilingual support. Arabic support and conversational accuracy for this quantized artifact remain unverified. The catalog therefore marks it experimental and does not list Arabic as verified language support. Its configured RAM budget is a conservative estimate, not a Redmi measurement.

## Using the Experimental Path

1. Install the speech model and start a conversation.
2. Pause listening before selecting **Understand** on a finalized phrase. The speech engine is unloaded before LLM inference to reduce memory contention.
3. Resume listening to reload the speech engine. Suggested Arabic replies can be played only when an offline Arabic Android voice is installed.

The model download requires network access. Inference and transcript storage are local. The app does not send transcript content or conversation history to a backend.

## Development Checks

```powershell
npm run typecheck
npm test
npm run lint
npx expo-modules-autolinking resolve --platform android
```

These checks do not compile the Android app or verify LiteRT-LM behavior on hardware. Expo Autolinking discovers local native modules from `modules/`; each module has an `expo-module.config.json` descriptor.

## Remaining Phase 2 Acceptance Work

- Create the eventual build through Expo Cloud; `app.json` still contains a placeholder EAS project ID.
- Compile the native module and test offline installation, inference, cancellation, model unload/reload, and voice playback.
- Benchmark Arabic conversational examples on the Redmi Note 13 in airplane mode, including process RAM, load latency, first-token latency, full response latency, CPU, thermals, battery, and failure rate.
- Confirm whether the 4 GB device can run the selected model safely alongside the React Native app; compare a smaller alternative if memory headroom is insufficient.
- Verify Arabic response grammar and uncertainty behavior with real model output. Unit tests cover boundaries and parsing only; they do not simulate model quality.

Android TextToSpeech does not expose a general pause/resume API. LinguaMind currently offers play and stop, and rejects voices that require network access.
# Phase 2 Status

## Implemented In Source

- Version-2 SQLite migration adds message-linked interpretations, suggested replies, and one rolling conversation summary per conversation. Existing Phase 1 tables are retained.
- Finalized recognized text remains the source of truth. The local understanding service returns structured English meaning, intention, question status, uncertainty, and up to three bilingual replies.
- Output parsing is strict and retries malformed JSON once. Inference failure keeps the original transcript.
- Context passed to inference is bounded to 1,200 characters and eight recent turns. Older turns are compressed locally in chronological batches; users can clear context without deleting transcript history.
- LiteRT-LM is isolated behind an Android Expo module and a TypeScript service. The engine is lazily loaded, uses CPU backend, limits context/output, exposes memory readings, supports cancellation, and is unloaded after interpretation.
- Model downloads use the existing HTTPS, archive/file-size, and SHA-256 verification path. The Qwen artifact is pinned to a specific Hugging Face revision.
- Live analysis is user-triggered while listening is paused, so microphone capture and LLM inference are not expected to compete for memory. Resuming reloads speech recognition.
- Android TTS checks for an installed voice that does not require network access. Play, stop, and copy controls are provided for generated replies.
- Conversation history reloads persisted interpretations and replies alongside recognized text.

## Candidate Model Evidence

Candidate: `litert-community/Qwen3-0.6B`, artifact `Qwen3-0.6B_dynamic_wi4b32_afp32.litertlm`.

- Runtime: LiteRT-LM Android Kotlin API, pinned to Google Maven version `0.19.0`.
- Artifact revision: `a3c5d805ae362dff7f580bc25f2dfb9a5a7eaa76`.
- Artifact size: 344,671,744 bytes.
- SHA-256: `03e7da1eb1108b50dffaa9bb52cc7bcbad2eb0c66ca990267f480c1e545d2856`.
- License: Apache-2.0.
- The model family claims multilingual support, but the LiteRT artifact card declares English. Arabic quality is not certified by that metadata and has not been evaluated in LinguaMind.
- The manifest's 3 GiB RAM estimate is a guardrail, not a measurement on the target device. Device compatibility is unknown.

Source references:

- https://huggingface.co/litert-community/Qwen3-0.6B
- https://huggingface.co/api/models/litert-community/Qwen3-0.6B/tree/main?recursive=false&expand=true
- https://developers.google.com/edge/litert-lm/android
- https://maven.google.com/web/index.html#com.google.ai.edge.litertlm:litertlm-android

## Verification Performed

- `npm run typecheck`: passed after Phase 2 TypeScript changes.
- Focused Jest suites: 14 tests passed, including bounded context, real Arabic transcript examples, malformed output fallback, and model artifact invariants.
- Expo Android autolinking resolution: includes the existing SQLite, speech, and integrity modules plus the new language model module.
- No Android compile, Expo export, APK build, or physical-device test was run, per the instruction to defer app builds to Expo Cloud.

The Arabic fixtures test transport and safety behavior only. They are not claims about generated model output.

## Not Yet Verified / Not Complete

- Native Kotlin compilation against the pinned LiteRT-LM AAR.
- Successful airplane-mode inference on the Redmi Note 13.
- Arabic conversational accuracy, translation quality, and uncertainty calibration.
- Real RAM/CPU/latency/thermal/battery measurements on the 4 GB target.
- TTS playback on an installed offline Arabic voice.
- Accessibility, layout, and interaction behavior on physical screen sizes.
- Full Phase 2 acceptance criteria. Phase 3 should wait until the above device tests pass.

Phase 3 device-performance and release-polish work remains gated on a successful Expo Cloud native build and verified airplane-mode operation on the Redmi Note 13. Do not treat passing unit tests as completion of that gate.

Android TextToSpeech provides no general pause/resume operation, so the current controls are play and stop.
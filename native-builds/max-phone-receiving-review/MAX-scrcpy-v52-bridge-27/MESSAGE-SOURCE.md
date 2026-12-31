# Private MAX bounded native view message grammar

Based on exact CI-passed PR334 head a440e940c633babcf2caccfe5ef388cf4231c702. TrustedViewBridge.cs, ScrcpyViewTransport.cs and WindowsAdbOperations.cs are unchanged byte-for-byte from that head.

The distinct protocol admits exactly four ASCII forms:
- max-phone-view.v1:<sequence>:discover:<native-permit>
- max-phone-view.v1:<sequence>:start:<opaque-offer>:<native-permit>
- max-phone-view.v1:<sequence>:read:<opaque-session>
- max-phone-view.v1:<sequence>:stop:<opaque-session>

Sequence is canonical positive decimal, at most 9007199254740991, with no leading zero, sign, whitespace or alternative representation. Each opaque token is exactly 32 lowercase hexadecimal ASCII characters. The longest valid request is 106 characters. Input is rejected before split/dispatch if longer or null. Exact arity; no URL decoding, JSON, booleans, route aliases, embedded context, control, clipboard, audio, raw shell, or legacy phone commands. Invalid text creates no typed request or reply. Parsing validates shape only; it does not grant access or consume native permits.

The private receiver accepts an injected exact TrustedViewBridge and native-supplied HostDocumentContext and synchronous poster callback. It has no native process/socket/browser bindings or gesture issuer. Existing bridge owns the origin, native top-level, identity, navigation, trusted gesture capability, monotonic request replay gate, per-session scope, cancellation, and disclosure checks. Never synthesize a native context from request text. Native host must separately prove gesture and current document identity. Existing native startup remains disabled; ADB compatibility race remains open, working old control untouched. No hardware/browser operation performed.

Run in isolated Windows CI (not a physical user PC):
powershell -NoProfile -File .\Run-MockLifecycle.ps1

The existing Framework64 C#5 script now compiles the parser with the mocked manager and typed bridge and the separately compile-only native adapter. Expected new PASS: bounded canonical message grammar; message-to-typed bridge trust/replay/gesture/session lifecycle. Cloud has no C# compiler; actual C# compile/run is pending isolated CI. No claim of observed native or phone behavior from source fixtures.

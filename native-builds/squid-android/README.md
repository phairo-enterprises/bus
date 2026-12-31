# Native Squid Android review experiment

No production APK files, version, signing key or endpoint are changed by this
branch. This is the pinned Squid 7.8/Termux Bionic cross-compile experiment
needed for the next Android release. Both arm64-v8a and x86_64 builds must
actually produce validated native ELF files before any app integration.

- Termux source: cf263f833188fc7421eded4149fee617c0aad55b
- Squid upstream source SHA-256 90af720d26cd99aa34e968aa1b875586d11b02faa0e5c70666f4cf311d7ba333 (from pinned recipe)
- Official Linux builder image digest sha256:a58b8997261502293853b8e59005de40c8f691e05ec04dc4dd48b7bbc6f5072b.
- UFS/Blocking is experimental on Android. Do not claim durable Squid cache
  until an actual independent cache hit survives process restart, with
  the upstream unavailable and MAX object storage excluded.
- Corresponding sources: https://github.com/termux/termux-packages/tree/cf263f833188fc7421eded4149fee617c0aad55b
  and https://github.com/squid-cache/squid/tree/SQUID_7_8.
  Source graph and patch receipts retained; no public signed APK distribution.

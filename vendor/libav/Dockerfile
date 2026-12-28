# Builds libav.js (FFmpeg for WebAssembly) with the demuxers and decoders which browsers lack.
# Run with `pnpm build:libav`, which replaces the artifacts in this directory.
FROM emscripten/emsdk:6.0.5 AS build
WORKDIR /libav.js

ADD https://github.com/Yahweasel/libav.js.git#2baa971a01bdea4545c1c7e4d42855a33d5b8cc2 .
ADD --checksum=sha256:8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e \
    https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz build/
COPY fragments.json .

RUN cd configs && node mkconfig.js arkvault "$(cat ../fragments.json)"
# The default is optimized for size instead of speed
RUN make -j"$(nproc)" OPTFLAGS="-O3 -msimd128" \
    dist/libav-6.11.9.0.2-arkvault.wasm.mjs

FROM scratch
COPY --from=build /libav.js/dist/libav-6.11.9.0.2-arkvault.wasm.mjs libav.mjs
COPY --from=build /libav.js/dist/libav-6.11.9.0.2-arkvault.wasm.wasm libav.wasm

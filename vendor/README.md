# Third-party code

| File | Origin | Version | License |
|---|---|---|---|
| `opencv.js` | [OpenCV](https://github.com/opencv/opencv/tree/5.1.0) and BRISK from [opencv_contrib](https://github.com/opencv/opencv_contrib/tree/5.1.0), custom build with SIFT and WebAssembly SIMD | 5.1.0 | Apache-2.0, see [`LICENSE-opencv.txt`](LICENSE-opencv.txt) |

The prebuilt versions (docs.opencv.org, npm `@techstark/opencv-js`) do not
export SIFT: the export list dates from when SIFT was patented. This build
adds one line to the export list, enables SIMD and leaves out the modules
the app does not use (calib, dnn, objdetect, photo, ptcloud, stereo, video)
and the HarfBuzz text rendering: 9.2 MB (4.14 was 6.6 MB).
OpenCV 5 moved BRISK to opencv_contrib `xfeatures2d`; the build adds that
module with only BRISK exported, as `cv.xfeatures2d_BRISK`.

Build (about 11 min on 4 cores, needs `podman` or `docker`):

```sh
git clone --depth 1 --branch 5.1.0 https://github.com/opencv/opencv.git
git clone --depth 1 --branch 5.1.0 https://github.com/opencv/opencv_contrib.git
mkdir extra && cp -r opencv_contrib/modules/xfeatures2d extra/
sed -i 's/WRAP python java objc)/WRAP python java objc js)/' extra/xfeatures2d/CMakeLists.txt
echo '{"whitelist": {"xfeatures2d_BRISK": ["create", "getDefaultName"]}}' \
  > extra/xfeatures2d/misc/js/gen_dict.json
cd opencv
python3 - <<'PY'
p = 'modules/features/misc/js/gen_dict.json'
s = open(p).read()
a = '        "DescriptorMatcher":'
l = ('        "SIFT": ["create", "setNFeatures", "getNFeatures", "setNOctaveLayers", '
     '"getNOctaveLayers", "setContrastThreshold", "getContrastThreshold", '
     '"setEdgeThreshold", "getEdgeThreshold", "setSigma", "getSigma", "getDefaultName"],\n')
assert s.count(a) == 1
open(p, 'w').write(s.replace(a, l + a))
# 5.1.0 uses cv::segmentation (photo module) unconditionally
p = 'modules/js/src/core_bindings.cpp'
s = open(p).read()
a = 'using namespace cv::segmentation;  // FIXIT\n'
assert s.count(a) == 1
open(p, 'w').write(s.replace(a, '#ifdef HAVE_OPENCV_PHOTO\n' + a + '#endif\n'))
PY
cd ..
podman run --rm --userns=keep-id -v "$PWD":/work:Z -w /work/opencv \
  docker.io/emscripten/emsdk:6.0.12 \
  emcmake python3 ./platforms/js/build_js.py /work/build_simd --build_wasm --simd \
    --extra_modules=/work/extra --cmake_option=-DOPENCV_SKIP_FEATURES2D_DOWNLOADING=ON \
    --cmake_option=-DWITH_HARFBUZZ=OFF \
    --cmake_option=-DBUILD_opencv_dnn=OFF --cmake_option=-DBUILD_opencv_objdetect=OFF \
    --cmake_option=-DBUILD_opencv_photo=OFF --cmake_option=-DBUILD_opencv_video=OFF \
    --cmake_option=-DBUILD_opencv_calib=OFF --cmake_option=-DBUILD_opencv_stereo=OFF \
    --cmake_option=-DBUILD_opencv_ptcloud=OFF
cp build_simd/bin/opencv.js <project>/vendor/opencv.js
```

`require()` and `importScripts` give a Promise of the module (`cv.then`);
`worker.js` and `tools/eval.mjs` wait for it.

A build with threads (`--threads`) was measured on a Pixel 4a: no gain,
because the expensive matching runs in `core/knn.js`.

sha256 of the current build:
`7ebc98649fb46c19282c40fade541b56e66522d97ee9a789e85114b3a080ea6c`

## core/knn.js

Brute-force nearest neighbours with WebAssembly SIMD, source `wasm/knn.c`,
embedded as base64:

```sh
podman run --rm --userns=keep-id -v "$PWD/wasm":/work:Z -w /work docker.io/emscripten/emsdk:6.0.12 \
  emcc -O3 -msimd128 knn.c -o knn.wasm --no-entry -s STANDALONE_WASM=1 -s ALLOW_MEMORY_GROWTH=1 \
  -s INITIAL_MEMORY=4MB -s STACK_SIZE=64KB -s EXPORTED_FUNCTIONS=_knn_hamming,_knn_l2u8,_heap_base
base64 -w0 wasm/knn.wasm   # into WASM in core/knn.js
```

Afterwards bump `VERSION` in `sw.js` and run `npm test`.

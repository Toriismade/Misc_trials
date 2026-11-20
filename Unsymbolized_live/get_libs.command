#!/bin/bash
# 下载离线运行所需的全部库文件（只需运行一次）
# 用法：在 Finder 里双击本文件，或在终端运行  bash get_libs.command
cd "$(dirname "$0")" || exit 1

MP="https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619"
FILES="face_mesh.binarypb
face_mesh_solution_packed_assets_loader.js
face_mesh_solution_packed_assets.data
face_mesh_solution_simd_wasm_bin.js
face_mesh_solution_simd_wasm_bin.wasm
face_mesh_solution_wasm_bin.js
face_mesh_solution_wasm_bin.wasm"

mkdir -p mediapipe/face_mesh lib
fail=0

get() {  # get <网址> <保存路径>
  if curl -fL --retry 3 -s -o "$2" "$1" && [ -s "$2" ]; then
    printf "  OK    %-60s %s\n" "$2" "$(du -h "$2" | cut -f1)"
  else
    printf "  FAIL  %s\n" "$2"; fail=1
  fi
}

echo "Downloading MediaPipe face_mesh..."
for f in $FILES; do get "$MP/$f" "mediapipe/face_mesh/$f"; done

echo "Downloading WebGazer..."
get "https://webgazer.cs.brown.edu/webgazer.js" "webgazer.js"

echo "Downloading p5.js..."
get "https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.11.3/p5.min.js" "lib/p5.min.js"

echo
if [ $fail -eq 0 ]; then
  echo "All done. Refresh the page in Chrome."
else
  echo "Some files failed. Check your internet connection and run again."
fi
read -n 1 -s -r -p "Press any key to close..."
echo

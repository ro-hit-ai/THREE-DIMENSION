#!/usr/bin/env bash
# Builds a photo-real 3D head (.gshead) from a video of a head turning, on a Linux computer with an NVIDIA GPU, after
# gpu/setup_env.sh. See docs/HEAD_3D.md.
#
#   bash gpu/build_head.sh /path/to/video.mp4 [/path/to/output/folder]
#
# Steps (each is skipped when its result is already there, so a stopped build can be started again with the same command):
#   1. frames: the video at 15 frames a second, and a mask of the person (RobustVideoMatting)
#   2. tracking: the FLAME head model fitted to every frame: shape, expression, head turn, camera (VHAP)
#   3. dataset: the frames and the fitted heads in the layout GaussianAvatars reads
#   4. training: Gaussian splats bound to the head's triangles, fitted to the frames (GaussianAvatars)
#   5. export: one .gshead file for the app (gpu/export_head.py)
#
# Settings (environment variables):
#   ITERATIONS=150000   training steps (the paper used 600000 on many cameras; more is sharper and slower)
#   FPS=15              frames a second taken from the video
#   LANDMARKS=star      face landmarks: star (default, more accurate) or face-alignment (if STAR's download fails)
#   WORK=~/head3d       where setup_env.sh installed everything
#   CHECKPOINT_EVERY=25000  save a resumable checkpoint this often (put OUT on Google Drive in Colab)
set -euo pipefail

VIDEO="${1:?Give the video: bash gpu/build_head.sh video.mp4 [output folder]}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="${WORK:-$HOME/head3d}"
ITERATIONS="${ITERATIONS:-150000}"
FPS="${FPS:-15}"
LANDMARKS="${LANDMARKS:-star}"
CHECKPOINT_EVERY="${CHECKPOINT_EVERY:-25000}"
PY="$(cat "$WORK/python-path.txt" 2>/dev/null || true)"
[ -x "$PY" ] || { echo "Run gpu/setup_env.sh first (no environment in $WORK)." >&2; exit 1; }
ENV="$(dirname "$(dirname "$PY")")"
export CUDA_HOME="$ENV" PATH="$ENV/bin:$PATH"
[ -f "$VIDEO" ] || { echo "No such video: $VIDEO" >&2; exit 1; }

NAME="head"
OUT="${2:-$WORK/builds/$(date +%Y%m%d-%H%M%S)}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
DATA="$OUT/data/monocular"
TRACK="$OUT/track"
EXPORT="$OUT/dataset"
MODEL="$OUT/model"
log() { printf '\n== %s (%s) ==\n' "$*" "$(date +%H:%M:%S)"; }
echo "Building in $OUT"

log "1/5 frames and mask"
if [ ! -d "$DATA/$NAME/alpha_maps" ] || [ -z "$(ls -A "$DATA/$NAME/alpha_maps" 2>/dev/null)" ]; then
  mkdir -p "$DATA"
  # always an upright H.264 MP4 at most 1280 px on its long side: VHAP reads .mp4 and .mov only, and smaller frames track faster
  ffmpeg -y -loglevel error -i "$VIDEO" \
    -vf "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2" \
    -c:v libx264 -crf 16 -pix_fmt yuv420p -an "$DATA/$NAME.mp4"
  (cd "$WORK/VHAP" && "$PY" vhap/preprocess_video.py --input "$DATA/$NAME.mp4" --target_fps "$FPS" --matting_method robust_video_matting)
fi
echo "frames: $(ls "$DATA/$NAME/images" | wc -l)"

log "2/5 tracking the head (the longest step after training)"
if ! ls "$TRACK"/*/tracked_flame_params*.npz >/dev/null 2>&1; then
  (cd "$WORK/VHAP" && "$PY" vhap/track.py --data.root_folder "$DATA" --data.sequence "$NAME" \
      --data.landmark_source "$LANDMARKS" --exp.output_folder "$TRACK")
fi

log "3/5 dataset"
if [ ! -f "$EXPORT/transforms_train.json" ]; then
  SRC="$(ls -d "$TRACK"/*/ 2>/dev/null | sort | tail -1)"
  SRC="${SRC:-$TRACK}"
  (cd "$WORK/VHAP" && "$PY" vhap/export_as_nerf_dataset.py --src_folder "$SRC" --tgt_folder "$EXPORT" --background-color white)
fi

log "4/5 training ($ITERATIONS steps)"
LAST="$(ls "$MODEL"/chkpnt*.pth 2>/dev/null | sed -E 's/.*chkpnt([0-9]+)\.pth/\1/' | sort -n | tail -1 || true)"
if ! ls "$MODEL/point_cloud/iteration_$ITERATIONS/point_cloud.ply" >/dev/null 2>&1; then
  RESUME=()
  [ -n "$LAST" ] && RESUME=(--start_checkpoint "$MODEL/chkpnt$LAST.pth") && echo "continuing from step $LAST"
  CKPTS=($(seq "$CHECKPOINT_EVERY" "$CHECKPOINT_EVERY" "$ITERATIONS"))
  # the schedule is the paper's, shortened to ITERATIONS steps; sh_degree 0: one colour per splat (the app has no view-dependent colour)
  (cd "$WORK/GaussianAvatars" && "$PY" train.py -s "$EXPORT" -m "$MODEL" --bind_to_mesh --white_background --sh_degree 0 \
      --iterations "$ITERATIONS" --position_lr_max_steps "$ITERATIONS" \
      --densify_from_iter $((ITERATIONS / 60)) --densify_until_iter $((ITERATIONS * 9 / 10)) \
      --densification_interval $((ITERATIONS / 300 > 100 ? ITERATIONS / 300 : 100)) \
      --opacity_reset_interval $((ITERATIONS / 10)) \
      --interval $((ITERATIONS / 5)) --checkpoint_iterations "${CKPTS[@]}" "${RESUME[@]}")
fi

log "5/5 export"
"$PY" "$HERE/export_head.py" --ga-root "$WORK/GaussianAvatars" --model-dir "$MODEL" --out "$OUT/head.gshead"
log "Done: $OUT/head.gshead"
echo "Add it in the app: 3D head from a video > Add head file. It is a picture of a real person: keep it private."

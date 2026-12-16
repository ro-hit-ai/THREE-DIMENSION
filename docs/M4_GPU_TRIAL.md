Parked: the project runs on a lightweight machine with no GPU

# M4 GPU trial runbook: LHM on a rented RTX 4090

Goal: turn one full-body photo of yourself into one file, `me.ply`, a static 3D person you can rotate.
Then get it back to D:, judge it, and delete everything on the rented machine.

Checked on 2026-12-16 against the LHM repo at commit `4f88aae` (2026-03-17), its source code, its issues, Hugging Face file listings and RunPod's docs.
**Nobody has run this end to end.** Labels used below:

- **[NV]** not verified: I could not confirm it.
- **[EST]** my estimate.
- **[MEM]** from general knowledge, not re-checked today.

Commands marked **PC** go in PowerShell on this machine. Commands marked **POD** go in the SSH session on the rented machine.

## Know before you pay

1. **The export gives a T-pose.** The README calls `inference_mesh.sh` "export mesh", but the code saves a Gaussian splat `.ply` with the arms straight out. It is not a triangle mesh or GLB.
2. **The face will be soft.** The code shrinks your face crop to 112 x 112 pixels, then upscales it with a face enhancer. A sharper photo cannot get past that. The body is also reduced to 896 pixels tall.
3. **The README's download server did not answer from this PC** (four files tried, all timed out). Users reported the same in issues #176 and #178. Step 5 uses the project's own Hugging Face copy instead.
4. **The automatic download of the support files looks broken.** The code creates the `pretrained_models` folder first, then skips the download because the folder exists. So step 5 is required.
5. **Not safe for commercial use**, whatever the LHM weights' licence says. See step 4.

---

## 1. Set the spend limit first

**Write your maximum here before doing anything else: MAX_SPEND = $ ______** (suggested: **$10**)

I found no setting in RunPod's docs that lets you choose your own spending cap. Accounts have a default limit of $80 per hour, which does not protect you. The real cap is prepaid credit:

1. Create an account at https://www.runpod.io and open **Billing**.
2. Deposit **exactly MAX_SPEND**, once. The docs say you can start with as little as $10. Credits are **not refundable**. Use a normal card: RunPod asks for at least $100 per transaction on prepaid cards.
3. Make sure **auto-pay is off**. If it is on, there is no cap.
4. In **Settings**, set a low balance notification at half of MAX_SPEND.

When the balance reaches $0, RunPod stops the pod. Its docs say that without a network volume the pod is then terminated and the data is lost. Copy results back early.

**Hard stop: when the deposit is gone, or a time limit in the cost table is reached, the trial is over. Do not top up in the same session.**

## 2. Prepare on this PC (free)

### SSH key

**PC:**

```powershell
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\runpod_lhm" -C "runpod-trial"
Get-Content "$env:USERPROFILE\.ssh\runpod_lhm.pub"
```

Paste the printed line into RunPod under **Credentials > SSH Public Keys**. Never paste the file without `.pub`. The key is tiny, so keeping it on C: is fine.

### The photo

| Good input | Why |
|---|---|
| One person only: you | The pose step rejects photos with more than one person |
| Whole body, head to shoes, small margin | LHM-500M is the full-body model |
| Standing, facing the camera, arms slightly away from the body | Arms touching the body tend to fuse to it |
| **Arms not spread wide** | The code stops if you are wider than you are tall |
| Camera at chest height, 3 m or more away | Less distortion |
| Even light, plain background | Cleaner cut-out |
| Fitted clothes, hair off the face | Loose fabric and loose hair are hard cases |
| Avoid bags, long skirts, hands in pockets, sunglasses | They get baked into the body |

LHM ignores the rotation tag that phones write, so a phone photo can arrive sideways. This script rotates it properly, shrinks it to 2048 px and removes metadata such as GPS location. I tested it on a generated image. Change the `SRC` path.

**PC:**

```powershell
New-Item -ItemType Directory -Force D:\THREED\storage\m4_trial | Out-Null
$env:SRC = 'D:\path\to\your_photo.jpg'
$env:DST = 'D:\THREED\storage\m4_trial\me.png'
@'
import os
from PIL import Image, ImageOps
im = ImageOps.exif_transpose(Image.open(os.environ['SRC'])).convert('RGB')
im.thumbnail((2048, 2048))
clean = Image.new('RGB', im.size)
clean.paste(im)
clean.save(os.environ['DST'])
check = Image.open(os.environ['DST'])
print('size', check.size, 'exif tags', len(check.getexif()), 'info', check.info)
'@ | D:\THREED\backend\.venv\Scripts\python.exe -
git -C D:\THREED check-ignore -v storage/m4_trial/me.png
```

Expect `exif tags 0 info {}`, and a last line showing that `storage/` is ignored. Open `me.png` and check it is upright.

## 3. Choose and start the instance

RunPod, because its price and deletion rules are documented. Console labels may differ slightly **[NV]**.

| Setting | Value |
|---|---|
| Cloud | **Secure Cloud** (vetted data centres, public IP for file copy) |
| GPU | 1 x **RTX 4090 24 GB**, on-demand, $0.89/hour (price page dated 2026-12-11) |
| Template | Any official RunPod PyTorch template, then change the container image |
| Container image | `runpod/pytorch:2.2.1-py3.10-cuda12.1.1-devel-ubuntu22.04` |
| Container disk | 30 GB |
| Volume disk | **80 GB**, mounted at `/workspace` |
| Encrypt volume | **On** |
| Network volume | **None.** It survives termination and keeps billing |
| Ports | TCP 22 exposed, no HTTP ports needed |

- **Image:** it exists on Docker Hub (7.1 GB, March 2024) and has the Python 3.10 and CUDA 12.1 that LHM was tested with. It ships PyTorch 2.2.1, so step 4 installs 2.3.0 in a separate environment.
- **Disk:** the support archive takes 18.8 GB packed and about the same unpacked. Add 4 to 11 GB of weights and about 15 GB of Python packages **[EST]**.

When it is running, open **Connect** and copy the **"SSH over exposed TCP"** values. The other form (`ssh.runpod.io`) cannot copy files. Note the pod ID too.

**PC:**

```powershell
$IP = 'PASTE_IP'
$PORT = 'PASTE_PORT'
$KEY = "$env:USERPROFILE\.ssh\runpod_lhm"
ssh -p $PORT -i $KEY root@$IP
```

**POD**, straight away: a safety timer that stops the pod after 3 hours.

```bash
export POD=PASTE_POD_ID
runpodctl version
nohup sh -c "sleep 3h; runpodctl pod stop $POD || runpodctl stop pod $POD" > /workspace/timer.log 2>&1 &
```

Also set **Edit Pod > Lifecycle > Stop automatically** in the console to the same time. The timer only *stops* the pod, so storage still bills. You must still terminate it in step 8.

**POD**, check the machine. If any of the first four fail, terminate now; you have spent cents.

```bash
nvidia-smi                          # RTX 4090, about 24 GB
python3.10 --version
nvcc --version | tail -2            # 12.1
df -h /workspace                    # about 80 GB
curl -sI -m 20 https://huggingface.co | head -1
curl -sI -m 20 https://virutalbuy-public.oss-cn-hangzhou.aliyuncs.com/share/aigc3d/data/LHM/1_20000.ply | head -1
```

The last line tests the README's own server. Note whether it answers `200`; step 5 uses that.

## 4. Install LHM

### Licence terms you are accepting

| Part | Terms | Status |
|---|---|---|
| LHM code | Apache-2.0 | Repo |
| LHM weights | **Sources conflict.** `modelcard.md`: CC BY-NC 4.0, no commercial use. Hugging Face: cc-by-4.0. A maintainer in issue #175 (June 2026): Apache-2.0, commercial use allowed | Treat as non-commercial |
| **SMPL-X** body model | Free only for non-commercial research, education or artistic projects. **No redistribution.** No pornographic, military, surveillance or defamatory use | Read on the official page |
| **FLAME** head model | Same kind of non-commercial terms | Read on the official page |
| **Sapiens-1B** (Meta) | CC BY-NC 4.0 | Hugging Face |
| Multi-HMR pose model (Naver) | Non-commercial **[MEM]** | **[NV]** |
| SAM2, BiRefNet, GFPGAN, Real-ESRGAN | Mostly permissive **[MEM]** | **[NV]** |

What this means for you:

- **Personal trial:** fits the terms as I read them. I am not a lawyer.
- **Portfolio:** images or a video of the result are the cautious choice. Do not publish the SMPL-X or support files. Whether you may host the `.ply` publicly is unclear **[NV]**; ask `smpl@max-planck-innovation.de` first.
- **Paid work or a product:** no. SMPL-X, FLAME and Sapiens all block it, even if the LHM weights turn out to be Apache-2.0.

Before downloading, register at https://smpl-x.is.tue.mpg.de and https://flame.is.tue.mpg.de and accept the licences there. You do not need to download from those sites, because LHM's archive already contains the files.

### 4a. As the README says (CUDA 12.1)

Two changes from the README: an `https` clone, because its `git@` form needs a GitHub key, and a separate Python environment. I also pin `pip`, because pip 25.3 removed the old build method that several of these packages appear to rely on.

**POD:**

```bash
apt-get update && apt-get install -y libgl1 libglib2.0-0 libegl1 ffmpeg tmux
tmux new -s lhm        # survives a dropped connection; return with: tmux attach -t lhm
```

```bash
cd /workspace
mkdir -p tmp pip-cache in out
cat > env.sh <<'EOF'
export TMPDIR=/workspace/tmp PIP_CACHE_DIR=/workspace/pip-cache
export HF_HOME=/workspace/hf TORCH_HOME=/workspace/torch
export PYOPENGL_PLATFORM=egl
. /workspace/venv/bin/activate
EOF
python3.10 -m venv venv
. ./env.sh
pip install pip==24.0 setuptools==74.0.0 wheel

git clone https://github.com/aigc3d/LHM.git
cd LHM
git checkout 4f88aaeb3629249fbbddb4d0784a06962d9e1338
pip install rembg
time sh ./install_cu121.sh 2>&1 | tee /workspace/out/install.log
```

The script does not stop on errors, so check the result.

**POD:**

```bash
cd /workspace/LHM
python - <<'EOF'
import importlib, torch
print('torch', torch.__version__, 'cuda', torch.version.cuda, torch.cuda.is_available())
for m in ['xformers','pytorch3d.ops','sam2.build_sam','diff_gaussian_rasterization','simple_knn._C','basicsr','gfpgan','smplx','chumpy','safetensors','numpy']:
    try:
        x = importlib.import_module(m); print('ok  ', m, getattr(x, '__version__', ''))
    except Exception as e:
        print('FAIL', m, repr(e)[:150])
EOF
```

Expect `torch 2.3.0+cu121 cuda 12.1 True` and no `FAIL`.

### 4b. Fixes, only if needed

| Problem | Fix |
|---|---|
| `AssertionError: ... != {missing}` when loading the model (issues #152, #155) | `pip install safetensors==0.5.3`. Likely to be needed, so do it now |
| `pytorch3d` fails | `pip install --no-index --no-cache-dir pytorch3d -f https://dl.fbaipublicfiles.com/pytorch3d/packaging/wheels/py310_cu121_pyt230/download.html` (20 MB, the same authors use it for LHM++) |
| `sam2` fails or asks for torch 2.5.1 | `pip install --no-build-isolation git+https://github.com/hitsz-zuoqi/sam2/` |
| `diff_gaussian_rasterization` fails, or "Tried to allocate 67371012 GiB" (issue #103) | `cd /workspace && git clone --recursive https://github.com/ashawkey/diff-gaussian-rasterization && pip install ./diff-gaussian-rasterization` |
| `simple_knn` fails | `pip install --no-build-isolation git+https://github.com/camenduru/simple-knn/` |
| `torch` version changed | Run the first two `pip install` lines of `install_cu121.sh` again |

**Time gate: if the check still shows `FAIL` 1 h 45 min after the pod started, go to step 8 and terminate.**

## 5. Download the weights

| File | Size | Needed? |
|---|---|---|
| Support archive `LHM_prior_model.tar` | **18.82 GB** | Yes. Includes SMPL-X (neutral, male, female: 109 MB each), FLAME, Sapiens-1B (4.68 GB) and the pose model (1.29 GB) |
| **LHM-500M** | **3.83 GB** | Yes, first run. Listed need: 18 GB of GPU memory |
| LHM-1B | 6.85 GB | Optional second run. Listed need: 22 GB, tight on a 4090 |
| LHM-MINI | 2.78 GB | Only if memory runs out. Listed need: 16 GB |
| GFPGAN and Real-ESRGAN | 0.35 GB and 0.07 GB | Fetched automatically on first run. Small extra face-detection files may follow **[NV]** |

**POD:**

```bash
cd /workspace/LHM && . /workspace/env.sh
wget -c https://huggingface.co/3DAIGC/LHM/resolve/main/LHM_prior_model.tar
stat -c %s LHM_prior_model.tar        # must be 18818365440
tar -xf LHM_prior_model.tar && rm LHM_prior_model.tar

python -c "from huggingface_hub import snapshot_download as d; print(d(repo_id='3DAIGC/LHM-500M', cache_dir='./pretrained_models/huggingface'))"

ls -lh pretrained_models pretrained_models/sam2 pretrained_models/human_model_files/smplx pretrained_models/dense_sample_points
```

Check that `pretrained_models/sam2/sam2.1_hiera_large.pt` exists. I could only list the first 16 GB of the archive, and SAM2 was not in that part **[NV]**. If it is missing:

```bash
mkdir -p pretrained_models/sam2
wget -P pretrained_models/sam2 https://dl.fbaipublicfiles.com/segment_anything_2/092824/sam2.1_hiera_large.pt   # address from memory [MEM]
```

**One more trap.** At every start the code fetches `1_20000.ply` from the README's server if it is missing, even for models that do not use it. If that server did not answer `200` in step 3, put a stand-in file there:

```bash
cp pretrained_models/dense_sample_points/1_40000.ply pretrained_models/dense_sample_points/1_20000.ply
```

This is safe for 500M and 1B, which use the 40,000-point file. **Do not do it for LHM-MINI**, which really uses the 20,000-point one.

## 6. Run it on the photo

**PC**, in a second PowerShell window (set `$IP`, `$PORT` and `$KEY` again as in step 3):

```powershell
scp -P $PORT -i $KEY D:\THREED\storage\m4_trial\me.png root@${IP}:/workspace/in/me.png
```

**POD:** a helper that runs one model, times it and records GPU memory five times a second.

```bash
cat > /workspace/run.sh <<'EOF'
#!/bin/bash
# usage: bash /workspace/run.sh LHM-500M
M=$1; O=/workspace/out/$M; mkdir -p "$O"
. /workspace/env.sh; cd /workspace/LHM
touch "$O/started"
nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits -lms 200 > "$O/vram.txt" & S=$!
T0=$(date +%s)
bash ./inference_mesh.sh "$M" /workspace/in/ 2>&1 | tee "$O/run.log"
T1=$(date +%s); kill $S
find exps -newer "$O/started" -type f -exec cp {} "$O/" \;
echo "model $M, total $((T1-T0)) s, peak VRAM $(sort -n "$O/vram.txt" | tail -1) MiB" | tee "$O/summary.txt"
ls -lh "$O"
EOF
bash /workspace/run.sh LHM-500M
bash /workspace/run.sh LHM-500M
```

- **Run it twice.** The first run includes one-time downloads. The second is the honest total, but still includes loading the models. The progress bar's last line shows the time for the photo alone.
- **README timing:** 2.01 s for LHM-500M, with no GPU named. Your total will be far longer because of loading.
- **Peak VRAM** is for the whole card. Sampling can miss very short spikes.

### What comes out

| File in `/workspace/out/LHM-500M/` | What it is |
|---|---|
| **`me.ply`** | The result: a Gaussian splat in T-pose. About 40,000 points and 2.7 MB **[EST]** |
| `refer_me.png` | Your cut-out photo as the model saw it. **Check this first** |
| `run.log`, `summary.txt`, `vram.txt` | Log, time, memory |

### If there is no `me.ply`

| Sign | Cause |
|---|---|
| Finishes with no error and no file | The code silently skips photos where too little of the body is visible |
| `assert w < h` | Arms too wide, or a bad cut-out |
| Error mentioning `ratio`, or "more than one human" | No person, or more than one, was found |
| `NoneType` error in `parsing` | SAM2 did not load. Recheck steps 4 and 5 |
| CUDA out of memory | Close other GPU programs. Then try LHM-MINI |

### Optional: the larger model

Only if 500M worked and you are under 2 h 15 min.

```bash
cd /workspace/LHM && . /workspace/env.sh
python -c "from huggingface_hub import snapshot_download as d; d(repo_id='3DAIGC/LHM-1B', cache_dir='./pretrained_models/huggingface')"
bash /workspace/run.sh LHM-1B
```

## 7. Bring the results back to D: and check them

**POD:**

```bash
cd /workspace/LHM && . /workspace/env.sh
pip freeze > /workspace/out/pip-freeze.txt      # makes a later session much faster
cd /workspace && tar -czf results.tgz out && sha256sum results.tgz
```

**PC:**

```powershell
$D = 'D:\THREED\storage\m4_trial'
scp -P $PORT -i $KEY root@${IP}:/workspace/results.tgz "$D\results.tgz"
(Get-FileHash "$D\results.tgz" -Algorithm SHA256).Hash.ToLower()
tar -xzf "$D\results.tgz" -C $D
Get-ChildItem -Recurse "$D\out" | Select-Object FullName, Length
```

The two hashes must match. Then check the splat file **before** deleting the pod. I tested this script on a made-up splat file.

```powershell
$env:PLY = "$D\out\LHM-500M\me.ply"
@'
import os, numpy as np
f = open(os.environ['PLY'], 'rb'); names = []; n = 0
while True:
    line = f.readline().decode('ascii').strip()
    if line.startswith('element vertex'): n = int(line.split()[-1])
    if line.startswith('property'): names.append(line.split()[-1])
    if line == 'end_header' or not line: break
a = np.frombuffer(f.read(), '<f4').reshape(n, len(names))
print('splats', n, 'fields', len(names), 'all finite', bool(np.isfinite(a).all()))
for i, axis in enumerate('xyz'): print(axis, round(float(a[:, i].min()), 2), 'to', round(float(a[:, i].max()), 2))
'@ | D:\THREED\backend\.venv\Scripts\python.exe -
```

Expect tens of thousands of splats, all finite, and one axis spanning roughly your height in metres **[EST]**.

Everything stays in `storage/`, which git ignores. Do not upload the `.ply` to an online splat viewer: it is a 3D likeness of you.

## 8. Stop and delete: checklist

Do this on the same day, even if the trial failed.

- [ ] Hashes match and the splat check passed, or you have given up
- [ ] **Terminate** the pod, not just Stop. Console: **Terminate**. Or on the pod: `runpodctl pod delete $POD`
- [ ] The **Pods** page is empty
- [ ] The **Storage** page shows no network volumes. If one exists: `runpodctl network-volume delete <id>`
- [ ] Auto-pay is still off
- [ ] The trial's SSH key is removed from RunPod's **Credentials** page
- [ ] No tokens or API keys were created, or they are deleted
- [ ] Amount spent: $ ______ (from **Billing**)
- [ ] The next day, the balance has not moved

Stop and Terminate are different:

| | Stop | Terminate |
|---|---|---|
| GPU billing | Ends | Ends |
| `/workspace` (your photo) | **Kept** | Deleted |
| Storage billing | **Continues, at double rate** | Should end **[NV]**, so check the balance |

RunPod's docs say terminating permanently deletes everything that is not on a network volume. You cannot check the physical disks yourself, which is why the volume is encrypted.

## 9. Judge the result

Look from the front, both sides, the back and both three-quarter views. Score each 0 (unusable), 1 (acceptable) or 2 (good).

| Area | Look for | Score |
|---|---|---|
| Cut-out (`refer_me.png`) | Nothing missing, no background left. If this is bad, retake the photo before judging the rest | |
| Face, front | Would a friend recognise you without being told? | |
| Face, side | Nose, chin and ears have depth, not a flat mask | |
| Back of head and hair | Hair rather than face or skin colour; no hole | |
| Back of clothing | Plausible colour and shape. **It is invented, so judge believable, not correct** | |
| Hands | Five separate fingers, no smear | |
| Feet | Both present, right shape | |
| Clothing | Pattern and edges hold; sleeves not melted into the body | |
| Body shape | Height and build look like yours | |
| Artefacts | Floating blobs, spikes, see-through areas, seams between front and back | |

**Decision:**

- **Go on** if "face, front" is at least 1, nothing scores 0 except hands, and the total is 12 or more out of 20.
- **Retry once** with a better photo if the cut-out or the pose was the problem.
- **Stop** if the face scores 0 with a good photo. The 112-pixel face input makes more attempts unlikely to help. The next option is the multi-photo route in `M4_FEASIBILITY.md`.

## 10. Plan for viewing it in Three.js (not built, not installed)

**Extra package:** `@sparkjsdev/spark` 2.4.0.

| | |
|---|---|
| Licence | MIT |
| Size | **5.0 MB download, 17.2 MB on disk**, 66 files |
| Extra dependencies | None. Needs `three` 0.180 or newer; the project has 0.187 |
| Why this one | Reads `.ply`, works inside a normal Three.js scene, maintained. The older GaussianSplats3D project recommends it |

Steps, once you approve the package:

1. **Standalone page first**, `frontend/splat.html`, using the existing camera controls. It opens a local `.ply` chosen with a file picker, so nothing is uploaded. This is enough to fill in the table in step 9.
2. **Set the orientation.** Many splat files are upside down in Three.js. This one may already be upright, because the body model uses Y as up. Try both.
3. **Set position and scale** from the file's bounds, so the feet touch the ground. The current ground shadow will not work for splats; use a simple blob shadow.
4. **Check speed on this laptop.** 40,000 splats is small, so I expect it to be smooth on Intel UHD graphics **[EST]**.
5. **Then the app:** a "3D person" view beside the current avatar. Gestures and speech stay with the M2 avatar.

**Keeping the model replaceable.** Every provider does the same job: one photo in, one model file plus `meta.json` out. The viewer reads only these two files and never knows about LHM.

```json
{
  "provider": "lhm",
  "model": "LHM-500M",
  "format": "gaussian-ply",
  "file": "me.ply",
  "up_axis": "y",
  "commercial_ok": false,
  "seconds": 0,
  "peak_vram_mib": 0
}
```

A later commercial-safe provider sets `commercial_ok: true`, and may return `"format": "glb"`. The app can refuse to use a `false` result outside personal mode.

---

## Cost table

Rates from RunPod's pages: GPU $0.89/hour. Disk $0.10 per GB per month while running, so 110 GB adds about $0.015/hour. No upload or download fees. **Total: about $0.905 per hour.** Tax and card fees **[NV]**.

| Stage | Time [EST] | Clock | Spent | Stop if |
|---|---|---|---|---|
| Start and checks | 10 min | 0:10 | $0.15 | GPU, Python or disk is wrong |
| Install | 60 min | 1:10 | $1.06 | Still failing at **1:45** ($1.58) |
| Downloads | 25 min | 1:35 | $1.43 | Not finished by **2:15** ($2.04) |
| Run LHM-500M twice | 20 min | 1:55 | $1.73 | No `me.ply` by **2:45** ($2.49) |
| Optional LHM-1B | 20 min | 2:15 | $2.04 | Out of memory once |
| Copy back and check | 15 min | 2:30 | $2.26 | |
| Terminate | 5 min | **2:35** | **$2.34** | |

| Situation | Cost |
|---|---|
| Plan goes well | about **$2.50** |
| Safety timer fires at 3 hours | about $2.75, plus storage until terminated |
| A second full session after a failure | about $5 in total |
| Pod forgotten while running | about $21.70 per day, until the credit runs out |
| Pod stopped but not terminated | about $0.53 per day |
| **Hard stop** | **MAX_SPEND from step 1.** With $10 that is about 11 hours in total |

**Rules:**

1. Deposit MAX_SPEND once. Auto-pay off.
2. One session is at most 3 hours, and at most two sessions in total.
3. Reaching a "Stop if" limit means terminate, then work out the problem offline for free.
4. Reaching MAX_SPEND ends the trial, whatever the result.

## What I could not verify

- The whole procedure: no GPU was rented, and no LHM code was run.
- Install time, download speed, total run time and real peak VRAM.
- Whether LHM-1B fits on a 4090 in this mode.
- The last 2.8 GB of the support archive's contents, including SAM2.
- Whether the Hugging Face support archive is identical to the README's copy.
- RunPod's exact button names, and whether the chosen image starts SSH by itself.
- The LHM weights' true licence, and the licences marked [NV].
- Quality of the result, especially the face and back.

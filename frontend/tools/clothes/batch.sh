# batch.sh "names" out fine light
export OMP_NUM_THREADS=1
for n in $1; do for w in him her; do echo $n $w; done; done | xargs -P 4 -L 1 sh -c 'timeout 900 python make.py $0 $1 '"$2 $3 $4"' 2>&1 | tail -3'

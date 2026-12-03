#!/bin/bash

p1=$(printf '%s' "${1}" | xargs)

if [ -z "${p1}" ]
then
    echo -e "\n❌ pip.sh - Missing parameter."

    exit 1
fi

parameter1="${p1}"

pathEnv="${PATH_ROOT}.venv/"

if [ ! -d "${pathEnv}" ]
then
    python3 -m venv "${pathEnv}"
fi

. "${pathEnv}bin/activate"

python3 -m pip install --no-cache-dir --upgrade pip==26.2.1

python3 -m pip install -r "${PATH_ROOT}requirement.txt"

# Onnx
if [ "${parameter1}" = "gpu" ]
then
    if command -v nvidia-smi > "/dev/null" 2>&1 || [ -c "/dev/nvidiactl" ] || [ -d "/proc/driver/nvidia" ]
    then
        python3 -m pip install onnxruntime-gpu==1.24.4
    elif command -v rocminfo > "/dev/null" 2>&1 || [ -e "/dev/kfd" ] || [ -d "/sys/module/amdgpu" ]
    then
        python3 -m pip install onnxruntime-rocm==1.24.4
    fi
elif [ "${parameter1}" = "cpu" ]
then
    cpuVendor=$(awk -F: '/vendor_id/{gsub(/^[ \t]+/,"",$2); print $2; exit}' "/proc/cpuinfo")

    if [ "${cpuVendor}" = "AuthenticAMD" ]
    then
        python3 -m pip install onnxruntime==1.24.4
    elif [ "${cpuVendor}" = "GenuineIntel" ]
    then
        python3 -m pip install onnxruntime-openvino==1.24.1
    fi
fi

# Onnx
pathModel="/home/app/onnx/model/"
urlModel="https://huggingface.co/cimo001/"

mkdir -p "${pathModel}"

modelList=(
    "google/embeddinggemma-300m/onnx/model.onnx"
    "google/embeddinggemma-300m/onnx/model.onnx_data"
    "google/embeddinggemma-300m/onnx/tokenizer.model"
    "urchade/gliner_multi-v2.1/onnx/model.onnx"
    "urchade/gliner_multi-v2.1/onnx/model.onnx_data"
    "urchade/gliner_multi-v2.1/onnx/spm.model"
    "baai/bge-reranker-v2-m3/onnx/model.onnx"
    "baai/bge-reranker-v2-m3/onnx/model.onnx_data"
    "baai/bge-reranker-v2-m3/onnx/sentencepiece.bpe.model"
)

for model in "${modelList[@]}"
do
    pathLocal="${pathModel}${model/\/onnx\///}"

    if [ ! -f "${pathLocal}" ]
    then
        echo "Download onnx: ${pathLocal}"

        mkdir -p "$(dirname "${pathLocal}")"

        if ! curl -fsSL "${urlModel}${model%%/*}/resolve/main/${model#*/}" -o "${pathLocal}"
        then
            echo "Skip onnx - ${pathLocal}: download failed."

            rm -f "${pathLocal}"
        fi
    fi
done

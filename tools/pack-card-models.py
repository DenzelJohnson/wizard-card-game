"""Pack StackyKit model-v13 ONNX release for the web scanner.

uv run --with onnx python tools/pack-card-models.py path/to/stacky-v13-onnx.zip
"""

import hashlib
import io
import sys
import zipfile
from pathlib import Path

import numpy as np
import onnx
from onnx import helper, numpy_helper


def resize_detector(graph, side=576):
    # Fully convolutional. Narrow the detector's feature maps and coordinate
    # grid for phone CPUs. Rank/suit crops still use the original photo.
    for item in [*graph.input, *graph.output]:
        for dim in item.type.tensor_type.shape.dim[2:]:
            dim.dim_value = dim.dim_value * side // 960
    for node in graph.node:
        if node.op_type == "Constant":
            t = node.attribute[0].t
            a = numpy_helper.to_array(t)
            if a.flat[0] in (60, 120, 240, 960):
                t.CopyFrom(numpy_helper.from_array(np.asarray(a * side / 960, dtype=a.dtype)))
    for t in graph.initializer:
        if t.name in ("gx", "gy"):
            a = numpy_helper.to_array(t)[:, :, : side // 4, : side // 4]
            t.CopyFrom(numpy_helper.from_array(a, t.name))


def pack(model):
    # Per-output-channel weight quantization. Keep activations, biases and
    # model I/O in float32 so this runs with ordinary browser WASM operators.
    graph = model.graph
    unpack = []
    for tensor in list(graph.initializer):
        if (
            tensor.name in ("gx", "gy")
            or len(tensor.dims) < 2
            or tensor.data_type != onnx.TensorProto.FLOAT
        ):
            continue
        weights = numpy_helper.to_array(tensor)
        if weights.size < 256:
            continue
        scale = np.maximum(abs(weights).reshape(len(weights), -1).max(axis=1) / 127, 1e-10)
        quantized = np.rint(weights / scale.reshape((-1,) + (1,) * (weights.ndim - 1)))
        name = tensor.name
        args = []
        for suffix, values in [
            ("q", quantized.astype(np.int8)),
            ("scale", scale),
            ("zero", np.zeros_like(scale, dtype=np.int8)),
        ]:
            args.append(name + "_" + suffix)
            graph.initializer.append(numpy_helper.from_array(values, args[-1]))
        graph.initializer.remove(tensor)
        unpack.append(helper.make_node("DequantizeLinear", args, [name], axis=0))
    for node in reversed(unpack):
        graph.node.insert(0, node)
    onnx.checker.check_model(model)
    return model


if __name__ == "__main__":
    data = Path(sys.argv[1]).read_bytes()
    if (
        hashlib.sha256(data).hexdigest()
        != "0c3e76bf14290dea3c40701257acbe75356eaf2308b40686777f1c3d13ea2fea"
    ):
        raise ValueError("Expected the StackyKit v13 ONNX release")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for file in ("detector.onnx", "reader.onnx", "check.onnx"):
            model = onnx.load_from_string(archive.read("stacky-v13-onnx/" + file))
            if file == "detector.onnx":
                resize_detector(model.graph)
            onnx.save(pack(model), Path("public/cards-v13") / file)

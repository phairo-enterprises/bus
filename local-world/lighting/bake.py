"""Persistent Vulkan ray-query sampler for moving actors. Exchanges one bounded JSON batch per line."""

import json
import math
import os
from pathlib import Path
import sys

# Some drivers log from native code when imported. Reserve the original
# stdout pipe for responses and send all library output to stderr.
reply = os.fdopen(os.dup(1), "w", encoding="utf-8", buffering=1)
os.dup2(2, 1)

import numpy as np
import slangpy as gpu


def vector(values, size):
    return (isinstance(values, list) and len(values) == size and
            all(type(v) in (int, float) and math.isfinite(v) for v in values))


def create_device():
    for adapter in gpu.Device.enumerate_adapters(gpu.DeviceType.vulkan):
        try:
            device = gpu.Device(type=gpu.DeviceType.vulkan, adapter_luid=adapter.luid,
                                compiler_options={"include_paths": [Path(__file__).parent]})
            if device.has_feature(gpu.Feature.ray_query):
                print(f"Lighting ray queries: {adapter.name}", file=sys.stderr)
                return device, adapter.name
        except RuntimeError:
            continue
    raise RuntimeError("No Vulkan ray-query device is available")


def accelerate(device, kind, inputs):
    desc = gpu.AccelerationStructureBuildDesc({"inputs": inputs})
    sizes = device.get_acceleration_structure_sizes(desc)
    scratch = device.create_buffer(size=sizes.scratch_size, usage=gpu.BufferUsage.unordered_access)
    result = device.create_acceleration_structure(kind=kind, size=sizes.acceleration_structure_size)
    encoder = device.create_command_encoder()
    encoder.build_acceleration_structure(desc=desc, dst=result, src=None, scratch_buffer=scratch)
    device.submit_command_buffer(encoder.finish())
    return result


class Sampler:
    def __init__(self):
        self.device, self.adapter = create_device()
        self.kernel = self.device.create_compute_kernel(self.device.load_program("bake.slang", ["main"]))
        self.revision = None

    def scene(self, triangles):
        positions, surfaces = [], []
        for t in triangles:
            v, rgb, alpha, width = t["vertices"], t["color"], t["opacity"], t["thickness"]
            if (not vector(v, 9) or not vector(rgb, 3) or min(rgb) < 0 or max(rgb) > 1 or
                    not vector([alpha, width], 2) or not 0 <= alpha <= 1 or width < 0):
                raise ValueError("Invalid static lighting triangle")
            if alpha == 0:
                continue
            a, b, c = np.array(v, dtype=np.float64).reshape(3, 3)
            n = np.cross(b - a, c - a)
            length = np.linalg.norm(n)
            if length == 0:
                continue
            positions.extend(v)
            surfaces.extend([rgb + [alpha], list(n / length) + [width]])
        if not positions:
            return None

        vb = self.device.create_buffer(data=np.array(positions, dtype=np.float32),
                                       usage=gpu.BufferUsage.acceleration_structure_build_input)
        geometry = gpu.AccelerationStructureBuildInputTriangles({
            "vertex_buffers": [vb], "vertex_format": gpu.Format.rgb32_float,
            "vertex_count": len(positions) // 3, "vertex_stride": 12,
            "flags": gpu.AccelerationStructureGeometryFlags.opaque,
        })
        bottom = accelerate(self.device, gpu.AccelerationStructureKind.bottom_level, [geometry])
        instances = self.device.create_acceleration_structure_instance_list(1)
        instances.write(0, {"transform": gpu.float3x4.identity(), "instance_mask": 255,
                            "acceleration_structure": bottom.handle})
        top = accelerate(self.device, gpu.AccelerationStructureKind.top_level, [instances.build_input_instances()])
        traits = self.device.create_buffer(data=np.array(surfaces, dtype=np.float32), struct_size=16,
                                           usage=gpu.BufferUsage.shader_resource)
        # A TLAS contains a device reference to the BLAS.
        return top, bottom, traits

    def bake(self, job):
        revision, probes = job["revision"], job["probes"]
        count = 16
        if not isinstance(probes, list) or not 1 <= len(probes) <= 16:
            raise ValueError("Invalid lighting probes")
        for probe in probes:
            if not vector(probe, 6) or math.hypot(*probe[3:]) < 1e-6:
                raise ValueError("Invalid lighting probe")
        if self.revision != revision:
            triangles = job.get("triangles")
            if not isinstance(triangles, list) or len(triangles) > 512:
                raise ValueError("Invalid static lighting scene")
            self.acceleration = self.scene(triangles)
            self.revision = revision
        if self.acceleration is None:
            return [[1.0, 1.0, 1.0] for _ in probes]

        seed = 0x811c9dc5
        for b in revision.encode("utf-8"):
            seed = ((seed ^ b) * 0x01000193) & 0xffffffff
        points = np.array(probes, dtype=np.float32).reshape(-1, 3)
        probe_buffer = self.device.create_buffer(data=np.pad(points, ((0, 0), (0, 1))), struct_size=16,
                                                 usage=gpu.BufferUsage.shader_resource)
        size = len(probes) * count
        result = self.device.create_buffer(element_count=size, struct_size=16,
                                           usage=gpu.BufferUsage.unordered_access)
        top, _, traits = self.acceleration
        self.kernel.dispatch(thread_count=[size, 1, 1], vars={
            "scene": top, "surfaces": traits, "probes": probe_buffer, "paths": result,
            "seed": seed, "firstSample": 0, "samplesPerProbe": count, "pathCount": size,
        })
        paths = result.to_numpy().view(np.float32).reshape(len(probes), count, 4)
        return paths[:, :, :3].mean(axis=1, dtype=np.float64).tolist()


if __name__ == "__main__":
    sampler = Sampler()
    for line in sys.stdin:
        try:
            output = {"rgb": sampler.bake(json.loads(line)), "adapter": sampler.adapter, "backend": "vulkan-ray-query"}
        except (ValueError, KeyError, TypeError, OverflowError, RuntimeError) as error:
            output = {"error": str(error)}
        print(json.dumps(output, allow_nan=False), file=reply, flush=True)

// Keep path sampling and distance units in sync with plate/lighting-worker.js.
RaytracingAccelerationStructure scene;
StructuredBuffer<float4> surfaces; // Two float4s per triangle: linear RGB/opacity, normal/thickness.
StructuredBuffer<float4> probes;   // Position followed by normal.
RWStructuredBuffer<float4> paths;
uint seed, firstSample, samplesPerProbe, pathCount;

uint mixBits(uint x) {
    x = (x ^ (x >> 16)) * 0x7feb352d;
    x = (x ^ (x >> 15)) * 0x846ca68b;
    return x ^ (x >> 16);
}

float uniformSample(uint pathSeed, inout uint dimension) {
    dimension += 1;
    return float(mixBits(pathSeed + dimension * 0x9e3779b9) >> 8) / 16777216.0;
}

float3 hemisphere(float3 n, uint pathSeed, inout uint dimension) {
    float radius = sqrt(uniformSample(pathSeed, dimension));
    float angle = 6.28318530718 * uniformSample(pathSeed, dimension);
    float3 axis = abs(n.y) < 0.9 ? float3(0,1,0) : float3(1,0,0);
    float3 t = normalize(cross(axis, n));
    return t * (radius * cos(angle)) + cross(n,t) * (radius * sin(angle))
        + n * sqrt(max(0.0, 1.0 - radius * radius));
}

float3 tracePath(uint probe, uint index) {
    uint pathSeed = mixBits(seed ^ ((probe+1) * 0x85ebca6b) ^ index);
    uint dimension = 0;
    float3 n = normalize(probes[2*probe+1].xyz);
    RayDesc ray;
    ray.Origin = probes[2*probe].xyz + n * 0.04;
    ray.Direction = hemisphere(n, pathSeed, dimension);
    ray.TMin = 0.04;
    ray.TMax = 144.0;
    float3 energy = float3(1);
    int bounces = 0;
    for (int eventIndex=0; eventIndex<10; ++eventIndex) {
        RayQuery<RAY_FLAG_FORCE_OPAQUE | RAY_FLAG_SKIP_PROCEDURAL_PRIMITIVES> q;
        q.TraceRayInline(scene, 0, 0xff, ray);
        while (q.Proceed()) {}
        if (q.CommittedStatus() != COMMITTED_TRIANGLE_HIT) return energy;
        uint idx = 2 * q.CommittedPrimitiveIndex();
        float4 pigment = surfaces[idx], shape = surfaces[idx+1];
        n = dot(shape.xyz, ray.Direction) > 0 ? -shape.xyz : shape.xyz;
        ray.Origin += ray.Direction * q.CommittedRayT();
        float travel = 1 + shape.w / (29 * max(0.2, -dot(n,ray.Direction)));
        if (uniformSample(pathSeed, dimension) < pow(1-pigment.w, travel)) {
            ray.Origin += ray.Direction * 0.04;
            continue;
        }
        if (++bounces > 2) break;
        energy *= 0.82 * pigment.rgb;
        ray.Origin += n * 0.04;
        ray.Direction = hemisphere(n, pathSeed, dimension);
    }
    return float3(0);
}

[shader("compute")]
[numthreads(64,1,1)]
void main(uint3 tid: SV_DispatchThreadID) {
    uint index = tid.x;
    if (index < pathCount)
        paths[index] = float4(tracePath(index / samplesPerProbe, firstSample + index % samplesPerProbe),0);
}

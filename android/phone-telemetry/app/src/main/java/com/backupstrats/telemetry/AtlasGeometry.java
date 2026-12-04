package com.backupstrats.telemetry;

/** Local metric coordinates are east, up, north. Camera bearings are clockwise from north. */
final class AtlasGeometry {
    static final int UNITS_PER_METRE = 29;
    static final double PANEL_DEPTH = 3.0;
    static final class Pose {
        final double east, north, height, yaw, fov, aspect, uncertainty;
        Pose(double east, double north, double height, double bearingDegrees, double fovDegrees,
             int width, int heightPx, double uncertainty) {
            this.east = east;
            this.north = north;
            this.height = height;
            yaw = Math.toRadians(bearingDegrees);
            fov = Math.tan(Math.toRadians(fovDegrees) / 2);
            aspect = (double) heightPx / width;
            this.uncertainty = uncertainty;
        }
        double[] ray(double u, double v) {
            double right = (2 * u - 1) * fov;
            return new double[]{Math.sin(yaw) + right * Math.cos(yaw),
                (1 - 2 * v) * fov * aspect, Math.cos(yaw) - right * Math.sin(yaw)};
        }
        double[] at(double[] ray, double depth) {
            return new double[]{east + depth * ray[0], height + depth * ray[1], north + depth * ray[2]};
        }
    }

    // Intersect horizontally, then validate the independent vertical coordinate in both images.
    // Near-parallel rays, uncertain origins and points behind a lens cannot constrain a surface.
    static double[] triangulate(Pose a, double au, double av, Pose b, double bu, double bv) {
        double dx = b.east - a.east, dz = b.north - a.north;
        if (!Double.isFinite(a.uncertainty + b.uncertainty)
                || Math.hypot(dx, dz) < Math.max(0.5, a.uncertainty + b.uncertainty)) return null;
        double[] ar = a.ray(au, av), br = b.ray(bu, bv);
        double cross = ar[0] * br[2] - ar[2] * br[0];
        if (Math.abs(cross) < 0.12 * Math.hypot(ar[0], ar[2]) * Math.hypot(br[0], br[2])) return null;
        double at = (dx * br[2] - dz * br[0]) / cross;
        double bt = (dx * ar[2] - dz * ar[0]) / cross;
        if (!(at >= 0.25 && bt >= 0.25 && at <= 100 && bt <= 100)) return null;
        double[] first = a.at(ar, at), second = b.at(br, bt);
        double mismatch = Math.abs(first[1] - second[1]);
        // At most 2.5% of image height reprojection error in either view.
        if (mismatch > 0.05 * Math.min(at * a.aspect * a.fov, bt * b.aspect * b.fov)) return null;
        first[1] = (first[1] + second[1]) / 2;
        return first;
    }

    static int[] toPlate(double[] point, Pose origin) {
        return new int[]{(int)Math.round((point[0] - origin.east) * UNITS_PER_METRE),
            (int)Math.round(point[1] * UNITS_PER_METRE),
            (int)Math.round((origin.north - point[2]) * UNITS_PER_METRE)};
    }
    static boolean triangle(int[] a, int[] b, int[] c) {
        long ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
        long bx = c[0] - a[0], by = c[1] - a[1], bz = c[2] - a[2];
        return ax * by != ay * bx || ay * bz != az * by || az * bx != ax * bz;
    }
    private AtlasGeometry() {}
}

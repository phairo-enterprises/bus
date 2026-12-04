package com.backupstrats.telemetry;

import java.util.List;
import java.util.Map;

/** A person identifies a blocked footprint and which side the observed walk occupied. */
final class PatrolBarrier {
    final double west, east, south, north;
    final String side;

    PatrolBarrier(double west, double east, double south, double north, String side) {
        if (!(west < east && south < north) || east - west > 10000 || north - south > 10000 ||
                !("east".equals(side) || "west".equals(side) || "north".equals(side) || "south".equals(side)))
            throw new IllegalArgumentException("Check the blocked footprint and its walkable side");
        this.west = west; this.east = east; this.south = south; this.north = north; this.side = side;
    }

    // Intersect the interiors of both slab intervals. A tangent to an edge is feasible.
    private boolean crosses(double x, double y, double u, double v) {
        double lo = 0, hi = 1;
        double dx = u-x, dy = v-y;
        if (dx == 0) {
            if (x <= west || x >= east) return false;
        } else {
            double a=(west-x)/dx, b=(east-x)/dx;
            lo=Math.max(lo,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b));
        }
        if (dy == 0) {
            if (y <= south || y >= north) return false;
        } else {
            double a=(south-y)/dy, b=(north-y)/dy;
            lo=Math.max(lo,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b));
        }
        return lo < hi;
    }

    private static double number(Map<String,Object> p, String key) {
        return ((Number)p.get(key)).doubleValue();
    }
    private static boolean tagged(Map<String,Object> p, String key) { return Boolean.TRUE.equals(p.get(key)); }

    // Recover the same continuous provisional run that the motion model can rebase.
    // Leave the length, timing and ordering of observed strides intact.
    double[] correction(List<Map<String,Object>> path, long t) {
        int at = 0;
        while (at < path.size() && number(path.get(at),"timeMs") < t) at++;
        if (at == path.size()) return null;
        Map<String,Object> p = path.get(at);
        double x = number(p,"xMetres"), y = number(p,"zMetres");
        boolean between = number(p,"timeMs") != t;
        if (tagged(p,"confirmed")) return null;
        if (between) {
            if (at == 0 || tagged(p,"segmentStart")) return null;
            Map<String,Object> prev = path.get(at-1);
            double f = (t-number(prev,"timeMs"))/(number(p,"timeMs")-number(prev,"timeMs"));
            x = number(prev,"xMetres")+(x-number(prev,"xMetres"))*f;
            y = number(prev,"zMetres")+(y-number(prev,"zMetres"))*f;
        }
        int first = at, last = at;
        while (first > 0 && !tagged(path.get(first),"segmentStart") && !tagged(path.get(first-1),"confirmed")) first--;
        while (last+1 < path.size() && !tagged(path.get(last+1),"segmentStart") && !tagged(path.get(last+1),"confirmed")) last++;
        double minX=x, maxX=x, minY=y, maxY=y, prevX=0, prevY=0;
        boolean collision=false, hasStride=false;
        for (int i=first; i<=last; i++) {
            Map<String,Object> q=path.get(i);
            String mode=(String)q.get("mode");
            if ("vehicle".equals(mode) || tagged(q,"confirmed")) return null;
            hasStride |= "walk".equals(mode) || "run".equals(mode);
            double a=number(q,"xMetres"), b=number(q,"zMetres");
            collision |= crosses(i==first?a:prevX,i==first?b:prevY,a,b);
            minX=Math.min(minX,a); maxX=Math.max(maxX,a);
            minY=Math.min(minY,b); maxY=Math.max(maxY,b);
            prevX=a; prevY=b;
        }
        if (!collision || !hasStride) return null;
        switch (side) {
            case "east": x+=east-minX; break;
            case "west": x+=west-maxX; break;
            case "north": y+=north-minY; break;
            default: y+=south-maxY;
        }
        return new double[]{x,y};
    }
}

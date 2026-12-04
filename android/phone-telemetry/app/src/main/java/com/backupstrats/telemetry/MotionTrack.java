package com.backupstrats.telemetry;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** One session, one Android elapsed-realtime clock. Public distances are metres east/north. */
public final class MotionTrack {
    // Android sensors, passive scans and GNSS deliver on different schedules. Replay only the
    // short observation window in event time. The checkpoint keeps older raw fixes out of memory.
    private interface Apply { boolean to(Core state); }
    private static final class Observation {
        final long t;
        final int kind;
        final Apply apply;
        Observation(long t, int kind, Apply apply) { this.t=t; this.kind=kind; this.apply=apply; }
    }
    private final List<Observation> pending = new ArrayList<>();
    private final Core checkpoint = new Core();
    private Core live = new Core();
    private long generation, through = -1;

    private boolean record(long t, int kind, Apply apply) {
        if (t < 0 || t <= through || (!pending.isEmpty() && pending.get(pending.size()-1).t - t > 20000)) return false;
        int pos = pending.size();
        while (pos > 0) {
            Observation prev = pending.get(pos - 1);
            if (prev.t < t || (prev.t == t && prev.kind <= kind)) break;
            pos--;
        }
        if (kind != 4) {
            for (int i = pos - 1; i >= 0 && pending.get(i).t == t; i--)
                if (pending.get(i).kind == kind) return false;
        }
        Observation entry = new Observation(t, kind, apply);
        if (pos == pending.size()) {
            long rev = live.revision;
            if (!apply.to(live)) return false;
            if (live.revision != rev) generation++;
            pending.add(entry);
        } else {
            Core candidate = new Core(checkpoint);
            for (int i=0; i<pos; i++) pending.get(i).apply.to(candidate);
            if (!apply.to(candidate)) return false;
            for (int i=pos; i<pending.size(); i++) pending.get(i).apply.to(candidate);
            live = candidate;
            pending.add(pos, entry);
            generation++;
        }
        long newest = pending.get(pending.size()-1).t;
        while (pending.size() > 192 || newest-pending.get(0).t > 20000) {
            Observation old = pending.remove(0);
            old.apply.to(checkpoint);
            through = old.t;
        }
        return true;
    }
    public synchronized boolean step(long ms, int count) { return record(ms,0,s->s.step(ms,count)); }
    /** An observation-time marker provides a point for exports and media association. */
    public synchronized boolean mark(long ms) { return record(ms,-1,s->s.mark(ms)); }
    public synchronized boolean gps(long ms,double lat,double lon,double accuracy,double speed,double bearing) {
        return record(ms,2,s->s.gps(ms,lat,lon,accuracy,speed,bearing));
    }
    public synchronized boolean heading(long ms,double degrees) { return record(ms,1,s->s.heading(ms,degrees)); }
    public synchronized boolean vehicle(long ms,double x,double z) { return record(ms,1,s->s.vehicle(ms,x,z)); }
    public synchronized boolean wifi(long ms,String[] tokens) {
        if (tokens == null || tokens.length > 128) return false;
        String[] copy = tokens.clone();
        return record(ms,3,s->s.wifi(ms,copy));
    }
    public synchronized boolean confirm(long ms,double x,double z,String hash) {
        return record(Math.max(ms,live.current.t),4,s->s.correct(ms,x,z,hash,true));
    }
    public synchronized boolean constrain(long ms,double x,double z,String hash) {
        return record(Math.max(ms,live.current.t),4,s->s.correct(ms,x,z,hash,false));
    }
    public synchronized List<Map<String,Object>> savedPlaces() { return live.savedPlaces(); }
    public synchronized void loadPlaces(List<Map<String,Object>> rows) {
        checkpoint.loadPlaces(rows); live.loadPlaces(rows);
    }
    public synchronized Map<String,Object> snapshot(long now) {
        Map<String,Object> m=live.snapshot(now); m.put("revision",generation); return m;
    }
    public synchronized List<Map<String,Object>> recentPath() { return recentPath(Integer.MAX_VALUE); }
    public synchronized List<Map<String,Object>> recentPath(int limit) {
        List<Map<String,Object>> rows=live.recentPath(limit);
        for (Map<String,Object> row:rows) row.put("revision",generation);
        return rows;
    }
    public synchronized Map<String,Object> traversal() { return live.traversal(); }

    private static final class Core {
    private static final long WINDOW_MS = 180_000;
    private static final long GAP_MS = 30_000;
    private static final long COURSE_MS = 12_000;
    private static final double EARTH_M = 6_371_008.8;
    private static final double LIMIT_M = 40_100_000;
    private static final int PLACE_LIMIT = 128;
    private static final long UNKNOWN = -1;
    private static final class Point {
        long t, x, z, steps;
        long courseTime = UNKNOWN, speedTime = UNKNOWN;
        double radius = 0, speed = Double.NaN, course = Double.NaN;
        String mode = "unknown", source = "origin", hash;
        boolean start, confirmed, provisional;
        long legX, legZ;
        double guess;
        Point() {}
        Point(Point p) {
            t = p.t; x = p.x; z = p.z; steps = p.steps; radius = p.radius;
            speed = p.speed; speedTime = p.speedTime; course = p.course; courseTime = p.courseTime;
            mode = p.mode; source = p.source; hash = p.hash;
            legX=p.legX; legZ=p.legZ; guess=p.guess;
        }
    }
    private static final class Place {
        Set<String> tokens;
        double lat = Double.NaN, lon = Double.NaN, x, z, radius;
        boolean located;
    }
    private final List<Point> points = new ArrayList<>();
    private final List<Place> places = new ArrayList<>();
    private Point current = new Point();
    private long revision, lastStep = UNKNOWN, vehicleAt = UNKNOWN;
    private long lastTrusted = UNKNOWN;
    private double trustedX, trustedZ, trustedRadius;
    private boolean hasGeo;
    private double lat0, lon0, x0, z0;
    private double cadence = Double.NaN;
    private long footSpeedAt = UNKNOWN;
    private double footSpeed;
    private final Set<String> hashes = new java.util.HashSet<>();
    Core() {}
    Core(Core base) {
        for (Point p : base.points) {
            Point q = new Point(p); q.start=p.start; q.confirmed=p.confirmed; q.provisional=p.provisional;
            points.add(q);
        }
        if (!points.isEmpty()) current=points.get(points.size()-1);
        for (Place p : base.places) {
            Place q=new Place(); q.tokens=p.tokens; q.lat=p.lat; q.lon=p.lon; q.radius=p.radius;
            q.x=p.x; q.z=p.z; q.located=p.located; places.add(q);
        }
        revision=base.revision; lastStep=base.lastStep; vehicleAt=base.vehicleAt; cadence=base.cadence;
        lastTrusted=base.lastTrusted; trustedX=base.trustedX; trustedZ=base.trustedZ; trustedRadius=base.trustedRadius;
        hasGeo=base.hasGeo; lat0=base.lat0; lon0=base.lon0; x0=base.x0; z0=base.z0;
        footSpeedAt=base.footSpeedAt; footSpeed=base.footSpeed;
        hashes.addAll(base.hashes);
    }

    private static boolean fresh(long now, long then, long age) {
        return then != UNKNOWN && now >= then && now - then <= age;
    }
    private static boolean validPosition(double value) {
        return Double.isFinite(value) && Math.abs(value) <= LIMIT_M;
    }
    private static boolean validGeo(double lat, double lon) {
        return Double.isFinite(lat) && Math.abs(lat) <= 90 && Double.isFinite(lon) && Math.abs(lon) <= 180;
    }
    private static double metres(long mm) { return mm / 1000.0; }
    private boolean inOrder(long ms) { return ms >= 0 && (points.isEmpty() || ms >= current.t); }
    private static double wrap(double a) { return ((a + 540) % 360 + 360) % 360 - 180; }
    private boolean gap(long ms) { return !points.isEmpty() && ms - current.t > GAP_MS; }
    private Point next(long ms) {
        Point p = new Point(current);
        p.t = ms;
        p.start = points.isEmpty() || gap(ms);
        if (!points.isEmpty() && current.t == ms) {
            p.start = current.start;
            p.confirmed = current.confirmed;
        }
        return p;
    }
    private void put(Point p) {
        if (!points.isEmpty() && current.t == p.t) points.set(points.size() - 1, p);
        else points.add(p);
        current = p;
        while (points.size() > 768 || (points.size() > 1 && p.t - points.get(0).t > WINDOW_MS))
            points.remove(0);
    }
    private void trust(Point p) {
        lastTrusted = p.t; trustedX = metres(p.x); trustedZ = metres(p.z); trustedRadius = p.radius;
    }
    private void setGeo(double lat, double lon, Point point) {
        lat0 = lat; lon0 = lon; x0 = metres(point.x); z0 = metres(point.z); hasGeo = true;
    }
    private double lonScale() { return EARTH_M * Math.cos(Math.toRadians(lat0)); }
    private double east(double lon) { return x0 + Math.toRadians(wrap(lon - lon0)) * lonScale(); }
    private double north(double lat) { return z0 + Math.toRadians(lat - lat0) * EARTH_M; }
    private static void setSpeed(Point p, double speed) { p.speed = speed; p.speedTime = p.t; }
    private static void setCourse(Point p, double course) {
        p.course = (course % 360 + 360) % 360; p.courseTime = p.t;
    }
    boolean mark(long ms) {
        if (!inOrder(ms)) return false;
        Point p=next(ms); p.source="session-marker"; p.legX=0; p.legZ=0;
        put(p); return true;
    }

    /** Aggregate counter deltas are supported. A long-batched count cannot establish instantaneous cadence. */
    public synchronized boolean step(long ms, int count) {
        if (!inOrder(ms) || count < 1 || count > 10000 || lastStep == ms) return false;
        Point p = next(ms);
        p.steps += count;
        double rate = lastStep == UNKNOWN || ms == lastStep ? Double.NaN : count * 1000.0 / (ms - lastStep);
        boolean regular = fresh(ms, lastStep, 6000) && rate >= 0.4 && rate <= 5;
        cadence = regular ? (Double.isFinite(cadence) ? 0.5 * cadence + 0.5 * rate : rate) : Double.NaN;
        boolean recentVehicle = "vehicle".equals(current.mode) && fresh(ms, vehicleAt, 5000);
        boolean leavingVehicle = "vehicle".equals(current.mode);
        boolean footConfirmed = lastStep > vehicleAt && regular;
        lastStep = ms;
        if (recentVehicle && !footConfirmed) {
            p.source = "step-during-vehicle";
            put(p);
            return true;
        }
        boolean directSpeed = !leavingVehicle && fresh(ms,footSpeedAt,3000);
        boolean running = directSpeed ? footSpeed >= 2.7 : Double.isFinite(cadence) && cadence >= 2.65;
        double stride = running ? 1.10 : 0.72;
        if (directSpeed && regular) stride=Math.min(2.8,Math.max(0,footSpeed/cadence));
        double distance = stride * count;
        p.mode = running ? "run" : "walk";
        p.source = "step";
        if (directSpeed) { p.speed=footSpeed; p.speedTime=footSpeedAt; }
        else if (regular) setSpeed(p, cadence * stride);
        else { p.speed = Double.NaN; p.speedTime = UNKNOWN; }
        if (fresh(ms, p.courseTime, COURSE_MS) && !leavingVehicle) {
            double radians = Math.toRadians(p.course);
            p.x += Math.round(1000 * distance * Math.sin(radians));
            p.z += Math.round(1000 * distance * Math.cos(radians));
            p.radius += distance * 0.35;
        } else {
            // Advance a provisional avatar even before its orientation in the world is observable.
            p.guess = leavingVehicle || !Double.isFinite(p.course) ? 0 : p.course;
            double rad = Math.toRadians(p.guess);
            p.legX=Math.round(distance*1000*Math.sin(rad)); p.legZ=Math.round(distance*1000*Math.cos(rad));
            p.x += p.legX; p.z += p.legZ;
            p.radius += 2*distance;
            p.provisional=true; p.source="step-estimate"; p.courseTime=UNKNOWN;
        }
        put(p);
        return true;
    }

    /** Bearing must describe a travel direction, never just the orientation of the handset. */
    public synchronized boolean heading(long ms, double degrees) {
        if (!inOrder(ms) || !Double.isFinite(degrees)) return false;
        orientProvisional(ms,degrees);
        Point p = next(ms); setCourse(p, degrees); p.source = "travel-heading"; put(p); return true;
    }

    /** Rotate a provisional suffix about its starting position. A camera pan never supplies this course. */
    private int provisionalStart() {
        int first=points.size()-1;
        while (first>0 && !points.get(first).start && points.get(first-1).provisional
                && !points.get(first-1).confirmed) first--;
        return first;
    }
    private void orientProvisional(long ms,double degrees) {
        if (!current.provisional || gap(ms) || !Double.isFinite(degrees)) return;
        int first=provisionalStart();
        Point start=points.get(first);
        long x=start.x-start.legX, z=start.z-start.legZ;
        for (int i=first;i<points.size();i++) {
            Point p=points.get(i);
            double length=Math.hypot(p.legX,p.legZ);
            double rad=Math.toRadians(degrees);
            p.legX=Math.round(length*Math.sin(rad)); p.legZ=Math.round(length*Math.cos(rad));
            x+=p.legX; z+=p.legZ; p.x=x; p.z=z;
            p.provisional=false; p.guess=degrees; p.source="step-course-estimate";
        }
        revision++;
    }
    private void alignProvisionalToPlace(long ms, Place place) {
        if (!current.provisional || gap(ms)) return;
        int first=provisionalStart();
        Point start=points.get(first);
        double east=place.x-metres(start.x-start.legX);
        double north=place.z-metres(start.z-start.legZ);
        if (Math.hypot(east,north)>2*place.radius)
            orientProvisional(ms,Math.toDegrees(Math.atan2(east,north)));
        long dx=Math.round(place.x*1000)-current.x, dz=Math.round(place.z*1000)-current.z;
        if (dx==0 && dz==0) return;
        for (int i=first;i<points.size();i++) {
            Point p=points.get(i); p.x+=dx; p.z+=dz;
            p.provisional=false; p.source="step-wifi-estimate";
        }
        points.get(first).start=true;
        revision++;
    }

    /** The initial fix registers geographic offsets to the current local frame. */
    public synchronized boolean gps(long ms, double lat, double lon, double accuracy,
                                    double speed, double bearing) {
        if (!inOrder(ms) || !validGeo(lat, lon) || !Double.isFinite(accuracy)
                || accuracy <= 0 || accuracy > 10_000) return false;
        boolean measuredSpeed = Double.isFinite(speed) && speed >= 0 && speed <= 150;
        if (measuredSpeed && speed >= 0.8 && Double.isFinite(bearing)) orientProvisional(ms,bearing);
        Point p = next(ms);
        boolean firstFix = !hasGeo;
        if (!hasGeo) setGeo(lat, lon, p);
        double dx = east(lon) - metres(p.x), dz = north(lat) - metres(p.z);
        double innovation = Math.hypot(dx, dz);
        if (innovation > 100_000) {
            // A local tangent plane has limited extent. Preserve the gap in the derived trace.
            p.start = true; setGeo(lat, lon, p); dx = 0; dz = 0; innovation = 0;
            for (Place place : places) place.located = false;
        }
        double prior = Math.max(2, p.radius);
        if (!points.isEmpty()) {
            double elapsed = (ms - current.t) / 1000.0;
            double drift = "vehicle".equals(p.mode) ? 50 : 5;
            prior += Math.min(1_000, elapsed * drift);
        }
        // GPS fixes share bias with preceding fixes. Keep the reported radius as an uncertainty floor.
        double gain = prior * prior / (prior * prior + accuracy * accuracy);
        if (fresh(ms, lastTrusted, 8000) && "patrol".equals(current.source) && innovation <= accuracy + trustedRadius)
            gain = 0;
        p.x += Math.round(dx * gain * 1000); p.z += Math.round(dz * gain * 1000);
        p.radius = firstFix ? accuracy : Math.min(prior, Math.max(accuracy, innovation * (1 - gain)));
        if (innovation * gain > Math.max(30, prior + accuracy)) p.start = true;
        if (measuredSpeed) {
            setSpeed(p, speed);
            if (fresh(ms,lastStep,5000) && !("vehicle".equals(current.mode)) && speed < 12) {
                footSpeedAt=ms; footSpeed=speed;
                p.mode=speed<0.25 ? "still" : (speed>=2.7 ? "run" : "walk");
            }
            if (Double.isFinite(bearing) && speed >= 0.8) setCourse(p, bearing);
            if (!fresh(ms, lastStep, 5000)) {
                if (speed < 0.4) p.mode = "still";
                else if ("vehicle".equals(current.mode) || speed >= 12) p.mode = "vehicle";
                else p.mode = "unknown"; // Speed alone cannot distinguish a bicycle, a jog or a slow car.
            }
        }
        p.source = "gps";
        put(p);
        if (accuracy <= 15 && p.radius <= 20 && !("vehicle".equals(p.mode))) trust(p);
        return true;
    }

    /** Input is an observed Comma position already registered to this same pedestrian frame. */
    public synchronized boolean vehicle(long ms, double xMetres, double zMetres) {
        if (!inOrder(ms) || !validPosition(xMetres) || !validPosition(zMetres)) return false;
        Point p = next(ms);
        double dx = xMetres - metres(current.x), dz = zMetres - metres(current.z);
        double distance = Math.hypot(dx, dz);
        if ("vehicle".equals(current.mode) && fresh(ms, vehicleAt, 5000) && ms > vehicleAt) {
            double speed = distance * 1000 / (ms - vehicleAt);
            if (speed <= 150) {
                setSpeed(p, speed);
                if (distance >= 2) setCourse(p, Math.toDegrees(Math.atan2(dx, dz)));
            } else p.start = true;
        } else {
            p.speedTime = UNKNOWN; p.courseTime = UNKNOWN;
            if (distance > Math.max(15, p.radius)) p.start = true;
        }
        p.x = Math.round(xMetres * 1000); p.z = Math.round(zMetres * 1000);
        p.radius = Math.max(1, Math.min(25, p.radius)); p.mode = "vehicle"; p.source = "vehicle";
        vehicleAt = ms;
        footSpeedAt = UNKNOWN;
        put(p);
        return true;
    }

    /** Human/Patrol correction in session coordinates. Raw report bytes stay outside this model. */
    public synchronized boolean correct(long ms, double xMetres, double zMetres, String evidenceHash, boolean human) {
        if (ms < 0 || !validPosition(xMetres) || !validPosition(zMetres)
                || evidenceHash == null || !evidenceHash.matches("[0-9a-fA-F]{64}")) return false;
        if (!points.isEmpty() && ms < points.get(0).t) return false;
        if (!human && (points.isEmpty() || ms > current.t)) return false;
        String hash = evidenceHash.toLowerCase(Locale.ROOT);
        if (hashes.contains(hash)) return false;
        int at;
        if (points.isEmpty() || ms > current.t) {
            Point p = next(ms); put(p); at = points.size() - 1;
        } else {
            at = 0;
            while (points.get(at).t < ms) at++;
            Point right = points.get(at);
            if (right.t != ms) {
                if (right.start || at == 0) return false;
                Point left = points.get(at - 1), p = new Point(left);
                double f = (double) (ms - left.t) / (right.t - left.t);
                p.t = ms; p.x += Math.round((right.x - left.x) * f); p.z += Math.round((right.z - left.z) * f);
                points.add(at, p);
            } else if (right.confirmed && hash.equals(right.hash)) {
                return right.x == Math.round(xMetres * 1000) && right.z == Math.round(zMetres * 1000);
            }
        }
        Point anchor = points.get(at);
        if (!human && anchor.confirmed) return false;
        long dx = Math.round(xMetres * 1000) - anchor.x, dz = Math.round(zMetres * 1000) - anchor.z;
        int first = at, last = at;
        while (first > 0 && !points.get(first).start && !points.get(first - 1).confirmed) first--;
        while (last + 1 < points.size() && !points.get(last + 1).start && !points.get(last + 1).confirmed) last++;
        if (dx != 0 || dz != 0) {
            points.get(first).start = true;
            if (last + 1 < points.size()) points.get(last + 1).start = true;
        }
        for (int i = first; i <= last; i++) {
            Point p = points.get(i);
            p.x += dx; p.z += dz; p.hash = hash;
        }
        anchor.confirmed = human; anchor.provisional = false;
        anchor.source = human ? "patrol" : "patrol-barrier";
        if (human) anchor.radius = 1;
        if (human && (ms >= lastTrusted || last == points.size() - 1)) {
            trust(anchor);
        }
        if (last == points.size() - 1 && hasGeo) {
            x0 += metres(dx); z0 += metres(dz);
            for (Place place : places) if (Double.isFinite(place.lat)) place.located = false;
        }
        hashes.add(hash);
        revision++;
        return true;
    }

    private static Set<String> tokenSet(Collection<?> values) {
        Set<String> result = new TreeSet<>();
        for (Object o : values) {
            if (result.size() >= 32) break;
            if (o instanceof String && ((String)o).matches("[0-9a-fA-F]{16,128}"))
                result.add(((String)o).toLowerCase(Locale.ROOT));
        }
        return result;
    }
    private static double overlap(Set<String> a, Set<String> b) {
        int intersection = 0;
        for (String s : a) if (b.contains(s)) intersection++;
        return intersection < 2 ? 0 : (double)intersection / (a.size() + b.size() - intersection);
    }
    private boolean locate(Place p) {
        if (!p.located && hasGeo && validGeo(p.lat, p.lon)) {
            p.x = east(p.lon); p.z = north(p.lat);
            p.located = Math.hypot(p.x - x0, p.z - z0) <= 100_000;
        }
        return p.located;
    }
    private void addPlace(Place p) {
        if (places.size() == PLACE_LIMIT) places.remove(0);
        places.add(p);
    }

    /** Learn only next to independent evidence. Ambiguous learned fingerprints never snap a position. */
    public synchronized boolean wifi(long ms, String[] localTokens) {
        if (!inOrder(ms) || localTokens == null) return false;
        Set<String> tokens = tokenSet(java.util.Arrays.asList(localTokens));
        if (tokens.size() < 2) return false;
        if (!hasGeo) {
            Place candidate = null;
            for (Place p : places) if (!p.located && validGeo(p.lat,p.lon) && overlap(tokens,p.tokens)>=0.6) {
                if (candidate != null) {
                    double dy=EARTH_M*Math.toRadians(p.lat-candidate.lat);
                    double dx=EARTH_M*Math.cos(Math.toRadians(candidate.lat))*Math.toRadians(wrap(p.lon-candidate.lon));
                    if (Math.hypot(dx,dy)>p.radius+candidate.radius) return false;
                }
                candidate=p;
            }
            if (candidate != null) setGeo(candidate.lat,candidate.lon,current);
        }
        List<Place> matches = new ArrayList<>();
        for (Place p : places)
            if (overlap(tokens, p.tokens) >= 0.6 && locate(p)) matches.add(p);
        boolean learn = fresh(ms, lastTrusted, 8000)
            && Math.hypot(trustedX - metres(current.x), trustedZ - metres(current.z)) <= 4
            && !"vehicle".equals(current.mode);
        if (learn) {
            for (Place p : matches)
                if (Math.hypot(p.x - trustedX, p.z - trustedZ) < p.radius + trustedRadius + 6) return false;
            Place p = new Place();
            p.tokens = tokens; p.x = trustedX; p.z = trustedZ; p.located = true;
            p.radius = Math.max(6, trustedRadius + 4);
            if (hasGeo && Math.abs(lonScale()) > 1) {
                p.lat = lat0 + Math.toDegrees((p.z - z0) / EARTH_M);
                p.lon = wrap(lon0 + Math.toDegrees((p.x - x0) / lonScale()));
            }
            addPlace(p);
            return true;
        }
        if (matches.isEmpty()) return false;
        Place winner = matches.get(0);
        for (Place other : matches)
            if (Math.hypot(other.x - winner.x, other.z - winner.z) > winner.radius + other.radius) return false;
        if ("vehicle".equals(current.mode) && fresh(ms, vehicleAt, 5000)) return false;
        alignProvisionalToPlace(ms,winner);
        Point p = next(ms);
        double shift = Math.hypot(winner.x - metres(p.x), winner.z - metres(p.z));
        if (shift > Math.max(10, winner.radius + p.radius)) p.start = true;
        p.x = Math.round(winner.x * 1000); p.z = Math.round(winner.z * 1000);
        p.radius = winner.radius; p.source = "wifi"; put(p);
        return true;
    }

    public synchronized List<Map<String,Object>> savedPlaces() {
        List<Map<String,Object>> out = new ArrayList<>();
        for (Place p : places) if (validGeo(p.lat, p.lon)) {
            Map<String,Object> m = new HashMap<>();
            m.put("tokens", new ArrayList<>(p.tokens)); m.put("lat", p.lat); m.put("lon", p.lon);
            m.put("accuracyMetres", p.radius); out.add(m);
        }
        return out;
    }
    public synchronized void loadPlaces(List<Map<String,Object>> rows) {
        if (rows == null) return;
        for (Map<String,Object> m : rows) {
            if (m == null || !(m.get("tokens") instanceof Collection) || !(m.get("lat") instanceof Number)
                    || !(m.get("lon") instanceof Number) || !(m.get("accuracyMetres") instanceof Number)) continue;
            Place p = new Place(); p.tokens = tokenSet((Collection<?>)m.get("tokens"));
            p.lat = ((Number)m.get("lat")).doubleValue(); p.lon = ((Number)m.get("lon")).doubleValue();
            p.radius = ((Number)m.get("accuracyMetres")).doubleValue();
            if (p.tokens.size() >= 2 && validGeo(p.lat, p.lon) && p.radius >= 1 && p.radius <= 100)
                addPlace(p);
        }
    }

    private Map<String,Object> asMap(Point p, long now) {
        Map<String,Object> m = new LinkedHashMap<>();
        m.put("timeMs", p.t); m.put("xMetres", metres(p.x)); m.put("zMetres", metres(p.z));
        m.put("accuracyMetres", p.radius); m.put("steps", p.steps); m.put("revision", revision);
        m.put("source", p.source); m.put("reasonHash", p.hash); m.put("segmentStart", p.start);
        m.put("confirmed",p.confirmed);
        m.put("provisionalHeadingDegrees",p.provisional ? p.guess : null);
        boolean course = fresh(now, p.courseTime, COURSE_MS);
        m.put("headingDegrees", course ? p.course : null); m.put("hasDirection", course);
        boolean moving = fresh(now, p.t, 6000);
        m.put("speedMps", fresh(now, p.speedTime, 5000) ? p.speed : null);
        m.put("mode", moving ? p.mode : "unknown");
        return m;
    }
    public synchronized Map<String,Object> snapshot(long nowMs) { return asMap(current, nowMs); }
    List<Map<String,Object>> recentPath(int limit) {
        int count=Math.max(0,Math.min(limit,points.size()));
        List<Map<String,Object>> out = new ArrayList<>(count);
        for (int i=points.size()-count;i<points.size();i++) {
            Point p=points.get(i); out.add(asMap(p,p.t));
        }
        return out;
    }
    /** Browser interchange in relative integer milliseconds and local millimetres east/south. */
    public synchronized Map<String,Object> traversal() {
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("schema", "wf.phone.traversal.v1");
        List<Map<String,Object>> segments = new ArrayList<>();
        List<Map<String,Object>> samples = null;
        for (Point p : points) {
            if (p.start || samples == null) {
                samples = new ArrayList<>();
                segments.add(Collections.singletonMap("samples", samples));
            }
            Map<String,Object> m = new LinkedHashMap<>();
            m.put("t", p.t - points.get(0).t); m.put("x", p.x); m.put("z", -p.z);
            m.put("uncertaintyMm", Math.round(p.radius * 1000)); m.put("mode", p.mode);
            samples.add(m);
        }
        result.put("segments", segments); return result;
    }
    }
}

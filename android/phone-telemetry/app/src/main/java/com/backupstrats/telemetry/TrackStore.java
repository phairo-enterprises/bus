package com.backupstrats.telemetry;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.util.JsonWriter;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.File;
import java.io.IOException;
import java.io.Writer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Local metric frames. A new recording starts a new frame. */
final class TrackStore {
    static final int PAGE_STRIDE = 100000;
    private static SQLiteDatabase db;
    private TrackStore() {}

    static synchronized SQLiteDatabase open(Context context) {
        if (db != null && db.isOpen()) return db;
        File file = new File(context.getNoBackupFilesDir(), "traversal.sqlite");
        db = SQLiteDatabase.openOrCreateDatabase(file, null);
        db.enableWriteAheadLogging();
        db.execSQL("CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, epoch INTEGER, started INTEGER)");
        db.execSQL("CREATE TABLE IF NOT EXISTS points(session TEXT, t INTEGER, epoch INTEGER, x REAL, z REAL, accuracy REAL, speed REAL, mode TEXT, source TEXT, reason TEXT, revision INTEGER, steps INTEGER, cut INTEGER, PRIMARY KEY(session,t))");
        db.execSQL("CREATE INDEX IF NOT EXISTS points_epoch ON points(epoch)");
        db.execSQL("CREATE INDEX IF NOT EXISTS points_xy ON points(session,x,z)");
        db.execSQL("CREATE TABLE IF NOT EXISTS quality(session TEXT, t INTEGER, radius REAL, PRIMARY KEY(session,t))");
        db.execSQL("CREATE TABLE IF NOT EXISTS handoffs(session TEXT PRIMARY KEY, trip TEXT, segment INTEGER, sample INTEGER, t INTEGER)");
        db.execSQL("CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY, value TEXT)");
        return db;
    }

    static String start(Context c, long epoch, long elapsed) {
        String id = UUID.randomUUID().toString();
        open(c).execSQL("INSERT INTO sessions VALUES(?,?,?)", new Object[]{id, epoch, elapsed});
        return id;
    }

    static void save(Context c, String session, long epochOffset, List<Map<String,Object>> points, boolean replaceWindow) {
        SQLiteDatabase d = open(c);
        d.beginTransaction();
        try {
            if (replaceWindow && !points.isEmpty()) d.delete("points","session=? AND t BETWEEN ? AND ?",
                    new String[]{session,points.get(0).get("timeMs").toString(),points.get(points.size()-1).get("timeMs").toString()});
            for (Map<String,Object> p : points) {
                long t = ((Number)p.get("timeMs")).longValue();
                ContentValues v = new ContentValues();
                v.put("session", session);
                v.put("t", t);
                v.put("epoch", epochOffset + t);
                v.put("x", ((Number)p.get("xMetres")).doubleValue());
                v.put("z", ((Number)p.get("zMetres")).doubleValue());
                v.put("accuracy", ((Number)p.get("accuracyMetres")).doubleValue());
                if (p.get("speedMps") instanceof Number) v.put("speed", ((Number)p.get("speedMps")).doubleValue());
                v.put("mode", (String)p.get("mode"));
                v.put("source", (String)p.get("source"));
                v.put("reason", (String)p.get("reasonHash"));
                v.put("revision", ((Number)p.get("revision")).longValue());
                v.put("steps", ((Number)p.get("steps")).longValue());
                v.put("cut", Boolean.TRUE.equals(p.get("segmentStart")) ? 1 : 0);
                if (d.insertWithOnConflict("points", null, v, SQLiteDatabase.CONFLICT_REPLACE) < 0)
                    throw new IllegalStateException("Could not persist a movement sample");
            }
            d.setTransactionSuccessful();
        } finally { d.endTransaction(); }
    }

    static void quality(Context c, String id, long elapsedMs, double accuracy) {
        open(c).execSQL("INSERT OR REPLACE INTO quality VALUES(?,?,?)", new Object[]{id,elapsedMs,accuracy});
    }

    static String qualityAt(Context c, String id, double x, double z) {
        long left = (long)Math.floor(x/25)*25, bottom = (long)Math.floor(z/25)*25;
        String[] args = {id,""+left,""+(left+25),""+bottom,""+(bottom+25)};
        try (Cursor r = open(c).rawQuery("SELECT count(*),avg(q.radius),max(q.radius) FROM quality q JOIN points p ON p.session=q.session AND p.t=q.t WHERE q.session=? AND p.x>=? AND p.x<? AND p.z>=? AND p.z<?", args)) {
            return r.moveToFirst() && r.getLong(0)>0 ? String.format(java.util.Locale.ROOT, "GPS in this 25 m cell: %d fixes · mean radius %.1f m · widest %.1f m",
                    r.getLong(0), r.getDouble(1), r.getDouble(2)) : "GPS quality in this 25 m cell is unknown";
        }
    }

    static void storePlaces(Context c, List<Map<String,Object>> places) {
        open(c).execSQL("INSERT OR REPLACE INTO config VALUES('places',?)", new Object[]{new JSONArray(places).toString()});
    }

    static List<Map<String,Object>> places(Context c) {
        List<Map<String,Object>> result = new ArrayList<>();
        try (Cursor r = open(c).rawQuery("SELECT value FROM config WHERE k='places'", null)) {
            if (!r.moveToFirst()) return result;
            JSONArray a = new JSONArray(r.getString(0));
            for (int i=0; i<a.length(); i++) {
                JSONObject p = a.getJSONObject(i);
                Map<String,Object> item = new HashMap<>();
                JSONArray tokens = p.getJSONArray("tokens");
                List<String> keys = new ArrayList<>();
                for (int k=0; k<tokens.length(); k++) keys.add(tokens.getString(k));
                item.put("tokens", keys);
                for (String n : new String[]{"lat","lon","accuracyMetres"}) item.put(n,p.getDouble(n));
                result.add(item);
            }
        } catch (JSONException ignored) { result.clear(); }
        return result;
    }

    private static final String POSE = "SELECT session,t,epoch,x,z,accuracy,mode,source,steps,speed FROM points ";

    private static JSONObject pose(Cursor r) {
        JSONObject p = new JSONObject();
        try {
            p.put("sessionId", r.getString(0)).put("elapsedMs", r.getLong(1)).put("epochMs",r.getLong(2));
            p.put("eastM",r.getDouble(3)).put("northM",r.getDouble(4)).put("uncertaintyM",r.getDouble(5));
            p.put("mode",r.getString(6)).put("source",r.getString(7)).put("steps",r.getLong(8));
            if (!r.isNull(9)) p.put("speedMps",r.getDouble(9));
        } catch (JSONException ex) { throw new IllegalStateException(ex); }
        return p;
    }

    static JSONObject latest(Context c) {
        try (Cursor r = open(c).rawQuery(POSE + "ORDER BY epoch DESC LIMIT 1", null)) {
            return r.moveToFirst() ? pose(r) : null;
        }
    }

    static JSONObject nearest(Context c, long epochMs, long toleranceMs) {
        if (toleranceMs < 0 || toleranceMs > 300000) return null;
        String[] args = {String.valueOf(epochMs-toleranceMs),String.valueOf(epochMs+toleranceMs),String.valueOf(epochMs)};
        try (Cursor r = open(c).rawQuery(POSE + "WHERE epoch BETWEEN ? AND ? ORDER BY abs(epoch-?)", args)) {
            if (!r.moveToFirst()) return null;
            JSONObject nearest = pose(r);
            while (r.moveToNext()) if (!r.getString(0).equals(nearest.optString("sessionId"))) return null;
            return nearest;
        }
    }

    static List<String[]> sessions(Context c) {
        List<String[]> result = new ArrayList<>();
        try (Cursor r = open(c).rawQuery("SELECT s.id,s.epoch,count(*),max(p.t) FROM sessions s JOIN points p ON p.session=s.id GROUP BY s.id ORDER BY s.epoch DESC",null)) {
            while (r.moveToNext()) result.add(new String[]{r.getString(0),r.getString(1),r.getString(2),r.getString(3)});
        }
        return result;
    }

    static void handoff(Context c, String id, CommaHandoff h, long elapsedMs) {
        open(c).execSQL("INSERT OR REPLACE INTO handoffs VALUES(?,?,?,?,?)",new Object[]{id,h.trip,h.segment,h.sampleMs,elapsedMs});
    }

    /** Consistent cursor view of the selected session, streamed without raw location or identifiers. */
    static void export(Context c, String session, int page,long through, Writer out) throws IOException {
        if (page < 0) throw new IOException("Invalid export page");
        SQLiteDatabase d = open(c);
        d.beginTransactionNonExclusive();
        try (Cursor r = d.rawQuery("SELECT t,x,z,mode,accuracy,cut FROM points WHERE session=? AND t<=? ORDER BY t LIMIT ? OFFSET ?",
                     new String[]{session,Long.toString(through),Integer.toString(PAGE_STRIDE+1),Long.toString((long)page*PAGE_STRIDE)});
             JsonWriter json = new JsonWriter(out)) {
            if (!r.moveToFirst()) throw new IOException("Recording has no movement samples");
            long first = r.getLong(0), end = first;
            long origin = android.database.DatabaseUtils.longForQuery(d,"SELECT min(t) FROM points WHERE session=?",new String[]{session});
            json.beginObject().name("schema").value("wf.phone.traversal.v1").name("segments").beginArray();
            boolean open = false;
            do {
                end = r.getLong(0);
                if (!open || r.getInt(5) == 1) {
                    if (open) json.endArray().endObject();
                    json.beginObject().name("samples").beginArray();
                    open = true;
                }
                json.beginObject().name("t").value(r.getLong(0)-origin)
                    .name("x").value(Math.round(1000*r.getDouble(1)))
                    .name("z").value(Math.round(-1000*r.getDouble(2)))
                    .name("mode").value(r.getString(3))
                    .name("uncertaintyMm").value((long)Math.ceil(1000*r.getDouble(4))).endObject();
            } while (r.moveToNext());
            json.endArray().endObject().endArray();
            try (Cursor h = open(c).rawQuery("SELECT trip,segment,sample,t FROM handoffs WHERE session=?",new String[]{session})) {
                if (h.moveToFirst() && h.getLong(3)>=first && h.getLong(3)<=end) json.name("handoff").beginObject().name("trip").value(h.getString(0))
                    .name("segment").value(h.getLong(1)).name("sampleMs").value(h.getLong(2)).name("phoneT").value(h.getLong(3)-origin).endObject();
            }
            json.endObject();
            d.setTransactionSuccessful();
        } finally { d.endTransaction(); }
    }
}

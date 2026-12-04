package com.backupstrats.telemetry;

import java.util.List;
import java.util.Map;

/** Sensor replays runnable on an ordinary JDK without an Android emulator. */
public final class MotionTrackCheck {
    private static final double UNKNOWN = Double.NaN;
    private static final String A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static final String B = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private static final String C = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc";
    private static void check(boolean result, String message) {
        if (!result) throw new AssertionError(message);
    }
    private static double number(Map<String,Object> row,String field) {
        return ((Number)row.get(field)).doubleValue();
    }
    private static void near(double actual, double expected, double delta, String message) {
        check(Math.abs(actual-expected)<=delta, message+" ("+actual+" vs "+expected+")");
    }
    private static void provisionalAndCourse() {
        MotionTrack m = new MotionTrack();
        m.mark(0); m.step(1000,1); m.step(1500,1); m.step(2000,1);
        Map<String,Object> before=m.snapshot(2000);
        check(number(before,"zMetres")>2,"Steps move indoors with neither GPS nor Wi-Fi");
        check(Boolean.FALSE.equals(before.get("hasDirection")),"An arbitrary axis has no measured course");
        check(number(before,"accuracyMetres")>=2*number(before,"zMetres"),"Opposite-direction guess stays possible");
        double length=number(before,"zMetres");
        m.heading(2100,90);
        near(number(m.snapshot(2100),"xMetres"),length,.002,"Qualified course rotates the provisional prefix");
        near(number(m.snapshot(2100),"zMetres"),0,.002,"Arbitrary north does not survive measured east motion");
        for (int i=1;i<m.recentPath().size();i++) check(!Boolean.TRUE.equals(m.recentPath().get(i).get("segmentStart")),
            "Course rotation does not append a fake jump");
        check(m.snapshot(20000).get("speedMps")==null,"Stale speed expires");
    }
    private static void correction() {
        MotionTrack m = new MotionTrack();
        m.mark(0); m.heading(10,90); m.step(1000,1); m.step(1500,1); m.step(2000,1);
        check(m.confirm(1250,100,4,A),"Interior report can time-align between samples");
        List<Map<String,Object>> p=m.recentPath();
        Map<String,Object> anchor=p.stream().filter(v->number(v,"timeMs")==1250).findFirst().get();
        near(number(anchor,"xMetres"),100,0,"Anchor landed at the reported x");
        near(number(m.snapshot(2000),"xMetres"),101.08,.001,"Remaining measured steps survive reseating");
        check(A.equals(m.snapshot(2000).get("reasonHash")),"Downstream estimate retains reason");
        check(!m.confirm(2000,101,4,A),"Hash cannot be resubmitted as a new report");
        check(!m.constrain(1250,99,4,B),"Barrier cannot move a human-confirmed location");
        double radius=number(m.snapshot(2000),"accuracyMetres");
        check(m.constrain(2000,105,6,B),"Barrier can revise a provisional suffix");
        near(number(m.snapshot(2000),"accuracyMetres"),radius,0,"Barrier does not add positional certainty");
        check(Boolean.FALSE.equals(m.snapshot(2000).get("confirmed")),"Barrier remains an inferred placement");
        near(number(m.recentPath().stream().filter(v->number(v,"timeMs")==1250).findFirst().get(),"xMetres"),
            100,0,"Later constraint preserves earlier live report");
    }
    private static void delayedEvents() {
        MotionTrack sorted=new MotionTrack(), delayed=new MotionTrack();
        for (MotionTrack m : new MotionTrack[]{sorted,delayed}) m.mark(0);
        sorted.step(1000,1); sorted.step(1500,1); sorted.gps(1700,37,-122,3,1.6,90); sorted.step(2100,1);
        delayed.step(1000,1); delayed.step(2100,1); delayed.gps(1700,37,-122,3,1.6,90); delayed.step(1500,1);
        check(sorted.traversal().equals(delayed.traversal()),"Out-of-order GNSS and detector delivery replays in event time");
        check(!delayed.step(1500,1),"Delayed duplicate must not add a step");
        check(number(delayed.snapshot(2100),"steps")==3,"Three physical steps survive the reorder");
        near(number(delayed.snapshot(2100),"speedMps"),1.6,0,"Fresh qualified GPS speed outranks fallback stride speed");
        check(delayed.recentPath(2).size()==2,"Live UI can request just the tail");
        check(!delayed.gps(2200,37,-122,UNKNOWN,UNKNOWN,UNKNOWN),"Unknown fix radius is unusable");
    }
    private static void handoffAndWalkRun() {
        MotionTrack m=new MotionTrack();
        m.mark(0); m.vehicle(500,40,5); m.vehicle(1000,44,5);
        check("vehicle".equals(m.snapshot(1000).get("mode")),"Registered Comma observations move the same track");
        m.step(1250,1); m.step(1550,1); m.step(1850,1);
        check("run".equals(m.snapshot(1850).get("mode")),"Sustained foot cadence takes ownership");
        check(number(m.snapshot(1850),"speedMps")>2,"Run has an estimated speed");
        check(number(m.snapshot(1850),"xMetres")>=44,"Foot travel continues from parked pose");
    }
    private static void wifi() {
        MotionTrack m=new MotionTrack(); String[] keys={A,B};
        m.mark(0); m.gps(100,37,-122,3,UNKNOWN,UNKNOWN);
        check(m.wifi(200,keys),"Co-observed local fingerprint learned");
        check(m.savedPlaces().size()==1,"Opted-in place can be reused in later sessions");
        m.step(12100,1); m.step(12500,1);
        check(!m.wifi(12550,new String[]{A}),"A single access point has insufficient evidence");
        check(m.wifi(13000,keys),"Learned place can reseat a drifting trace");
        near(number(m.snapshot(13000),"xMetres"),0,.001,"Revisit restores learned east");
        near(number(m.snapshot(13000),"zMetres"),0,.001,"Revisit restores learned north");
        MotionTrack fresh=new MotionTrack(); fresh.loadPlaces(m.savedPlaces()); fresh.mark(50000);
        check(fresh.wifi(50100,keys),"A learned place can register a new session with GPS off");
        List<Map<String,Object>> known=m.savedPlaces();
        Map<String,Object> elsewhere=new java.util.HashMap<>(known.get(0));
        elsewhere.put("lat",37.01); known.add(elsewhere);
        MotionTrack movedHotspot=new MotionTrack(); movedHotspot.loadPlaces(known);
        check(!movedHotspot.wifi(40000,keys),"Ambiguous separate places do not force a snap");
    }
    private static void archiveBoundary() {
        MotionTrack m=new MotionTrack(); m.mark(100); m.heading(200,0); m.step(300,1); m.mark(200000);
        check(!m.confirm(300,0,0,A),"Expired timeline is distinguishable from a valid correction");
        check(!m.step(400,1),"Very late sensor data cannot bridge an outage");
        check(Boolean.TRUE.equals(m.snapshot(200000).get("segmentStart")),"Capture gap starts another segment");
        Object export=m.traversal();
        String encoded=export.toString();
        check(!encoded.contains("reasonHash")&&!encoded.contains("lat=")&&!encoded.contains("epoch"),
            "Derived export excludes evidence payloads and absolute time");
    }
    public static void main(String[] args) {
        provisionalAndCourse(); correction(); delayedEvents(); handoffAndWalkRun(); wifi(); archiveBoundary();
        System.out.println("MotionTrackCheck passed");
    }
}

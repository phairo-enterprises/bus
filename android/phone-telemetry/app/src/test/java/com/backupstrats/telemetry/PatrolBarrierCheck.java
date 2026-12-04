package com.backupstrats.telemetry;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class PatrolBarrierCheck {
    static Map<String,Object> step(long t,double east,double north,boolean first,boolean fixed) {
        Map<String,Object> p=new HashMap<>();
        p.put("timeMs",t); p.put("xMetres",east); p.put("zMetres",north);
        p.put("segmentStart",first); p.put("confirmed",fixed); p.put("mode","walk");
        return p;
    }
    public static void main(String[] args) {
        PatrolBarrier wall=new PatrolBarrier(0,1,-1,1,"north");
        Map<String,Object> left=step(10,-2,0,true,false), right=step(20,2,0,false,false);
        // Endpoints outside the wall, with a stride between them passing through the wall.
        double[] p=wall.correction(List.of(left,right),15);
        assert p!=null && p[0]==0 && p[1]==1;
        assert wall.correction(List.of(left,step(20,2,0,true,false)),20)==null;
        assert wall.correction(List.of(left,step(20,2,0,false,true)),20)==null;
        assert wall.correction(List.of(step(10,-2,1,true,false),step(20,2,1,false,false)),15)==null;
        assert wall.correction(List.of(left,right),0)==null;
        assert wall.correction(List.of(left,right),30)==null;
        assert wall.correction(List.of(step(20,.25,0,true,false)),20)[1]==1;
        System.out.println("Patrol barrier crossings, gaps, anchors and tangents passed");
    }
}

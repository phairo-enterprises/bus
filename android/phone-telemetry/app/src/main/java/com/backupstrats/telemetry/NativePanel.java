package com.backupstrats.telemetry;

/** One visible recorder or photo view in one hosted page. A closed view has no data access. */
final class NativePanel {
    static final NativePanel CLOSED=new NativePanel("",0);
    final String name;
    final int visit;
    private NativePanel(String name,int visit){this.name=name;this.visit=visit;}

    NativePanel select(String next,int serial){
        if(serial<=visit || !("".equals(next) || "recorder".equals(next) || "atlas".equals(next)))return this;
        return new NativePanel(next,serial);
    }
    boolean active(){return !name.isEmpty();}
    boolean atlas(){return "atlas".equals(name);}
    boolean accepts(String action,int serial){
        if(!active() || serial!=visit)return false;
        return atlas() ? action.startsWith("atlas.") : !action.contains(".");
    }
}

package com.backupstrats.telemetry;

public final class NativePanelCheck {
    public static void main(String[] args){
        NativePanel closed=NativePanel.CLOSED;
        assert !closed.active() && !closed.atlas();
        for(String command:new String[]{"sessions","erase","start","atlas.pick","atlas.maps"})
            assert !closed.accepts(command,0);
        assert closed.select("all",1)==closed;
        assert closed.select("atlas",0)==closed;
        NativePanel recorder=closed.select("recorder",1);
        assert recorder.active() && !recorder.atlas();
        assert recorder.accepts("sessions",1) && recorder.accepts("start",1);
        assert !recorder.accepts("atlas.pick",1) && !recorder.accepts("car.watch",1);
        assert !recorder.accepts("erase",0) && !recorder.accepts("stop",2);
        NativePanel atlas=recorder.select("atlas",2);
        assert atlas.active() && atlas.atlas() && atlas.accepts("atlas.maps",2);
        assert !atlas.accepts("atlas.pick",1) && !atlas.accepts("erase",2);
        assert atlas.select("recorder",1)==atlas && atlas.select("",2)==atlas;
        NativePanel hidden=atlas.select("",3);
        assert !hidden.active() && !hidden.accepts("atlas.pick",3);
        NativePanel reopened=hidden.select("atlas",4);
        assert !reopened.accepts("atlas.pick",2) && reopened.accepts("atlas.pick",4);
        assert reopened.select("bogus",5)==reopened;
    }
}

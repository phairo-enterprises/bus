package com.backupstrats.telemetry;

import java.util.List;
import java.util.Random;

public final class AtlasStereoCheck {
    public static void main(String[] args){
        int w=128,h=96,shift=12;
        int[] left=new int[w*h],right=new int[w*h];Random random=new Random(20261204);
        for(int i=0;i<left.length;i++)left[i]=random.nextInt(256);
        for(int y=0;y<h;y++)for(int x=0;x<w-shift;x++)right[y*w+x]=left[y*w+x+shift];
        AtlasStereo.Image a=new AtlasStereo.Image(w,h,left),b=new AtlasStereo.Image(w,h,right);
        AtlasGeometry.Pose ap=new AtlasGeometry.Pose(0,0,1.6,0,90,w,h,0.05);
        AtlasGeometry.Pose bp=new AtlasGeometry.Pose(1,0,1.6,0,90,w,h,0.05);
        List<AtlasStereo.Match> mesh=AtlasStereo.triangles(a,ap,b,bp);
        if(mesh.size()<6 || mesh.size()%3!=0) throw new AssertionError("overlapping views should recover several triangles");
        for(AtlasStereo.Match m:mesh)
            if(Math.abs(m.world[2]-w/(2.0*shift))>1e-6)throw new AssertionError("surface recovered at wrong depth");
        AtlasStereo.Image blank=new AtlasStereo.Image(w,h,new int[w*h]);
        if(!AtlasStereo.triangles(blank,ap,blank,bp).isEmpty())throw new AssertionError("untextured overlap must remain unknown");
        if(!AtlasStereo.triangles(a,ap,b,ap).isEmpty())throw new AssertionError("a repeated viewpoint cannot establish depth");
        System.out.println("Atlas stereo passed: "+mesh.size()/3+" reconstructed triangles");
    }
}

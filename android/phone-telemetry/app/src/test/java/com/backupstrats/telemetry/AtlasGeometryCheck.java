package com.backupstrats.telemetry;

public final class AtlasGeometryCheck {
    static void check(boolean ok,String failure) {
        if(!ok)throw new AssertionError(failure);
    }
    public static void main(String[] args) {
        AtlasGeometry.Pose a=new AtlasGeometry.Pose(0,0,1.6,0,90,320,240,0.1);
        AtlasGeometry.Pose b=new AtlasGeometry.Pose(2,0,1.6,0,90,320,240,0.1);
        // Center of A and left of center in B, five metres straight ahead.
        double[] p=AtlasGeometry.triangulate(a,0.5,0.5,b,0.3,0.5);
        check(p!=null && Math.abs(p[0])<1e-8 && Math.abs(p[1]-1.6)<1e-8 && Math.abs(p[2]-5)<1e-8,"known-baseline triangulation");
        int[] vertex=AtlasGeometry.toPlate(p,a);
        check(vertex[0]==0 && vertex[1]==46 && vertex[2]==-145,"Workshop axes and integer units");
        check(AtlasGeometry.triangulate(a,0.5,0.5,b,0.5,0.5)==null,"parallel rays");
        check(AtlasGeometry.triangulate(a,0.5,0.5,b,0.7,0.5)==null,"behind cameras");
        check(AtlasGeometry.triangulate(a,0.5,0.5,b,0.3,0.65)==null,"wrong visual match");
        AtlasGeometry.Pose uncertain=new AtlasGeometry.Pose(2,0,1.6,0,90,320,240,3);
        check(AtlasGeometry.triangulate(a,0.5,0.5,uncertain,0.3,0.5)==null,"uncertain baseline");
        AtlasGeometry.Pose unknown=new AtlasGeometry.Pose(2,0,1.6,0,90,320,240,Double.POSITIVE_INFINITY);
        check(AtlasGeometry.triangulate(a,0.5,0.5,unknown,0.3,0.5)==null,"missing uncertainty");
        check(!AtlasGeometry.triangle(new int[]{0,0,0},new int[]{1,1,0},new int[]{2,2,0}),"collinear corners");
        AtlasGeometry.Pose east=new AtlasGeometry.Pose(0,0,1.6,90,65,320,240,0.1);
        int[] panel=AtlasGeometry.toPlate(east.at(east.ray(0.5,0.5),AtlasGeometry.PANEL_DEPTH),east);
        check(panel[0]==87 && panel[1]==46 && panel[2]==0,"east-facing panel center");
        System.out.println("Atlas geometry checks passed");
    }
}

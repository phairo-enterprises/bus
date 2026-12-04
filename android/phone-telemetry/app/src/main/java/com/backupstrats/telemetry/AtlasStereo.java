package com.backupstrats.telemetry;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Bounded two-view matching for level cameras. Every proposed triangle remains editable. */
final class AtlasStereo {
    static final class Image {
        final int width,height;
        final int[] gray;
        Image(int width,int height,int[] gray) {this.width=width;this.height=height;this.gray=gray;}
        int at(int x,int y){return gray[y*width+x];}
    }
    static final class Feature {
        final double u,v;
        final double[] descriptor=new double[49];
        Feature(Image im,int x,int y){
            u=(x+0.5)/im.width;v=(y+0.5)/im.height;
            double mean=0,energy=0;int k=0;
            for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++){descriptor[k]=im.at(x+i,y+j);mean+=descriptor[k++];}
            mean/=descriptor.length;
            for(k=0;k<descriptor.length;k++){descriptor[k]-=mean;energy+=descriptor[k]*descriptor[k];}
            double scale=Math.sqrt(energy);
            if(scale>0)for(k=0;k<descriptor.length;k++)descriptor[k]/=scale;
        }
    }
    static List<Feature> features(Image im) {
        List<int[]> peaks=new ArrayList<>();
        for(int y=4;y<im.height-4;y++)for(int x=4;x<im.width-4;x++) {
            int xx=0,xy=0,yy=0;
            for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
                int gx=im.at(x+i+1,y+j)-im.at(x+i-1,y+j),gy=im.at(x+i,y+j+1)-im.at(x+i,y+j-1);
                xx+=gx*gx;yy+=gy*gy;xy+=gx*gy;
            }
            double trace=xx+yy;
            int strength=(int)((xx*(double)yy-xy*(double)xy)/Math.max(1,trace));
            if(strength>=1800)peaks.add(new int[]{x,y,strength});
        }
        peaks.sort((a,b)->Integer.compare(b[2],a[2]));
        boolean[] used=new boolean[im.gray.length];List<Feature> selected=new ArrayList<>();
        for(int[] pt:peaks) {
            int x=pt[0],y=pt[1];if(used[y*im.width+x])continue;
            selected.add(new Feature(im,x,y));
            if(selected.size()>=200)break;
            for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++)used[(y+j)*im.width+x+i]=true;
        }
        return selected;
    }
    static final class Match {
        final Feature a,b;final double[] world;final double score;
        Match(Feature a,Feature b,double[] w,double score){this.a=a;this.b=b;world=w;this.score=score;}
    }
    static void record(int i,int candidate,double score,int[] best,double[] first,double[] second) {
        if(score>first[i]){second[i]=first[i];first[i]=score;best[i]=candidate;}
        else if(score>second[i])second[i]=score;
    }
    static List<Match> matches(Image a,AtlasGeometry.Pose ap,Image b,AtlasGeometry.Pose bp) {
        List<Feature> left=features(a),right=features(b);
        int[] lb=new int[left.size()],rb=new int[right.size()];Arrays.fill(lb,-1);Arrays.fill(rb,-1);
        double[] l1=new double[lb.length],l2=l1.clone(),r1=new double[rb.length],r2=r1.clone();
        for(int i=0;i<lb.length;i++)for(int j=0;j<rb.length;j++){
            Feature f=left.get(i),g=right.get(j);double score=0;
            for(int k=0;k<f.descriptor.length;k++)score+=f.descriptor[k]*g.descriptor[k];
            if(score<0.75)continue;
            if(AtlasGeometry.triangulate(ap,f.u,f.v,bp,g.u,g.v)==null)continue;
            record(i,j,score,lb,l1,l2);record(j,i,score,rb,r1,r2);
        }
        List<Match> matches=new ArrayList<>();
        for(int i=0;i<lb.length;i++){
            int j=lb[i];if(j<0||rb[j]!=i||l1[i]<0.91||l1[i]-l2[i]<0.08||r1[j]-r2[j]<0.08)continue;
            Feature f=left.get(i),g=right.get(j);
            matches.add(new Match(f,g,AtlasGeometry.triangulate(ap,f.u,f.v,bp,g.u,g.v),l1[i]));
        }
        return matches;
    }
    // Pick one well-spread, locally depth-consistent triple per cell. Disjoint cells cannot make
    // overlapping triangles. Sparse texture yields holes rather than imagined geometry.
    static List<Match> triangles(Image a,AtlasGeometry.Pose ap,Image b,AtlasGeometry.Pose bp){
        List<Match> points=matches(a,ap,b,bp),out=new ArrayList<>();
        for(int row=0;row<3;row++)for(int col=0;col<4;col++){
            List<Match> tile=new ArrayList<>();
            for(Match m:points)if((int)(m.a.u*4)==col&&(int)(m.a.v*3)==row)tile.add(m);
            double best=0.002;Match[] chosen=null;
            for(int i=0;i<tile.size();i++)for(int j=i+1;j<tile.size();j++)for(int k=j+1;k<tile.size();k++){
                Match p=tile.get(i),q=tile.get(j),r=tile.get(k);
                double area=(q.a.u-p.a.u)*(r.a.v-p.a.v)-(q.a.v-p.a.v)*(r.a.u-p.a.u);
                if(Math.abs(area)<=best)continue;
                double dp=Math.hypot(p.world[0]-ap.east,p.world[2]-ap.north);
                double dq=Math.hypot(q.world[0]-ap.east,q.world[2]-ap.north);
                double dr=Math.hypot(r.world[0]-ap.east,r.world[2]-ap.north);
                if(Math.max(dp,Math.max(dq,dr))>1.35*Math.min(dp,Math.min(dq,dr)))continue;
                best=Math.abs(area);chosen=area<0?new Match[]{p,q,r}:new Match[]{p,r,q};
            }
            if(chosen!=null)out.addAll(Arrays.asList(chosen));
        }
        return out;
    }
    private AtlasStereo(){}
}

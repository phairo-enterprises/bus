package com.backupstrats.telemetry;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.os.Bundle;
import java.io.File;
import java.util.Map;
/** Separate, test-only instrumentation entry point. Not a production activity. */
public final class SquidCacheInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle args){super.onCreate(args);start();}
    @Override public void onStart(){
        Bundle result=new Bundle();
        try{
            Context target=getTargetContext();ApplicationInfo info=target.getApplicationInfo();
            if(!"com.backupstrats.telemetry".equals(target.getPackageName())||
                (info.flags&ApplicationInfo.FLAG_DEBUGGABLE)==0||
                info.targetSdkVersion<29||!("ranchu".equals(Build.HARDWARE)||"goldfish".equals(Build.HARDWARE)))
                throw new IllegalStateException("Disposable current-target emulator required");
            String abi=Build.SUPPORTED_ABIS[0];
            Map<String,String> receipt=SquidCacheProof.run(new File(info.nativeLibraryDir),target.getNoBackupFilesDir(),
                name->getContext().getAssets().open("max-squid-review/"+name),abi);
            for(Map.Entry<String,String> field:receipt.entrySet())result.putString(field.getKey(),field.getValue());
            finish(Activity.RESULT_OK,result);
        }catch(Throwable error){
            // Test-only fixed stage messages, no profile/access data. Exact private log
            // remains in the fresh test directory for the disposable CI owner.
            result.putString("status","actual_squid_ufs_restart_failed");
            result.putString("failure_class",error.getClass().getSimpleName());
            result.putString("failure_stage",String.valueOf(error.getMessage()).replaceAll("[\\r\\n]"," ").substring(0,Math.min(160,String.valueOf(error.getMessage()).length())));
            finish(Activity.RESULT_CANCELED,result);
        }
    }
}
